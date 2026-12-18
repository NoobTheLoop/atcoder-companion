import * as path from 'node:path';
import { judge } from './judge';
import { runCpp, RunOptions } from './runner';

export interface StressFiles {
    generator: string;
    reference: string;
}
export interface StressConfig extends StressFiles {
    solution: string;
    seed: number;
    count: number;
}

export interface StressResult {
    status: 'passed' | 'mismatch' | 'error' | 'cancelled';
    passed: number;
    seed: number;
    reason?: string;
    input?: string;
    expected?: string;
    actual?: string;
    debug?: string;
}

export function validateStress(config: StressConfig) {
    const { seed, count, generator, reference, solution } = config;
    if (!Number.isInteger(count) || count < 1 || count > 10000) {
        throw new Error('Choose between 1 and 10,000 tests.');
    }
    if (!Number.isSafeInteger(seed) || seed < 0 || seed + count - 1 > 2147483647) {
        throw new Error('Use seeds from 0 to 2147483647.');
    }
    const paths = [generator, reference, solution];
    if (!paths.every(file => file && /\.cpp$/i.test(file))) {
        throw new Error('Choose a generator, brute force and solution in C++.');
    }
    const unique = new Set(paths.map(file => process.platform === 'win32'
        ? path.resolve(file).toLowerCase() : path.resolve(file)));
    if (unique.size !== 3) {
        throw new Error('Choose three different C++ files.');
    }
}

export async function stressTest(config: StressConfig, options: RunOptions,
    progress: (passed: number, seed: number, stage: string) => void): Promise<StressResult> {
    validateStress(config);
    const helperCompiler = { ...options.compiler, onlineJudge: false };
    const stages = [
        ['Generator', config.generator],
        ['Brute force', config.reference],
        ['Solution', config.solution]
    ] as const;
    for (let passed = 0; passed < config.count; passed++) {
        const seed = config.seed + passed;
        let input: string | undefined;
        let expected: string | undefined;
        for (const [stage, file] of stages) {
            if (options.signal?.aborted) {
                return { status: 'cancelled', passed, seed };
            }
            progress(passed, seed, stage);
            const result: any = await runCpp(path.dirname(file), input ?? String(seed) + '\n', file, {
                ...options, preserveWhitespace: stage === 'Generator',
                compiler: stage === 'Solution' ? options.compiler : helperCompiler
            });
            if (result.type === 'cancelled' || options.signal?.aborted) {
                return { status: 'cancelled', passed, seed };
            }
            if (!result.success) {
                const detail = result.type === 'tle' ? 'Time limit exceeded'
                    : result.type === 'ole' ? 'Output limit exceeded'
                    : result.type === 'compile' ? 'Compilation failed' : 'Runtime error';
                return {
                    status: 'error', passed, seed, input, expected,
                    actual: stage === 'Solution' ? result.output : undefined,
                    reason: stage + ' · ' + detail,
                    debug: [result.error, result.stderr].filter(Boolean).join('\n')
                };
            }
            if (stage === 'Generator') {
                input = result.output;
                if (!input?.trim()) {
                    return { status: 'error', passed, seed, reason: 'Generator produced no input', debug: result.stderr };
                }
            } else if (stage === 'Brute force') {
                expected = result.output;
            } else if (!judge(expected!, result.output)) {
                return { status: 'mismatch', seed, passed, input, expected, actual: result.output, debug: result.stderr };
            }
        }
    }
    return { status: 'passed', passed: config.count, seed: config.seed + config.count - 1 };
}
