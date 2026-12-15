type Doc = { uri: { scheme: string; fsPath: string } };

/** Paths are case-insensitive only on Windows. */
export function samePath(a: string, b: string, platform: string = process.platform) {
    return platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/** True for documents backed by a file on disk, not git:, untitled: or other virtual views. */
export function isFileDocument(doc: Doc) {
    return doc.uri.scheme === 'file';
}

export function findFileDocument<T extends Doc>(documents: readonly T[], file: string, platform?: string) {
    return documents.find(doc => isFileDocument(doc) && samePath(doc.uri.fsPath, file, platform));
}
