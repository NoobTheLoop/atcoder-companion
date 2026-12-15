import * as assert from 'node:assert/strict';
import { LimitedOutput } from '../outputLimit';

suite('Local stdout limit', () => {
    test('allows exactly 10 MiB and rejects the next byte', () => {
        const output = new LimitedOutput();
        const block = Buffer.alloc(1024 * 1024, 97);
        for (let i = 0; i < 10; i++) {
            assert.equal(output.append(block), true);
        }
        assert.equal(output.append(Buffer.from(' ')), false);
        assert.equal(output.text().length, 10 * block.length);
        assert.equal(output.preview(), 'a'.repeat(65536));
    });

    test('counts raw bytes across chunks including whitespace and UTF-8', () => {
        const output = new LimitedOutput(1);
        assert.ok(output.append(Buffer.alloc(1024 * 1024 - 2, 32)));
        assert.equal(output.append(Buffer.from('\u20ac')), false);
        assert.equal(output.preview().length, 65536);
    });

    test('decodes split characters and omits incomplete preview endings', () => {
        const output = new LimitedOutput();
        const first = 'a'.repeat(65535);
        const bytes = Buffer.from(first + '\u20ac');
        output.append(bytes.subarray(0, 65536));
        output.append(bytes.subarray(65536));
        assert.equal(output.preview(), first);
        assert.equal(output.text(), first + '\u20ac');
    });

    test('uses safe defaults and handles short output', () => {
        for (const setting of [0, -1, 1.5, NaN, Infinity, 65]) {
            assert.equal(new LimitedOutput(setting).limitMiB, 10);
        }
        const output = new LimitedOutput(2);
        assert.equal(output.limitMiB, 2);
        assert.equal(output.text(), '');
        output.append(Buffer.from(' 42\n'));
        assert.equal(output.preview(), ' 42\n');
        assert.equal(output.text(), '42');
    });
});
