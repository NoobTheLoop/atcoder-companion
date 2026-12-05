"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runCpp = runCpp;
const child_process_1 = require("child_process");
const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
function runCpp(folder, input, cppPath, options) {
    return new Promise((resolve) => {
        let cpp = cppPath;
        if (!cpp) {
            const active = vscode.window.activeTextEditor;
            if (active && active.document.uri.fsPath.toLowerCase().endsWith('.cpp')) {
                cpp = active.document.uri.fsPath;
            }
            else {
                const editor = vscode.window.visibleTextEditors.find((x) => x.document.uri.fsPath.toLowerCase().endsWith('.cpp'));
                cpp = editor?.document.uri.fsPath;
            }
        }
        if (!cpp || !fs.existsSync(cpp)) {
            resolve({
                success: false,
                type: 'compile',
                error: cpp ? `Source file not found: ${cpp}` : 'No open .cpp file found.'
            });
            return;
        }
        const cppFile = path.basename(cpp);
        const exeName = cppFile.replace(/\.cpp$/i, '.exe');
        const exe = path.join(path.dirname(cpp), exeName);
        const safeInput = typeof input === 'string' ? input : '';
        const executeBinary = () => {
            const startTime = Date.now();
            let output = '';
            let error = '';
            let finished = false;
            let run;
            try {
                run = (0, child_process_1.spawn)(exe, [], {
                    cwd: path.dirname(cpp)
                });
            }
            catch (err) {
                resolve({
                    success: false,
                    type: 'runtime',
                    output: '',
                    error: err?.message || 'Failed to launch compiled executable.',
                    durationMs: Date.now() - startTime
                });
                return;
            }
            const timeout = setTimeout(() => {
                if (finished) {
                    return;
                }
                finished = true;
                const durationMs = Date.now() - startTime;
                try {
                    run.kill();
                }
                catch {
                    // ignore kill errors
                }
                resolve({
                    success: false,
                    type: 'tle',
                    durationMs
                });
            }, 2000);
            run.on('error', (err) => {
                if (finished) {
                    return;
                }
                finished = true;
                clearTimeout(timeout);
                resolve({
                    success: false,
                    type: 'runtime',
                    output: output.trim(),
                    error: err?.message || 'Failed to execute program.',
                    durationMs: Date.now() - startTime
                });
            });
            run.stdout?.on('data', (data) => {
                output += data.toString();
            });
            run.stderr?.on('data', (data) => {
                error += data.toString();
            });
            run.stdin?.on('error', () => {
                // Ignore EPIPE when child exits before reading all stdin
            });
            run.on('close', (exitCode, signal) => {
                if (finished) {
                    return;
                }
                finished = true;
                clearTimeout(timeout);
                const durationMs = Date.now() - startTime;
                if (signal || (typeof exitCode === 'number' && exitCode !== 0)) {
                    resolve({
                        success: false,
                        type: 'runtime',
                        output: output.trim(),
                        error: error.trim() ||
                            (signal
                                ? `Process terminated by signal ${signal}`
                                : `Process exited with code ${exitCode}`),
                        durationMs
                    });
                    return;
                }
                resolve({
                    success: true,
                    output: output.trim(),
                    stderr: error.trim(),
                    durationMs
                });
            });
            try {
                run.stdin?.write(safeInput);
                run.stdin?.end();
            }
            catch {
                // Ignore synchronous write errors if process exited immediately
            }
        };
        if (options?.skipCompile && fs.existsSync(exe)) {
            executeBinary();
            return;
        }
        if (fs.existsSync(exe)) {
            try {
                fs.unlinkSync(exe);
            }
            catch (err) {
                console.log('Warning: failed to remove old exe:', err);
            }
        }
        let compileSettled = false;
        let compileError = '';
        let compile;
        try {
            compile = (0, child_process_1.spawn)('g++', [cpp, '-o', exe, '-std=c++17'], {
                cwd: path.dirname(cpp)
            });
        }
        catch (err) {
            resolve({
                success: false,
                type: 'compile',
                error: err?.message || 'Failed to start g++ compiler.'
            });
            return;
        }
        compile.on('error', (err) => {
            if (compileSettled) {
                return;
            }
            compileSettled = true;
            resolve({
                success: false,
                type: 'compile',
                error: err?.code === 'ENOENT'
                    ? 'g++ compiler not found in PATH. Please ensure MinGW/g++ is installed and on PATH.'
                    : err?.message || 'Failed to invoke g++.'
            });
        });
        compile.stderr?.on('data', (data) => {
            compileError += data.toString();
        });
        compile.on('close', (code) => {
            if (compileSettled) {
                return;
            }
            compileSettled = true;
            if (code !== 0) {
                resolve({
                    success: false,
                    type: 'compile',
                    error: compileError.trim() || `g++ exited with code ${code}`
                });
                return;
            }
            executeBinary();
        });
    });
}
//# sourceMappingURL=runner.js.map