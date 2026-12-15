import { StringDecoder } from 'node:string_decoder';

export const debugByteLimit = 64 * 1024;

export interface DebugChunk {
    text: string;
    truncated: boolean;
}

// Drain the pipe even after reaching the display limit so logging can't block the solution.
export class DebugStream {
    private decoder = new StringDecoder('utf8');
    private remaining = debugByteLimit;
    private pending = '';
    private captured = '';
    private timer?: NodeJS.Timeout;
    private closed = false;

    constructor(private emit?: (chunk: DebugChunk) => void) {}

    write(chunk: Buffer) {
        if (this.closed) {
            return;
        }
        const size = Math.min(this.remaining, chunk.length);
        this.pending += this.decoder.write(chunk.subarray(0, size));
        this.remaining -= size;
        if (size < chunk.length) {
            this.closed = true;
            this.flush(true);
        } else if (!this.timer) {
            this.timer = setTimeout(() => this.flush(false), 50);
        }
    }

    private flush(truncated: boolean) {
        clearTimeout(this.timer);
        this.timer = undefined;
        if (this.pending || truncated) {
            this.captured += this.pending;
            this.emit?.({ text: this.pending, truncated });
            this.pending = '';
        }
    }

    finish() {
        if (!this.closed) {
            this.closed = true;
            this.pending += this.decoder.end();
            this.flush(false);
        }
        return this.captured;
    }
}
