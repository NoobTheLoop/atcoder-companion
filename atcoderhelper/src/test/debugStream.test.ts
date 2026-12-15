import * as assert from 'node:assert/strict';
import { DebugChunk, DebugStream, debugByteLimit } from '../debugStream';

suite('Debug stream', () => {
    test('streams before exit and flushes exactly once', async () => {
        const chunks: DebugChunk[] = [];
        const stream = new DebugStream(chunk => chunks.push(chunk));
        stream.write(Buffer.from('first'));
        await new Promise(resolve => setTimeout(resolve, 100));
        assert.deepEqual(chunks, [{ text: 'first', truncated: false }]);
        stream.write(Buffer.from('last'));
        assert.equal(stream.finish(), 'firstlast');
        stream.write(Buffer.from('ignored'));
        assert.equal(stream.finish(), 'firstlast');
        assert.equal(chunks.length, 2);
    });

    test('preserves split UTF-8 characters', () => {
        const stream = new DebugStream();
        const bytes = Buffer.from('a\u20ac');
        stream.write(bytes.subarray(0, 2));
        stream.write(bytes.subarray(2));
        assert.equal(stream.finish(), 'a\u20ac');
    });

    test('caps bytes without partial characters or repeated warnings', () => {
        const chunks: DebugChunk[] = [];
        const stream = new DebugStream(chunk => chunks.push(chunk));
        const prefix = 'a'.repeat(debugByteLimit - 1);
        stream.write(Buffer.from(prefix + '\u20ac'));
        stream.write(Buffer.from('ignored'));
        assert.equal(stream.finish(), prefix);
        assert.deepEqual(chunks, [{ text: prefix, truncated: true }]);
    });

    test('handles empty output and exact limit', () => {
        const chunks: DebugChunk[] = [];
        new DebugStream(chunk => chunks.push(chunk)).finish();
        const stream = new DebugStream(chunk => chunks.push(chunk));
        stream.write(Buffer.alloc(debugByteLimit, 65));
        stream.finish();
        assert.equal(chunks.length, 1);
        assert.equal(chunks[0].truncated, false);
    });
});
