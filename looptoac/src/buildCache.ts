import { spawn } from 'node:child_process';
import { CompilerSettings, compilerArgs } from './compiler';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, mkdtempSync, promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { processOptions, terminateTree } from './processTree';

function compile(file: string, cpp: string, exe: string, flags: string[], settings: CompilerSettings, signal?: AbortSignal) {
    return new Promise<string>((resolve, reject) => {
        signal?.throwIfAborted();
        const child = spawn(file, [cpp, '-o', exe, ...flags], { cwd: path.dirname(cpp), ...processOptions });
        const cancel = () => terminateTree(child);
        signal?.addEventListener('abort', cancel, { once: true });
        const stdout: Buffer[] = [];
        const stderr: Buffer[] = [];
        let bytes = 0;
        const limit = 8 * 1024 * 1024;
        const collect = (chunks: Buffer[], chunk: Buffer) => {
            if (bytes > limit) {
                return;
            }
            bytes += chunk.length;
            if (bytes > limit) {
                cancel();
            } else {
                chunks.push(chunk);
            }
        };
        child.stdout.on('data', chunk => collect(stdout, chunk));
        child.stderr.on('data', chunk => collect(stderr, chunk));
        child.on('error', reject);
        child.on('close', code => {
            signal?.removeEventListener('abort', cancel);
            if (signal?.aborted) {
                reject(signal.reason);
            } else if (bytes > limit) {
                reject(new Error('Compiler output exceeded 8 MiB.'));
            } else if (code !== 0) {
                reject(new Error(Buffer.concat(stderr).toString().trim() || path.basename(file) + ' exited with code ' + code));
            } else {
                if (stderr.length) {
                    settings.diagnostics?.(cpp, Buffer.concat(stderr).toString());
                }
                resolve(Buffer.concat(stdout).toString());
            }
        });
    });
}

const builds = new Map<string, { compiler: string; files: string[]; hash: string }>();
const queues = new Map<string, Promise<void>>();
let buildDirectory: string | undefined;
let generation = 0;

export async function clearBuildCache() {
    generation++;
    builds.clear();
    const directory = buildDirectory;
    buildDirectory = undefined;
    if (directory) {
        // New runs get a fresh directory. Let existing runs release their binaries first.
        await Promise.all(queues.values());
        await fs.rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
            .catch(error => console.warn('Universal CPH could not remove its temporary build directory', error));
    }
}

// Serialize builds and runs so a rebuild cannot replace a running binary.
export async function withBuild<T>(cpp: string, execute: (exe: string, cached: boolean) => Promise<T>, signal?: AbortSignal, settings: CompilerSettings = {}) {
    const source = path.resolve(cpp);
    if (!/\.cpp$/i.test(source)) {
        throw new Error('Expected a .cpp source file.');
    }
    const key = process.platform === 'win32' ? source.toLowerCase() : source;
    const previous = queues.get(key);
    let release!: () => void;
    const ready = new Promise<void>(resolve => { release = resolve; });
    queues.set(key, ready);
    try {
        await previous;
        signal?.throwIfAborted();
        // One private folder per extension host, with distinct targets for same-named sources.
        buildDirectory ??= mkdtempSync(path.join(tmpdir(), 'looptoac-'));
        const exe = path.join(buildDirectory, createHash('sha256').update(key).digest('hex') + '.exe');
        const cached = await prepare(source, exe, settings, signal);
        signal?.throwIfAborted();
        return await execute(exe, cached);
    } finally {
        release();
        if (queues.get(key) === ready) {
            queues.delete(key);
        }
    }
}

// Keep both the number of open streams and the number of pending PATH probes bounded.
const ioBatch = 4;

async function fileDigest(file: string, signal?: AbortSignal) {
    const content = createHash('sha256');
    for await (const chunk of createReadStream(file, { signal })) {
        content.update(chunk);
    }
    return content.digest();
}

async function fingerprint(files: string[], signal?: AbortSignal) {
    const hash = createHash('sha256');
    for (let i = 0; i < files.length; i += ioBatch) {
        // Preserve dependency order and finish all reads before a failed check
        // can trigger a rebuild (an open executable may be locked on Windows).
        const reads = files.slice(i, i + ioBatch).map(file => fileDigest(file, signal));
        for (const result of await Promise.allSettled(reads)) {
            if (result.status === 'rejected') { throw result.reason; }
            hash.update(result.value);
        }
    }
    return hash.digest('hex');
}

// GCC emits a Make rule. Unescape spaces and hashes without dropping Windows
// directory separators. An unreadable dependency list disables reuse.
export function dependencies(output: string, cpp: string) {
    const rule = output.replace(/\\\r?\n/g, ' ').trim();
    if (!rule.startsWith('solution:') || /[\r\n]/.test(rule)) {
        return [];
    }
    const words = rule.slice('solution:'.length).match(/(?:\\[ \t#]|[^\s])+/g) ?? [];
    const files = words.map(word => path.resolve(path.dirname(cpp),
        word.replace(/\\([ \t#])/g, '$1').replace(/\$\$/g, '$')));
    return files[0] === cpp ? files : [];
}

async function findCompiler(configured: string, flags: string[]) {
    const command = configured.trim() || 'g++';
    const name = process.platform === 'win32' && !command.toLowerCase().endsWith('.exe') ? command + '.exe' : command;
    const absolute = path.isAbsolute(name);
    if (!absolute && path.basename(name) !== name) {
        throw new Error('Compiler Path must be an absolute path or a compiler name on PATH.');
    }
    const dirs = absolute ? ['.'] : (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
    for (let i = 0; i < dirs.length; i += ioBatch) {
        const probes = dirs.slice(i, i + ioBatch).map(async dir => {
            const file = absolute ? name : path.resolve(dir.replace(/^"|"$/g, ''), name);
            const stat = await fs.stat(file).catch(() => undefined);
            return { file, stat };
        });
        // A faster response must never take precedence over an earlier PATH entry.
        for (const probe of probes) {
            const { file, stat } = await probe;
            if (!stat?.isFile()) { continue; }
            const { CPATH, CPLUS_INCLUDE_PATH, LIBRARY_PATH, GCC_EXEC_PREFIX } = process.env;
            const id = JSON.stringify([file, stat.size, stat.mtimeMs, flags, CPATH, CPLUS_INCLUDE_PATH, LIBRARY_PATH, GCC_EXEC_PREFIX]);
            return { file, id };
        }
    }
    throw new Error('Compiler not found: ' + command + '. Check Compiler Path in Universal CPH settings.');
}

// Windows refuses to replace an executable while it is open, for example while antivirus
// scans the old one or a finished run is still exiting. Those locks clear within moments.
export async function replaceFile(from: string, to: string, rename = fs.rename) {
    for (let attempt = 1; ; attempt++) {
        try {
            return await rename(from, to);
        } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            if (attempt >= 8 || !['EPERM', 'EACCES', 'EBUSY'].includes(code ?? '')) {
                throw error;
            }
            await new Promise(resolve => setTimeout(resolve, Math.min(50 * 2 ** attempt, 500)));
        }
    }
}

async function prepare(cpp: string, exe: string, settings: CompilerSettings, signal?: AbortSignal) {
    const epoch = generation;
    const flags = compilerArgs(settings);
    const compiler = await findCompiler(settings.compilerPath ?? '', flags);
    const entry = builds.get(cpp);
    if (entry && entry.compiler === compiler.id &&
        await fingerprint(entry.files, signal).catch(() => undefined) === entry.hash && epoch === generation) {
        return true;
    }
    signal?.throwIfAborted();
    builds.delete(cpp);
    const before = await fingerprint([cpp], signal);
    const started = Date.now();
    // A compiler that exits successfully without linking must never run an old binary.
    const temporary = path.join(path.dirname(exe), '.looptoac-' + randomUUID() + '.exe');
    let stdout: string;
    try {
        stdout = await compile(compiler.file, cpp, temporary, flags, settings, signal);
        if (await fingerprint([cpp], signal) !== before) {
            throw new Error('Source changed during compilation. Run again to build the latest version.');
        }
        if (!(await fs.stat(temporary).catch(() => undefined))?.isFile()) {
            throw new Error('Compiler produced no executable. Check Compiler Flags and Compiler Path.');
        }
        signal?.throwIfAborted();
        await replaceFile(temporary, exe);
    } finally {
        await fs.rm(temporary, { force: true }).catch(() => undefined);
    }
    const inputs = dependencies(stdout, cpp);
    if (inputs.length) {
        const files = [...inputs, exe];
        try {
            const hash = await fingerprint(files, signal);
            for (const file of inputs) {
                if ((await fs.stat(file)).mtimeMs >= started) {
                    return false;
                }
            }
            if (!signal?.aborted && epoch === generation) {
                builds.set(cpp, { compiler: compiler.id, files, hash });
            }
        } catch {
            // If a dependency cannot be verified, use this build only once.
        }
    }
    return false;
}
