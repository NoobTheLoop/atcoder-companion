import * as path from 'node:path';
import * as vscode from 'vscode';
import { StressFiles, stressTest, validateStress } from './stress';
import { RunOptions } from './runner';
import { findFileDocument, samePath } from './documents';

export class StressPanel {
    private failure?: { input: string; output: string };
    private files: Partial<StressFiles>;
    private key: string;

    constructor(private state: vscode.Memento, private solution: string) {
        this.key = 'atcoderhelper.stress.v1:' + solution;
        this.files = state.get<Partial<StressFiles>>(this.key) ?? {};
    }

    settings() {
        return {
            type: 'stress_files', generator: this.files.generator, reference: this.files.reference
        };
    }

    async choose(role: 'generator' | 'reference') {
        const selected = await vscode.window.showOpenDialog({
            title: role === 'generator' ? 'Choose input generator' : 'Choose brute-force reference',
            defaultUri: vscode.Uri.file(path.dirname(this.solution)),
            filters: { 'C++ source': ['cpp'] }, canSelectMany: false
        });
        if (selected?.length) {
            const file = selected[0].fsPath;
            const other = role === 'generator' ? this.files.reference : this.files.generator;
            if ([this.solution, other].some(value => value !== undefined && samePath(value, file))) {
                throw new Error('Choose three different C++ files.');
            }
            this.files = { ...this.files, [role]: file };
            await this.state.update(this.key, this.files);
        }
        return this.settings();
    }

    takeFailure() {
        const sample = this.failure;
        this.failure = undefined;
        return sample;
    }

    async start(seed: number, count: number, options: RunOptions, reply: (payload: object) => void) {
        this.failure = undefined;
        const config = {
            seed, count, solution: this.solution,
            generator: this.files.generator ?? '', reference: this.files.reference ?? ''
        };
        validateStress(config);
        for (const file of [config.generator, config.reference, config.solution]) {
            options.signal?.throwIfAborted();
            const doc = findFileDocument(vscode.workspace.textDocuments, file);
            if (doc?.isDirty && (!await doc.save() || doc.isDirty)) {
                throw new Error('Save ' + path.basename(file) + ' before starting.');
            }
        }
        const result = await stressTest(config, options, (passed, current, stage) =>
            reply({ type: 'stress_progress', passed, seed: current, stage }));
        if (result.input !== undefined && result.expected !== undefined) {
            this.failure = { input: result.input, output: result.expected };
        }
        const preview = (value?: string) => value && value.length > 8192
            ? value.slice(0, 8192) + '\n… preview truncated' : value;
        reply({
            type: 'stress_done', ...result, canSave: !!this.failure,
            input: preview(result.input), expected: preview(result.expected),
            actual: preview(result.actual), debug: preview(result.debug)
        });
    }
}
