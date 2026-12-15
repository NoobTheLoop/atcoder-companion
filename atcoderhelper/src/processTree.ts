import { ChildProcess, execFile } from 'node:child_process';
import { join } from 'node:path';

// Each non-Windows child is launched as its own process group. On Windows,
// target only our child and its descendants (g++ also launches cc1plus/as/ld).
export const processOptions = { windowsHide: true, detached: process.platform !== 'win32' };

// Stops the program and everything it started. The parent may already have exited
// while a child it forked still runs and holds stdout open.
export function terminateTree(child: ChildProcess) {
    const running = () => child.exitCode === null && child.signalCode === null;
    if (!child.pid) {
        return;
    }
    if (process.platform === 'win32') {
        // taskkill /T walks the tree from a live parent only. Orphans that keep a
        // pipe open are released by the caller closing its end (see releaseStdio).
        if (!running()) {
            return;
        }
        const tool = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
        execFile(tool, ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, error => {
            if (error && running()) {
                child.kill('SIGKILL');
            }
        });
    } else {
        // Kill the whole group even after the parent exited. Its ID cannot be
        // reused while any member is alive, so this never hits another program.
        try {
            process.kill(-child.pid, 'SIGKILL');
        } catch {
            if (running()) {
                child.kill('SIGKILL');
            }
        }
    }
}

/** Closes our end of the pipes so a stopped run finishes even if a descendant survived. */
export function releaseStdio(child: ChildProcess) {
    child.stdin?.destroy();
    child.stdout?.destroy();
    child.stderr?.destroy();
}
