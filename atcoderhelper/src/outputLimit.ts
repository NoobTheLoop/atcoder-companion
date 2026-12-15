import { StringDecoder } from 'node:string_decoder';

export const defaultOutputLimitMiB = 10;
const pageSize = 64 * 1024;

// Store raw bytes in fixed-size pages. Small writes cannot create an unbounded
// list of buffers, and a UTF-8 character may cross any number of pipe reads.
export class LimitedOutput {
    readonly limitMiB: number;
    private pages: Buffer[] = [];
    private size = 0;

    constructor(configured?: number) {
        this.limitMiB = typeof configured === 'number' && Number.isInteger(configured)
            && configured >= 1 && configured <= 64 ? configured : defaultOutputLimitMiB;
    }

    append(chunk: Buffer): boolean {
        const remaining = this.limitMiB * 1024 * 1024 - this.size;
        const count = Math.min(remaining, chunk.length);
        let offset = 0;
        while (offset < count) {
            const position = this.size % pageSize;
            if (position === 0) {
                this.pages.push(Buffer.allocUnsafe(pageSize));
            }
            const length = Math.min(pageSize - position, count - offset);
            chunk.copy(this.pages[this.pages.length - 1], position, offset, offset + length);
            offset += length;
            this.size += length;
        }
        return chunk.length <= remaining;
    }

    preview() {
        // Leave a split character at the end of the preview out of the display.
        return this.size ? new StringDecoder('utf8').write(this.pages[0].subarray(0, this.size)) : '';
    }

    text(preserveWhitespace = false) {
        const value = Buffer.concat(this.pages, this.size).toString('utf8');
        return preserveWhitespace ? value : value.trim();
    }
}
