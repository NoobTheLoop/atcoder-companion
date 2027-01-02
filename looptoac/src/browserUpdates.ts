import * as vscode from 'vscode';
import { configuration } from './settings';

const repo = 'NoobTheLoop/LoopToAC';
const releases = 'https://github.com/' + repo + '/releases';
const day = 24 * 60 * 60 * 1000;
const cacheKey = 'looptoac.browserRelease.v1';
const notifiedKey = 'looptoac.browserNotified.v1';
const firstReporter = '1.7.1';
const versionPattern = /^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/;

interface Release {
    tag: string;
    version: string;
}

interface Cache {
    checkedAt: number;
    release?: Release;
}

function validVersion(value: unknown): value is string {
    return typeof value === 'string' && versionPattern.test(value) && value.split('.').every(part => Number(part) <= 65535);
}

export function newer(candidate: string, current: string) {
    const a = candidate.split('.').map(Number);
    const b = current.split('.').map(Number);
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) { return a[i] > b[i]; }
    }
    return false;
}

// The release tag is the VS Code version. Only the browser ZIP names its version.
export function browserRelease(data: unknown): Release | undefined {
    const item = data as { tag_name?: unknown; draft?: boolean; prerelease?: boolean; assets?: unknown };
    const tag = item?.tag_name;
    if (item?.draft || item?.prerelease || typeof tag !== 'string' || !tag.startsWith('v') ||
        !validVersion(tag.slice(1)) || !Array.isArray(item.assets)) { return; }
    const versions = item.assets.filter(asset => asset?.state === 'uploaded' && typeof asset.name === 'string')
        .map(asset => /^looptoac-web-([\d.]+)\.zip$/.exec(asset.name)?.[1]).filter(validVersion);
    if (versions.length === 1) { return { tag, version: versions[0] }; }
}

async function latestRelease() {
    const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Universal-CPH' },
        redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(5000)
    });
    if (response.ok) { return browserRelease(await response.json()); }
}

export class BrowserUpdates {
    // The last successful handoff in this window is the only evidence of a running companion.
    // Empty means a legacy companion connected without a version header.
    private reported?: string;
    private cache?: Cache;
    private pending?: Promise<void>;
    private manual = false;
    private disposed = false;

    constructor(private state: Pick<vscode.Memento, 'get' | 'update'>, private changed: () => void) {
        this.cache = state.get<Cache>(cacheKey);
    }

    private get enabled() { return configuration().get('autoCheckBrowserUpdates', true); }

    get available() {
        const version = this.cache?.release?.version;
        return this.enabled && this.reported && validVersion(version) && newer(version, this.reported) ? version : undefined;
    }

    get tooltip() {
        const seen = this.reported === undefined ? 'Import a problem to detect the browser companion.'
            : this.reported ? 'Browser companion ' + this.reported + '.' : 'The browser companion did not report a version.';
        return seen + (this.available ? ' Version ' + this.available + ' is available.' : '') +
            '\nClick to check for browser extension updates.';
    }

    connected(version?: string) {
        if (this.disposed || (version !== undefined && !validVersion(version))) { return; }
        if (this.reported !== (version ?? '')) {
            this.reported = version ?? '';
            this.changed();
        }
        if (this.enabled) { void this.check(false); }
    }

    check(manual = true): Promise<void> {
        if (this.disposed) { return Promise.resolve(); }
        // A manual check can join an automatic request and still receive a result.
        this.manual ||= manual;
        this.pending ??= this.refresh().catch(err => {
            console.warn('Universal CPH browser update check failed', err);
        }).finally(() => {
            this.pending = undefined;
            this.manual = false;
        });
        return this.pending;
    }

    private async refresh() {
        const age = Date.now() - (this.cache?.checkedAt ?? 0);
        if (this.manual || !this.cache || age < 0 || age >= day) {
            // Cache failures too. Offline work and rate limits must not cause repeated requests.
            const release = await latestRelease().catch(() => undefined);
            if (this.disposed) { return; }
            this.cache = { checkedAt: Date.now(), release };
            this.changed();
            await this.state.update(cacheKey, this.cache);
        }
        if (this.disposed || (!this.manual && !this.enabled)) { return; }
        // Don't hold up the next check while a notification sits in the notification center.
        void this.notify(this.manual).catch(err => console.warn('Could not display the Universal CPH browser update', err));
    }

    private async notify(manual: boolean) {
        const release = this.cache?.release;
        if (!release || !validVersion(release.version) || typeof release.tag !== 'string' ||
            !release.tag.startsWith('v') || !validVersion(release.tag.slice(1))) {
            if (manual) {
                const choice = await vscode.window.showWarningMessage('Could not check browser updates on GitHub. Try again later.', 'Open Releases');
                if (choice) { await this.open(releases); }
            }
            return;
        }
        const { version, tag } = release;
        const current = this.reported;
        const update = current && newer(version, current);
        const legacy = current === '' && !newer(firstReporter, version);
        if (!manual && ((!update && !legacy) || this.state.get(notifiedKey) === version)) { return; }
        if (current && !update) {
            await vscode.window.showInformationMessage(current === version
                ? 'Universal CPH browser companion ' + current + ' is up to date.'
                : 'Browser companion ' + current + ' is newer than the GitHub release (' + version + ').');
            return;
        }
        if (update || legacy) { await this.state.update(notifiedKey, version); }
        if (this.disposed || this.reported !== current) { return; }
        const message = update ? 'Universal CPH browser update available (' + current + ' → ' + version + ').'
            : (current === undefined ? 'Import a problem to detect your browser version.' : 'Your companion did not report its version.')
                + ' Latest browser release on GitHub is ' + version + '.';
        const choice = await vscode.window.showInformationMessage(message +
            ' Extract the ZIP into your extension folder, then click Reload in Brave or Chrome.', 'Download ZIP', 'View Release');
        if (choice === 'Download ZIP' && this.reported === current && this.cache?.release === release) {
            // Build the URL locally. Neither the browser nor release metadata supplies an arbitrary link.
            await this.open(releases + '/download/' + tag + '/looptoac-web-' + version + '.zip');
        } else if (choice === 'View Release') {
            await this.open(releases + '/tag/' + tag);
        }
    }

    private async open(url: string) {
        if (this.disposed) { return; }
        try {
            if (await vscode.env.openExternal(vscode.Uri.parse(url))) { return; }
        } catch { /* Give the user the same link if no browser is configured. */ }
        void vscode.window.showWarningMessage('Could not open GitHub. Visit ' + releases + ' to update Universal CPH.');
    }

    dispose() { this.disposed = true; }
}
