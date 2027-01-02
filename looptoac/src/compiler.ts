import type { WorkspaceConfiguration } from 'vscode';

export const presets = {
    Custom: 'Use the selected optimization level',
    Debug: '-O0 -g -DLOCAL',
    Release: '-O2 -DNDEBUG'
};

export interface CompilerSettings {
    compilerPath?: string;
    cppStandard?: string;
    optimization?: string;
    buildPreset?: string;
    onlineJudge?: boolean;
    compilerFlags?: string[];
    diagnostics?: (file: string, text: string) => void;
}

export function compilerSettings(config: Pick<WorkspaceConfiguration, 'get'>): CompilerSettings {
    return {
        compilerPath: config.get<string>('compilerPath'),
        cppStandard: config.get<string>('cppStandard'),
        optimization: config.get<string>('optimization'),
        buildPreset: config.get<string>('buildPreset'),
        onlineJudge: config.get<boolean>('onlineJudge', false),
        compilerFlags: config.get<string[]>('compilerFlags')
    };
}

// Each list entry is one argv element, including paths containing spaces.
// The extension owns the output, language mode and Make dependency stream.
export function compilerArgs(settings: CompilerSettings = {}) {
    const { cppStandard = 'c++17', optimization = 'O2', buildPreset = 'Custom', compilerFlags = [] } = settings;
    if (!['c++17', 'c++20', 'c++23', 'gnu++17', 'gnu++20', 'gnu++23'].includes(cppStandard) ||
        !['O0', 'O1', 'O2', 'O3', 'Og', 'Os'].includes(optimization) ||
        !Object.hasOwn(presets, buildPreset)) {
        throw new Error('Check the C++ standard, optimization and build preset in Universal CPH settings.');
    }
    if (!Array.isArray(compilerFlags)) {
        throw new Error('Compiler Flags must be a list with one argument per item.');
    }
    const reserved = /^(?:-o|-M|-O|-std(?:=|$)|--output|--std|-Wp,|-Xpreprocessor|-(?:c|S|E|fsyntax-only|emit-llvm|-help|-version|x|-)$)/;
    const extras: string[] = [];
    let operand = false;
    for (const value of compilerFlags) {
        const arg = typeof value === 'string' ? value.trim() : '';
        if (!arg || /[\0\r\n]/.test(arg) || arg.startsWith('@') ||
            (!operand && (!arg.startsWith('-') || reserved.test(arg)))) {
            throw new Error('Invalid or reserved compiler argument "' + arg +
                '". Use one flag per item. Set the standard and optimization separately.');
        }
        extras.push(arg);
        operand = !operand && ['-I', '-D', '-U', '-L', '-l', '-include', '-isystem', '-iquote', '-idirafter'].includes(arg);
    }
    if (operand) {
        throw new Error('Missing value after ' + extras[extras.length - 1]);
    }
    const mode = buildPreset === 'Custom' ? ['-' + optimization] : presets[buildPreset as keyof typeof presets].split(' ');
    // GCC processes -D and -U in order. Override Debug and custom macros only in judge mode.
    const judgeFlags = settings.onlineJudge ? ['-ULOCAL', '-UONLINE_JUDGE', '-DONLINE_JUDGE'] : [];
    return ['-std=' + cppStandard, ...mode, ...extras, ...judgeFlags, '-MMD', '-MF', '-', '-MT', 'solution'];
}
