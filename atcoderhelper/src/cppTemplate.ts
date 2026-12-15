import * as fs from 'node:fs';
import * as path from 'node:path';

const starter = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    return 0;
}
`;

function writeNew(file: string, content: string | Buffer) {
    try {
        fs.writeFileSync(file, content, { flag: 'wx' });
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EEXIST') {
            throw err;
        }
    }
}

export function templateFile(setting: string, folder: string | undefined, storage: string) {
    const configured = setting.trim();
    if (configured) {
        if (!folder && !path.isAbsolute(configured)) {
            throw new Error('Open a workspace folder to resolve the relative template path.');
        }
        return path.resolve(folder ?? '', configured);
    }
    fs.mkdirSync(storage, { recursive: true });
    const file = path.join(storage, 'template.cpp');
    writeNew(file, starter);
    return file;
}

export function createSolution(cpp: string, setting: string, storage: string, warn: (message: string) => void) {
    if (fs.existsSync(cpp)) {
        return;
    }
    let content: string | Buffer;
    try {
        const file = templateFile(setting, path.dirname(cpp), storage);
        content = fs.readFileSync(file);
    } catch (err) {
        warn(`Could not read the C++ template. Using the built-in starter. ${(err as Error).message}`);
        content = starter;
    }
    writeNew(cpp, content);
}
