import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { clearBuildCache } from '../buildCache';
import { runCpp } from '../runner';

suite('Stop execution', function () {
    this.timeout(30000);
    let dir: string;
    let file: string;
    setup(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stop-test-'));
        file = path.join(dir, 'stop.cpp');
        fs.writeFileSync(file, [
            '#include <cstdio>',
            'int main() {',
            '    if (getchar() == 49) {',
            '        printf("partial"); fflush(stdout);',
            '        fprintf(stderr, "debug"); fflush(stderr);',
            '        for (;;) {}',
            '    }',
            '    printf("42");',
            '}'
        ].join('\n'));
    });
    teardown(() => {
        clearBuildCache();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    test('a pre-cancelled request never builds', async () => {
        const result: any = await runCpp(dir, '0', file, { signal: AbortSignal.abort() });
        assert.equal(result.type, 'cancelled');
        assert.equal(fs.existsSync(path.join(dir, 'stop.exe')), false);
    });

    test('stopping a running case preserves its streams and releases the cached binary', async () => {
        const controller = new AbortController();
        const result: any = await runCpp(dir, '1', file, {
            signal: controller.signal,
            onStderr: () => controller.abort()
        });
        assert.equal(result.type, 'cancelled');
        assert.equal(result.stderr, 'debug');
        assert.equal(result.output, 'partial');
        const retry: any = await runCpp(dir, '0', file);
        assert.equal(retry.cached, true);
        assert.equal(retry.output, '42');
    });

    test('a timeout stays distinct from cancellation', async () => {
        const result: any = await runCpp(dir, '1', file, { timeLimitMs: 250 });
        assert.equal(result.type, 'tle');
    });
});

// The parent exits at once, but a child it started keeps stdout open. Node emits
// 'close' only when every pipe closes, so a stop must not depend on the parent.
suite('Stop with a surviving child process', function () {
    this.timeout(30000);
    let dir: string;
    let file: string;
    setup(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orphan-test-'));
        file = path.join(dir, 'orphan.cpp');
        fs.writeFileSync(file, [
            '#include <cstdio>',
            '#include <cstdlib>',
            '#ifdef _WIN32',
            '#include <windows.h>',
            '#else',
            '#include <unistd.h>',
            '#endif',
            'int main() {',
            '#ifdef _WIN32',
            '    STARTUPINFOA si = { sizeof(si) };',
            '    PROCESS_INFORMATION pi;',
            '    char cmd[] = "ping -n 15 127.0.0.1";',
            '    printf("before\\n"); fflush(stdout);',
            '    // Inherits our stdout pipe and outlives us. Runs outside the test folder so it can be deleted.',
            '    if (!CreateProcessA(NULL, cmd, NULL, NULL, TRUE, 0, NULL, getenv("SystemRoot"), &si, &pi)) return 3;',
            '#else',
            '    pid_t child = fork();',
            '    if (child == 0) { sleep(30); return 0; }',
            '    printf("before %d\\n", (int)child); fflush(stdout);',
            '#endif',
            '    return 0;',
            '}'
        ].join('\n'));
    });
    teardown(() => {
        clearBuildCache();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    function assertChildGone(output: string) {
        const pid = Number(output.match(/^before (\d+)/)?.[1]);
        if (process.platform !== 'win32') {
            // On Linux and macOS the whole process group is killed.
            assert.ok(pid > 0, output);
            assert.throws(() => process.kill(pid, 0), /ESRCH/, 'the sleeping child was killed');
        }
    }

    test('a time limit finishes and keeps the output received before it', async () => {
        await runCpp(dir, '', file, { timeLimitMs: 1 }); // build first so timing excludes g++
        const started = Date.now();
        const result: any = await runCpp(dir, '', file, { timeLimitMs: 1000 });
        assert.equal(result.type, 'tle');
        assert.match(result.output, /^before/);
        assert.ok(Date.now() - started < 4000, 'finished ' + (Date.now() - started) + ' ms after starting');
        assertChildGone(result.output);
    });

    test('Stop finishes and keeps the output received before it', async () => {
        await runCpp(dir, '', file, { timeLimitMs: 1 });
        const controller = new AbortController();
        let stoppedAt = Infinity;
        setTimeout(() => { stoppedAt = Date.now(); controller.abort(); }, 1500);
        const result: any = await runCpp(dir, '', file, { signal: controller.signal, timeLimitMs: 60000 });
        assert.equal(result.type, 'cancelled');
        assert.ok(Date.now() - stoppedAt < 3000, 'finished ' + (Date.now() - stoppedAt) + ' ms after Stop');
        assert.match(result.output, /^before/);
        assertChildGone(result.output);
    });
});
