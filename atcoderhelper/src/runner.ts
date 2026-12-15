import { processOptions, releaseStdio, terminateTree } from './processTree';
import type { CompilerSettings } from './compiler';
import { withBuild } from './buildCache';
import { DebugChunk, DebugStream } from './debugStream';
import { resolveLimit } from './timeLimit';
import { LimitedOutput } from './outputLimit';
import { spawn } from 'child_process';

const fs = require('fs');
const path = require('path');

export interface RunOptions {
    signal?: AbortSignal;
    compiler?: CompilerSettings;
    preserveWhitespace?: boolean;
    onStderr?: (chunk: DebugChunk) => void;
    timeLimitMs?: number;
    outputLimitMiB?: number;
}

export async function runCpp(
    folder: string,
    input: string,
    cppPath?: string,
    options?: RunOptions
) {
    let cpp = cppPath;

    if (!cpp) {
        const vscode = require('vscode');
        const active = vscode.window.activeTextEditor;
        if (active && active.document.uri.fsPath.toLowerCase().endsWith('.cpp')) {
            cpp = active.document.uri.fsPath;
        } else {
            const editor = vscode.window.visibleTextEditors.find((x: any) =>
                x.document.uri.fsPath.toLowerCase().endsWith('.cpp')
            );
            cpp = editor?.document.uri.fsPath;
        }
    }

    if (!cpp || !fs.existsSync(cpp)) {
        return {
            success: false,
            type: 'compile',
            error: cpp ? `Source file not found: ${cpp}` : 'No open .cpp file found.'
        };
    }

    const source: string = cpp;
    const safeInput = typeof input === 'string' ? input : '';
    const timeLimitMs = resolveLimit(options?.timeLimitMs);
    return withBuild(source, (exe, cached) => new Promise(resolve => {
        const startTime = Date.now();
        const output = new LimitedOutput(options?.outputLimitMiB);
        const debug = new DebugStream(options?.onStderr);
        let stopped: 'tle' | 'ole' | 'cancelled' | undefined;
        let stoppedAt: number | undefined;
        let release: NodeJS.Timeout | undefined;

        let run: ReturnType<typeof spawn>;
        try {
            run = spawn(exe, [], {
                cwd: path.dirname(source), ...processOptions
            });
        } catch (err: any) {
            resolve({
                cached,
                success: false,
                type: 'runtime',
                output: '',
                error: err?.message || 'Failed to launch compiled executable.',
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
        options?.signal?.addEventListener('abort', cancel, { once: true });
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
            options?.signal?.removeEventListener('abort', cancel);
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
                    output: output.text(options?.preserveWhitespace),
                    stderr: debug.finish(),
                    error: launchError?.message || (signal
                        ? `Process terminated by signal ${signal}`
                        : `Process exited with code ${exitCode}`),
                    durationMs
                });
                return;
            }

            resolve({
                cached,
                success: true,
                output: output.text(options?.preserveWhitespace),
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
    }), options?.signal, options?.compiler).catch((error: Error) => ({
        success: false,
        type: options?.signal?.aborted ? 'cancelled' : 'compile',
        error: error.message
    }));
}
