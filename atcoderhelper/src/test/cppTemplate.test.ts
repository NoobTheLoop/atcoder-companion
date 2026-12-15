import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createSolution, templateFile } from '../cppTemplate';

suite('C++ template imports', () => {
    let dir: string;
    let storage: string;
    const file = (name: string) => path.join(dir, name);
    const read = (name: string) => fs.readFileSync(file(name), 'utf8');
    const create = (name: string, setting = '') => createSolution(file(name), setting, storage, assert.fail);

    setup(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atcoder-template-'));
        storage = file('storage');
    });
    teardown(() => fs.rmSync(dir, { recursive: true }));

    test('default starter can be edited and is never regenerated over edits', () => {
        create('A.cpp');
        assert.match(read('A.cpp'), /int main/);
        fs.writeFileSync(templateFile('', undefined, storage), '// edited');
        create('B.cpp');
        assert.equal(read('B.cpp'), '// edited');
    });

    test('reads saved content on each import and supports changing paths', () => {
        fs.writeFileSync(file('my template.cpp'), '// π\r\n');
        create('A.cpp', file('my template.cpp'));
        assert.equal(read('A.cpp'), '// π\r\n');
        fs.writeFileSync(file('my template.cpp'), '// changed');
        create('B.cpp', 'my template.cpp');
        assert.equal(read('B.cpp'), '// changed');
        fs.writeFileSync(file('new.cpp'), '// alternate');
        create('C.cpp', 'new.cpp');
        assert.equal(read('C.cpp'), '// alternate');
    });

    test('reimport skips template reads and preserves solutions including empty files', () => {
        for (const content of ['// solved', '']) {
            fs.writeFileSync(file('A.cpp'), content);
            create('A.cpp', 'missing.cpp');
            assert.equal(read('A.cpp'), content);
        }
    });

    test('warns and uses the built-in starter for missing files', () => {
        const warnings: string[] = [];
        createSolution(file('A.cpp'), 'missing.cpp', storage, msg => warnings.push(msg));
        assert.equal(warnings.length, 1);
        assert.match(read('A.cpp'), /int main/);
    });
});
