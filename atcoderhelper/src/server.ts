// The local bridge between the browser extension and this VS Code window.
import * as http from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import type { Sample } from './sessions';

/** Tests use another port so they never collide with a running VS Code. */
export const serverConfig = { port: 10043, retryMs: 3000 };

const extensionOrigin = /^chrome-extension:\/\/[a-p]{32}$/;

/**
 * Only the browser extension's service worker may call the bridge. Web pages cannot
 * send an extension Origin, and the Host check stops DNS rebinding.
 */
export function guard(req: Request, res: Response, next: NextFunction) {
    if (req.headers.host !== 'localhost:' + serverConfig.port || !extensionOrigin.test(req.headers.origin ?? '')) {
        res.status(403).json({ error: 'Only the AtCoder Companion browser extension can use this server.' });
        return;
    }
    next();
}

export function notFound(_req: Request, res: Response) {
    res.status(404).json({ error: 'Not found.' });
}

export function jsonErrors(err: any, _req: Request, res: Response, next: NextFunction) {
    if (res.headersSent) {
        next(err);
        return;
    }
    const status = Number(err?.status ?? err?.statusCode);
    const code = status >= 400 && status < 600 ? status : 500;
    const error = code === 413 ? 'The request is too large.'
        : err?.type === 'entity.parse.failed' ? 'The request is not valid JSON.'
        : String(err?.message || 'Internal error.');
    res.status(code).json({ error });
}

export function isSamples(value: unknown): value is Sample[] {
    return Array.isArray(value) && value.every(item => item !== null && typeof item === 'object'
        && typeof item.input === 'string' && typeof item.output === 'string');
}

export type ServerState = 'listening' | 'waiting';

/**
 * Listens on localhost. While another window holds the port, retries every few
 * seconds, so this window takes over when the other one closes.
 */
export function serve(app: http.RequestListener, onState: (state: ServerState) => void) {
    let current: http.Server | undefined;
    let timer: NodeJS.Timeout | undefined;
    let disposed = false;
    const attempt = () => {
        const server = http.createServer(app);
        server.once('error', () => {
            server.close();
            if (!disposed) {
                onState('waiting');
                timer = setTimeout(attempt, serverConfig.retryMs);
            }
        });
        server.listen(serverConfig.port, 'localhost', () => {
            if (disposed) {
                server.close();
                return;
            }
            current = server;
            onState('listening');
        });
    };
    attempt();
    return {
        dispose() {
            disposed = true;
            clearTimeout(timer);
            current?.close();
            current?.closeAllConnections();
        }
    };
}
