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
