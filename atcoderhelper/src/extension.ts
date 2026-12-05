
import * as vscode from 'vscode';

import express = require('express');

import cors = require('cors');

import {

    openTestcasePanel,

    setProblemUrl,

    testcaseSidebar,

    TestcaseSidebarProvider

} from './panel';

const fs = require('fs');

const path = require('path');

// =========================
// PENDING SUBMIT QUEUE
// =========================
let latestSubmit: any = null;

// =========================
// PER-PROBLEM SESSION STORE
// key = normalized task URL
// =========================
interface ProblemSession {
    title: string;
    url: string;
    cppPath: string;
    samples: any[];
    submitUrl: string;
}

const sessions = new Map<string, ProblemSession>();

function normalizeTaskUrl(rawUrl: string): string {
    try {
        const parsed = new URL(rawUrl);
        return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    } catch {
        return rawUrl;
    }
}

// Derive AtCoder's submit page URL from a task URL
// e.g. https://atcoder.jp/contests/abc300/tasks/abc300_a
//   -> https://atcoder.jp/contests/abc300/submit?taskScreenName=abc300_a
function deriveSubmitUrl(taskUrl: string): string {
    try {
        const u = new URL(taskUrl);
        const m = u.pathname.match(/^\/contests\/([^/]+)\/tasks\/([^/]+)/);
        if (m) {
            return `${u.origin}/contests/${m[1]}/submit?taskScreenName=${m[2]}`;
        }
    } catch {
        // ignore
    }
    return '';
}

function urlsMatchTarget(requestUrl: string, targetUrl: string): boolean {
    if (!requestUrl) {
        return false;
    }
    let reqParsed: URL;
    try {
        reqParsed = new URL(requestUrl);
    } catch {
        return false;
    }

    // Only /submit pages should consume queued submissions so open /tasks tabs don't steal them
    if (!reqParsed.pathname.includes('/submit')) {
        return false;
    }

    if (!targetUrl) {
        return true;
    }

    const reqNorm = normalizeTaskUrl(requestUrl);
    const targetNorm = normalizeTaskUrl(targetUrl);
    if (reqNorm === targetNorm) {
        return true;
    }
    try {
        const targetPath = new URL(targetUrl).pathname;
        const reqContest = reqParsed.pathname.match(/^\/contests\/([^/]+)/);
        const targetContest = targetPath.match(/^\/contests\/([^/]+)/);
        if (
            reqContest &&
            targetContest &&
            reqContest[1] === targetContest[1]
        ) {
            return true;
        }
    } catch {
        return false;
    }
    return false;
}

export function activate(
    context: vscode.ExtensionContext
) {

    console.log(
        'AtCoder Helper Active'
    );

    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            TestcaseSidebarProvider.viewType,
            testcaseSidebar,
            {
                webviewOptions: {
                    retainContextWhenHidden: true
                }
            }
        ),
        vscode.commands.registerCommand('atcoderhelper.openTestcases', () => {
            vscode.commands.executeCommand('atcoderhelper.testcasesView.focus');
        })
    );

    const app =
        express();

    app.use(cors());

    app.use(express.json());

    // =========================
    // TEST ROUTE
    // =========================
    app.get(

        '/',

        (req,res)=>{

            res.send(
                'AtCoder Helper Running'
            );
        }
    );

    // =========================
    // RECEIVE SUBMIT FROM VSCODE SIDEBAR
    // (queues code + opens submit URL in browser)
    // =========================
    app.post(

        '/submit',

        async (req: any, res: any)=>{

            latestSubmit =
                req.body;

            console.log(
                'SUBMIT RECEIVED'
            );

            // Auto-open the submit page in the browser if we have a URL
            const submitUrl =
                latestSubmit?.submitUrl ||
                (latestSubmit?.url ? deriveSubmitUrl(latestSubmit.url) : '');

            if (submitUrl) {
                await vscode.env.openExternal(
                    vscode.Uri.parse(submitUrl)
                );
            }

            res.json({

                success: true
            });
        }
    );

    // =========================
    // BROWSER POLLS FOR PENDING SUBMISSION
    // =========================
    app.get(

        '/submit',

        (req: any,res: any)=>{

            if(
                latestSubmit
            ){

                const reqUrl =
                    typeof req.query.url === 'string'
                        ? req.query.url
                        : '';

                if(
                    urlsMatchTarget(reqUrl, latestSubmit.url || '')
                ){

                    res.json(
                        latestSubmit
                    );

                    latestSubmit =
                        null;

                    return;
                }
            }

            res.json({

                type:'none'
            });
        }
    );

    // =========================
    // BROWSER SENDS SESSION LIST
    // =========================
    app.get(

        '/sessions',

        (req: any, res: any) => {

            const list = Array.from(sessions.values()).map((s) => ({
                title: s.title,
                url: s.url,
                sampleCount: s.samples.length
            }));

            res.json(list);
        }
    );

    // =========================
    // RECEIVE PROBLEM FROM BROWSER
    // =========================
    app.post(

        '/',

        async (req: any,res: any)=>{

            try{

                const data =
                    req.body;

                console.log(data);

                setProblemUrl(
                    data.url
                );

                // CHECK WORKSPACE
                const workspaceFolders =
                    vscode.workspace.workspaceFolders;

                if(
                    !workspaceFolders
                ){

                    vscode.window.showErrorMessage(
                        'Open a folder in VS Code first'
                    );

                    res.status(400).json({

                        error:
                            'No folder open'
                    });

                    return;
                }

                // ROOT FOLDER
                const folder =
                    workspaceFolders[0]
                    .uri.fsPath;

                // SAFE FILE NAME
                const rawTitle =
                    typeof data.title === 'string' && data.title.trim()
                        ? data.title.trim()
                        : 'problem';

                const safeTitle =
                    rawTitle.replace(

                        /[<>:"/\\\\|?*]/g,

                        '_'
                    );

                const safeCppName =
                    safeTitle
                    .replace(/\s+/g,'_');

                const cpp =
                    path.join(
                        folder,
                        safeCppName + '.cpp'
                    );

                // FILE EXISTS
                if(
                    fs.existsSync(cpp)
                ){

                    const doc =
                        await vscode.workspace.openTextDocument(
                            cpp
                        );

                    await vscode.window.showTextDocument(
                        doc
                    );
                }
                else{

                    fs.writeFileSync(

                        cpp,

`#include <bits/stdc++.h>
using namespace std;

`
                    );

                    const doc =
                        await vscode.workspace.openTextDocument(
                            cpp
                        );

                    await vscode.window.showTextDocument(
                        doc
                    );
                }

                // =========================
                // SESSION: check if we already have one for this problem
                // If yes, restore its testcases; if no, create new session
                // =========================
                const normUrl = normalizeTaskUrl(data.url || '');
                const submitUrl = deriveSubmitUrl(data.url || '');
                let sessionSamples = data.samples || [];

                if (normUrl && sessions.has(normUrl)) {

                    // Existing session - restore saved testcases
                    const existing = sessions.get(normUrl)!;
                    sessionSamples = existing.samples;
                    existing.cppPath = cpp; // update cpp path in case folder changed

                    console.log(
                        'RESTORING SESSION for',
                        rawTitle,
                        'with',
                        sessionSamples.length,
                        'testcases'
                    );

                } else if (normUrl) {

                    // New session
                    sessions.set(normUrl, {
                        title: rawTitle,
                        url: data.url,
                        cppPath: cpp,
                        samples: sessionSamples,
                        submitUrl
                    });

                    console.log(
                        'NEW SESSION for',
                        rawTitle
                    );
                }

                // OPEN SIDEBAR
                openTestcasePanel(
                    sessionSamples,
                    {
                        title: rawTitle,
                        url: data.url,
                        cppPath: cpp,
                        submitUrl,
                        onSamplesChanged: (updated: any[]) => {
                            if (normUrl && sessions.has(normUrl)) {
                                sessions.get(normUrl)!.samples = updated;
                            }
                        }
                    }
                );

                res.json({

                    success:true
                });
            }
            catch(err:any){

                console.log(err);

                res.status(500).json({

                    error:err.message
                });
            }
        }
    );

    // =========================
    // START SERVER
    // =========================
    app.listen(

        10043,

        ()=>{

            console.log(
                'Listening on 10043'
            );
        }
    );
}

export function deactivate(){}
