import { ChildProcess, execFile } from 'node:child_process';
import { join } from 'node:path';

// Each non-Windows child is launched as its own process group. On Windows,
// target only our child and its descendants (g++ also launches cc1plus/as/ld).
export const processOptions = { windowsHide: true, detached: process.platform !== 'win32' };

export function terminateTree(child: ChildProcess) {
    const running = () => child.exitCode === null && child.signalCode === null;
    if (!child.pid || !running()) {
        return;
    }
    if (process.platform === 'win32') {
        const tool = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'taskkill.exe');
        execFile(tool, ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, error => {
            if (error && running()) {
                child.kill('SIGKILL');
            }
        });
    } else {
        try {
            process.kill(-child.pid, 'SIGKILL');
        } catch {
            child.kill('SIGKILL');
        }
    }
}
