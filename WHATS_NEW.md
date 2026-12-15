# What's new in AtCoder Companion 0.1.0

This release covers the VS Code extension **0.1.0** and the browser extension **1.3.0**. It changes how submitting works, closes the local server to everything except the browser extension, and fixes runs that could hang. It also makes imports refresh correctly.

> **Update both extensions together.** Version 0.1.0 of the VS Code extension rejects imports from browser extension 1.2.6 and older.

## At a glance

| | Before (0.0.21 / 1.2.6) | Now (0.1.0 / 1.3.0) |
| --- | --- | --- |
| Clicking Submit on AtCoder | Done automatically once a verification token appeared; stuck on forms without one | Still automatic. Forms without a check are sent at once; if AtCoder shows a check, Companion waits for you to complete it (up to 5 minutes), then sends |
| Who can call `localhost:10043` | Any website (CORS open to all origins) | Only the browser extension; everything else gets 403 |
| Stopping a run whose program left a child process | Could hang forever | Finishes about 1 s after the stop |
| Closing the AtCoder tab without submitting | Submit locked for up to 5 minutes | Submit is freed at once |
| Reimporting a task | Never refreshed samples | Refreshes unedited samples; keeps your edits |
| Older task pages (heading before the section) | Imported no samples | Samples imported |
| Time limit | Configured default unless you set one | Read from the task page |
| Default optimization | `-O0` | `-O2`, like AtCoder |
| Second VS Code window | Error popup; never took over the port | Status bar indicator; takes over when the other window closes |
| Automated tests | 54 (mocha), no CI | 88 (mocha) plus browser fixtures; CI on Ubuntu and Windows |
| Tracked files in the repository | 5,273 files, about 62 MB | 77 files, about 0.5 MB |

## How it is better than the previous version

Most of the gains are in reliability and safety rather than raw speed. Where speed did improve, it is measured below.

- **Runs no longer hang.** A program that forked a child holding stdout kept a stopped run alive. That held for as long as the child lived, or forever. In testing, Stop took 13–15 seconds before the fix and about 1 second after.
- **Faster local runs by default.** Local builds now use `-O2` instead of `-O0`. Timings are closer to AtCoder's, and fewer runs are reported as TLE locally when they would pass on AtCoder.
- **Less waiting after a failed attempt.** Closing the tab, or pressing **Cancel tracking**, frees Submit immediately. Before, you had to wait out a 5-minute timer.
- **Lighter startup.** The extension activates once VS Code has finished starting (`onStartupFinished`), not on every event (`*`).
- **No manual fixes for the port.** A second window waits and takes over the port by itself, instead of showing an error that needed a reload.
- **Larger imports work.** The request size limit rose from about 100 KB to 10 MB, so tasks with long samples import.
- **Smaller, cleaner repository.** Removing `node_modules`, build output and the packaged `.vsix` from git cut the tracked size from about 62 MB to about 0.5 MB, so clones and diffs are much smaller.
- **Fewer dependencies.** `axios` (unused) and `cors` are gone. `npm audit` went from 20 findings to 8, all in test tooling, and the shipped dependencies have none.

## Changes in detail

### Submitting

- **Submit sends your solution for you.** Companion selects the task and a C++ language, fills in your code and clicks **Submit** on AtCoder. You don't need to click anything in the browser.
- **Verification is waited for, never skipped.** If AtCoder shows a verification check, the sidebar says so and Companion waits until you complete it (up to 5 minutes), then submits. Companion never completes or bypasses the check itself. Forms without a check are submitted at once; the old version got stuck on them.
- **Cancel tracking stops a pending submit.** Just before clicking, Companion asks VS Code whether the attempt is still wanted, so pressing **Cancel tracking** while it waits means nothing is sent.
- **Edits are detected.** If the task, language or code changes on the page before it is sent, Companion doesn't submit it. A submission you send by hand after editing is not tracked as Companion's, and the sidebar asks you to check My Submissions instead.
- **New: Cancel tracking.** While a submission is pending, a **Cancel tracking** button frees Submit. If a submission may already have been sent, Companion asks you to check My Submissions first. Late updates for a cancelled attempt are ignored.
- **The right file is submitted.** With the git diff view open, Companion could save and submit the old committed text instead of your file. It now uses only real files on disk. Path case is ignored only on Windows.

### Local server and security

- The server accepts requests only from the browser extension's own `chrome-extension://` origin, sent to `localhost:10043`. Web pages cannot call it, and DNS-rebinding requests are refused.
- Task pages no longer talk to `localhost`. The browser extension's background worker sends imports to fixed endpoints, using the tab's own URL.
- Imported samples are validated. Every error is returned as JSON, and import failures are shown on the AtCoder page.
- The unused `GET /sessions` route is removed.

### Importing tasks

- **Reimport refreshes samples you have not changed.** A task whose first import found no samples gets them on reimport. Your edits are kept, including a deliberately emptied list.
- **New: Reset Samples from AtCoder.** It's in the Testcases **…** menu and replaces your cases with the latest import after you confirm.
- **Older task pages work.** Samples are found whether the heading sits inside its section or just before it, in English and Japanese.
- **Time limits are imported.** They're read from the task page in English or Japanese, in seconds or milliseconds. The order is your override, then the imported limit, then the configured default. Clearing your override returns to the imported limit.
- Sessions saved by earlier versions keep loading.

### Local builds and runs

- Time limits and Stop always finish, even when the program leaves a child process running. Output received before the stop is still shown.
- The default optimization is now `-O2`.
- New standards: `gnu++17`, `gnu++20` and `gnu++23`.
- Documented: on Windows with MinGW, add `-Wl,--stack,268435456` to **Compiler Flags** if deep recursion crashes locally.

### VS Code integration

- A status bar item shows whether this window receives imports, or is waiting because another window holds the port.
- The extension activates after startup instead of on every event.

## Quality and tooling

- **More tests.** Mocha tests went from 54 to 88. They cover submit safety, the server's origin checks, imports, port takeover, sample refresh, time limits and runs that hang.
- **Browser fixtures run headless.** `npm run test:browser` checks the submit form and sample parsing in Chrome or Edge.
- **One command for every check.** Run `npm run check` from `atcoderhelper/`.
- **Continuous integration.** A GitHub Actions workflow runs `npm run check` on Ubuntu and Windows.

## Upgrading

1. Install VS Code extension 0.1.0.
2. Reload the browser extension from the `web/` folder (version 1.3.0), then refresh any open AtCoder pages.
3. Expect the same one-click flow: **Submit** in VS Code sends the solution. If AtCoder shows a verification check, complete it in the browser and Companion submits right after.
4. If you relied on `-O0` for local debugging, choose the **Debug** build preset, or set **Optimization** back to `O0`.

## Known limitations

- On Windows, a child process left running by your program keeps running until it exits by itself. Companion stops waiting for it.
- With older compilers such as MinGW GCC 6.3, the build cache does not reuse builds. These compilers cannot write dependency information to standard output.

The full list of changes is in [CHANGELOG.md](atcoderhelper/CHANGELOG.md).
