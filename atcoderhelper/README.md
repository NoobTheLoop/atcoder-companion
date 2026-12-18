# AtCoder Companion

Import AtCoder samples, run C++ solutions locally, and follow official verdicts in the VS Code sidebar.

## Setup

1. Open a solutions folder in VS Code 1.120.0 or newer. Install a GCC-compatible compiler and ensure `g++` is on PATH, or run **AtCoder Companion: Choose C++ Compiler**.
2. Get the [project](https://github.com/NoobTheLoop/atcoder-companion) and locate its `web/` folder. In Brave or Chrome, open `brave://extensions` or `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select `web/` and pin AtCoder Companion. Use browser extension **1.3.0** with VS Code extension **0.1.0**. Update both together: older browser extensions cannot import into this version.
3. Sign in to [AtCoder](https://atcoder.jp/) in your default browser. Open a task and click the toolbar icon. The linked C++ file and sample cases open in VS Code.

## Daily use

- Choose **Run All** or run one case. Use `std::cerr` for debug output and **Ctrl+Alt+.** to stop a local run.
- Turn on **Online Judge** below **Run All** to compile your solution with `ONLINE_JUDGE` defined and `LOCAL` undefined. This skips code guarded by `#ifndef ONLINE_JUDGE`, including local file redirection. The switch also applies to your solution during stress tests. Generators, references and submissions stay unchanged.
- The switch is off by default and syncs with `atcoderhelper.onlineJudge` in VS Code Settings. Turning it off restores your normal preset and custom flags. Remove any manual `-DONLINE_JUDGE` flag if you want the switch to control the macro.
- Switch between linked C++ files to restore saved cases. Use the **Testcases** gear to configure a starter template, compiler flags and local limits.
- Choose **AtCoder Companion: Contest Timer** to start a practice countdown. Click the browser icon on a contest overview to follow the official schedule.
- Expand **Stress test** to compare your solution with a brute-force reference using generated inputs.

## Submissions

**Submit sends your solution to AtCoder.** Companion fills the task, language and code and submits them for you. If AtCoder shows a verification check, complete it in the browser within 5 minutes and Companion submits right after; it never completes the check itself. Keep the tab open until VS Code shows the submission number. You can then close the tab while keeping your browser and VS Code running.

Expand **Submissions** for workspace history and statistics. If a verdict stalls, click its number to refresh the result from the official page. If no number appears, check **My Submissions** before retrying.

Only one Companion workspace can listen on `localhost:10043` at a time. See the [project README](https://github.com/NoobTheLoop/atcoder-companion#readme) for configuration, examples and troubleshooting.
