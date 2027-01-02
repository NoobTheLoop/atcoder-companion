import { processOptions, releaseStdio, terminateTree } from './processTree';
import type { CompilerSettings } from './compiler';
import { withBuild } from './buildCache';
import { DebugChunk, DebugStream } from './debugStream';
import { resolveLimit } from './timeLimit';
import { LimitedOutput } from './outputLimit';
import { spawn } from 'node:child_process';
import { isSolution, languageOf } from './language';
import * as fs from 'node:fs';
import * as path from 'node:path';

export interface RunOptions {
    signal?: AbortSignal;
    compiler?: CompilerSettings;
    pythonPath?: string;
    preserveWhitespace?: boolean;
    onStderr?: (chunk: DebugChunk) => void;
    timeLimitMs?: number;
    outputLimitMiB?: number;
}

export async function runSolution(file: string, input: string, options: RunOptions = {}) {
    if (!isSolution(file) || !fs.existsSync(file)) {
        return { success: false, type: 'compile', error: 'Expected an existing .cpp or .py file: ' + file };
    }
    if (options.signal?.aborted) {
        return { success: false, type: 'cancelled' };
    }
    const source = path.resolve(file);
    const python = languageOf(source) === 'python';
    const launchErrorText = (error: Error) => python
        ? 'Cannot start Python 3. Check Universal CPH: Python Path. ' + error.message
        : error.message;
    const safeInput = typeof input === 'string' ? input : '';
    const timeLimitMs = resolveLimit(options.timeLimitMs);
    const execute = (exe: string, cached: boolean, args: string[] = []) => new Promise(resolve => {
        const startTime = Date.now();
        const output = new LimitedOutput(options.outputLimitMiB);
        const debug = new DebugStream(options.onStderr);
        let stopped: 'tle' | 'ole' | 'cancelled' | undefined;
        let stoppedAt: number | undefined;
        let release: NodeJS.Timeout | undefined;

        let run: ReturnType<typeof spawn>;
        try {
            run = spawn(exe, args, {
                cwd: path.dirname(source), ...processOptions
            });
        } catch (err: any) {
            resolve({
                cached,
                success: false,
                type: 'runtime',
                output: '',
                error: launchErrorText(err),
                durationMs: Date.now() - startTime
            });
            return;
        }

        const stop = (type: 'tle' | 'ole' | 'cancelled') => {
            if (stopped) {
                return;
            }
            stopped = type;
            stoppedAt = Date.now();
            clearTimeout(timeout);
            terminateTree(run);
            // Give the pipes a moment to drain what was already written, then stop
            // waiting for any process that still holds them.
            release = setTimeout(() => releaseStdio(run), 1000);
        };
        const cancel = () => stop('cancelled');
        const timeout = setTimeout(() => stop('tle'), timeLimitMs);
        options.signal?.addEventListener('abort', cancel, { once: true });
        let launchError: Error | undefined;
        run.on('error', err => { launchError = err; });

        run.stdout?.on('data', (data: Buffer) => {
            if (!stopped && !output.append(data)) {
                stop('ole');
            }
        });

        run.stderr?.on('data', (data: Buffer) => debug.write(data));

        run.stdin?.on('error', () => {
            // Ignore EPIPE when child exits before reading all stdin
        });

        run.on('close', (exitCode: any, signal: any) => {
            options.signal?.removeEventListener('abort', cancel);
            clearTimeout(timeout);
            clearTimeout(release);
            const durationMs = (stoppedAt ?? Date.now()) - startTime;
            if (stopped) {
                resolve({
                    cached, success: false, type: stopped, durationMs, stderr: debug.finish(),
                    output: output.preview(), limitMiB: output.limitMiB
                });
                return;
            }

            if (launchError || signal || (typeof exitCode === 'number' && exitCode !== 0)) {
                resolve({
                    cached,
                    success: false,
                    type: 'runtime',
                    output: output.text(options.preserveWhitespace),
                    stderr: debug.finish(),
                    error: launchError ? launchErrorText(launchError) : (signal
                        ? `Process terminated by signal ${signal}`
                        : `Process exited with code ${exitCode}`),
                    durationMs
                });
                return;
            }

            resolve({
                cached,
                success: true,
                output: output.text(options.preserveWhitespace),
                stderr: debug.finish(),
                durationMs
            });
        });

        try {
            run.stdin?.write(safeInput);
            run.stdin?.end();
        } catch {
            // Ignore synchronous write errors if process exited immediately
        }
    });

    if (python) {
        const interpreter = options.pythonPath?.trim() || (process.platform === 'win32' ? 'python' : 'python3');
        const launcher = /^py(?:\.exe)?$/i.test(path.basename(interpreter)) ? ['-3'] : [];
        return execute(interpreter, false, [...launcher, '-X', 'utf8', '-u', source]);
    }
    return withBuild(source, execute, options.signal, options.compiler).catch((error: Error) => ({
        success: false,
        type: options.signal?.aborted ? 'cancelled' : 'compile',
        error: error.message
    }));
}
