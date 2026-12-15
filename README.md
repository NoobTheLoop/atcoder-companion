# AtCoder Companion

Import an AtCoder problem into VS Code, run its samples against your C++ solution, and follow the official verdict in the sidebar. Once you have a submission number, you can close the AtCoder tab and keep coding.

| Component | Version | Role |
| --- | --- | --- |
| [VS Code extension](atcoderhelper/) | 0.1.0 | Manages solutions, test cases, timers, local builds and submission history |
| [Browser extension](web/) | 1.3.0 | Imports tasks, fills the submission form and tracks judging in the background |

[Install](#installation) · [First problem](#solve-your-first-problem) · [Local tests](#local-testing) · [Stress testing](#stress-testing-against-brute-force) · [Submissions](#submit-and-track-a-verdict) · [Troubleshooting](#troubleshooting) · [Development](#development)

## Installation

You need VS Code 1.120.0 or newer, a GCC-compatible C++ compiler such as `g++`, and a current version of Brave or Chrome. On Windows, you can use a MinGW-w64 toolchain. Check your compiler with `g++ --version` or select it in VS Code using **AtCoder Companion: Choose C++ Compiler**.

### 1. Get the project

```sh
git clone https://github.com/NoobTheLoop/atcoder-companion.git
cd atcoder-companion
```

### 2. Install the VS Code extension

If you already have `atcoderhelper-0.1.0.vsix`, use **Extensions → … → Install from VSIX…** in VS Code and select that file.

If the package is missing or older than the version in [package.json](atcoderhelper/package.json), build it from the project root with Node.js 22 and npm.

```sh
cd atcoderhelper
npm ci
npx @vscode/vsce package --allow-missing-repository --skip-license
code --install-extension ./atcoderhelper-0.1.0.vsix
cd ..
```

If the `code` command is unavailable, install the generated file through **Install from VSIX…**. After an update, run **Developer: Reload Window**.

### 3. Load the browser extension

1. Open `brave://extensions` or `chrome://extensions` in your default browser.
2. Enable **Developer mode**, select **Load unpacked**, and choose the [web](web/) folder containing `manifest.json`.
3. Pin **AtCoder Companion** to the toolbar. Sign in to [AtCoder](https://atcoder.jp/) in that browser profile before submitting.

Keep the `web/` folder in place. After updating its files, click **Reload** on the extension card and refresh any open AtCoder pages.

## Solve your first problem

1. Open a folder for your solutions in VS Code. In a multi-root workspace, imports use the first folder.
2. Open a task such as [ABC 350 A](https://atcoder.jp/contests/abc350/tasks/abc350_a?lang=en) and click the browser extension icon.
3. Companion opens `ABC 350 A.cpp` and loads the samples into **AtCoder Companion → Testcases**. Write your solution and select **Run All**.
4. Inspect any differences, add your own cases, and rerun. A local AC means your output matched those cases. AtCoder judges additional inputs.
5. When you're ready to send a real solution, follow [Submit and track a verdict](#submit-and-track-a-verdict).

Clicking the icon on a contest overview or task list starts the [contest timer](#contest-timer) without creating a solution file.

## Problems and workspaces

### Files and saved test cases

New files use the contest ID and displayed task index, such as `ABC 534 A.cpp`, `ARC 001 B.cpp`, `AGC 042 F.cpp` or `AHC 029 A.cpp`. The displayed index takes priority over the URL suffix. Saved cases are linked to the task URL.

- **Switch tasks** by selecting a linked `.cpp` tab. The sidebar loads its saved cases and clears temporary run results. Non-C++ tabs leave the sidebar unchanged.
- **Resume later** by reopening the same workspace. Reimporting a task refreshes its samples from AtCoder unless you edited, added or deleted cases. Your changes are kept, even if you removed every case.
- **Start over** with **… → Reset Samples from AtCoder** in the Testcases sidebar. It replaces your cases with the latest imported samples after you confirm.
- **Migrate an older filename** by reimporting its task. If the target name is occupied or multiple tasks share the source, Companion keeps the existing link.
- **Work on an unlinked file** with temporary cases. Submit stays disabled until the file has a unique task link.

### Custom C++ templates

Select **Testcases → … → Choose C++ Template** or set `atcoderhelper.cppTemplatePath` using the gear icon. Use an absolute path such as `C:/CPP/template.cpp` or a path relative to the first workspace folder.

Use **AtCoder Companion: Edit C++ Template** to change your starter code. Save it before importing a new task. Existing solutions keep their contents. Clear the path to use the editable default. If the configured file is unreadable, Companion warns you and uses its built-in starter.

## Local testing

Run one case or select **Run All**. Each input starts a fresh process. The runner reuses the compiled executable while the build inputs remain unchanged. Run only C++ files you trust because they execute on your computer.

| Result | Meaning | What to check |
| --- | --- | --- |
| AC | Output matched | Try additional edge cases |
| WA | Output differed | Inspect the first differing non-empty line |
| CE | Compilation failed | Review the compiler message |
| RE | Execution failed | Check the exit status and debug output |
| TLE | Time limit exceeded | Check loops and algorithm complexity |
| OLE | Output limit exceeded | Inspect the output preview for repeated printing |

The checker trims lines, collapses whitespace within each line and skips blank lines. It compares the remaining text exactly. Floating-point tolerance, multiple valid answers and interactive judging need separate checks. You can undo a deleted case for six seconds.

### Time and output limits

| Setting | Default | Range |
| --- | --- | --- |
| `atcoderhelper.timeLimitMs` | 2,000 ms per case, excluding compilation. Used when a task has no imported limit | 1–600,000 ms |
| `atcoderhelper.outputLimitMiB` | 10 MiB of standard output per case | 1–64 MiB |

Importing a task reads its time limit from AtCoder, in English or Japanese, in seconds or milliseconds. Use the **clock beside the problem name** to override it. Clear the field to return to AtCoder's limit, or to the default when none was imported. The order is: your override, then the imported limit, then `atcoderhelper.timeLimitMs`. On an unlinked file, this control edits the default. All cases in a batch use the same limit.

The first byte over the output limit stops that case with **OLE**. The sidebar keeps the first 64 KiB for inspection, and **Run All** continues. Debug output is counted separately. Local limits do not change AtCoder's judging rules.

### Debug with std::cerr

Write `std::cerr << "i = " << i << '\n';` in your C++ solution and run a case or **Run All**. Each case shows a collapsible **Debug** panel when it receives stderr. Only stdout is compared with the expected answer. Copy or clear the log from the toolbar. Rerunning the case resets it.

The panel shows the first 64 KiB per case, including output received before a crash or timeout. Logs are temporary and excluded from saved sessions.

### Stop execution

During a single case or **Run All**, click **Stop**, press **Ctrl+Alt+.** (period), or run **AtCoder Companion: Stop Execution**. This cancels the current local build or process and skips the rest of the batch. Completed results stay visible. The cancelled case keeps the debug log and up to the first 64 KiB of stdout already received. Switching to another problem also stops the active run. Official submissions are unaffected.

### Local compiler settings

Click the gear in the Testcases sidebar to change **Cpp Standard**, **Optimization**, **Compiler Path**, **Compiler Flags**, or **Build Preset**. Use **… → Select Build Preset** to switch quickly. Run **AtCoder Companion: Choose C++ Compiler** to browse for the executable.

| Preset | Flags |
|---|---|
| Custom (default) | Selected optimization, initially `-O2` |
| Debug | `-O0 -g -DLOCAL` |
| Release | `-O2 -DNDEBUG` |

Select C++17 (default), C++20 or C++23, or their GNU variants (`gnu++17`, `gnu++20`, `gnu++23`) to enable GCC extensions. The standard and extra flags apply to every preset. Add one argument per list item. For example, add `-Wall` and `-Wextra` separately. For an include directory add `-I` and the unquoted directory path as two items. Use the dedicated controls for optimization and standard. Companion manages the output file and dependency tracking. Build warnings appear under **Output → AtCoder C++**.

**Deep recursion on Windows (MinGW):** programs get a 2 MiB stack by default, so a DFS or recursion about a million levels deep crashes locally even though it passes on AtCoder. Add `-Wl,--stack,268435456` as a single Compiler Flags item to give local builds a 256 MiB stack. Linux and macOS use `ulimit -s` instead, so this flag does not apply there.

Compiler Path and Compiler Flags are machine-specific user settings. A new run picks up changes automatically. Each Run All batch or stress test uses one settings snapshot. Stress helpers and the solution share these settings. Local choices do not change the language or flags used by AtCoder.

### Compilation cache

Run a case or **Run All** again without editing the solution to reuse the build. **Cached** beside the execution time means the runner skipped compilation. Each input still starts a fresh process. Editing test cases does not require a rebuild.

The cache lasts for the current VS Code extension session. It checks the source, non-system headers reported by g++, the executable and compiler configuration. Save header edits before running. After changing system headers or other build inputs outside this list, choose **Testcases → … → Clear Build Cache** to force a rebuild on the next run.

## Stress testing against brute force

Open the solution in VS Code and expand **Stress test** in the sidebar. Select two trusted C++ files. Each solution remembers its helper paths in this workspace.

- **Generator** reads one integer seed from stdin and writes one valid, nonempty test input to stdout. Use a deterministic generator for replay.
- **Brute force** reads the generated input and prints the expected answer. Use small constraints so this reference can finish within the local time limit.

Choose a starting seed and a count (1 to 10,000), then select **Start stress test**. The runner increments the seed by one, feeds the same input to both programs and compares normalized stdout. It stops on the first disagreement or program failure. Each process has its own time and output limits. Click **Stop** to cancel. No submission is made.

Select **Replay seed** to rerun a single seed, or **Add as test case** to keep the full input and reference output. Long previews are shortened. Imported problems keep added cases across restarts. A passing run covers only the generated examples. Use a problem with a unique expected answer.

**Try the demo.** Open [buggy.cpp](examples/stress/buggy.cpp), choose [generator.cpp](examples/stress/generator.cpp) and [brute.cpp](examples/stress/brute.cpp), and run 12 tests from seed 1. Seed 9 exposes the all-negative subarray bug. Change `best = 0` to `best = INT_MIN` and replay.

## Contest timer

Click the browser extension on an AtCoder contest overview or task list to start tracking without creating a file. Importing a task during a contest also starts the timer. Switching between imported tasks follows their active contests. Archived tasks leave a running countdown alone.

The sidebar and status bar show time until the start, then time remaining. The last five minutes are highlighted. Click the clock to hide it or use **AtCoder Companion: Contest Timer** to show it again.

For practice, choose **Start practice countdown** and enter 1 to 1440 minutes (default 100). Pause, resume, restart or stop from the clock menu. Timers persist per workspace and depend on the PC clock. Expiry never submits code or stops local tests.

## Submit and track a verdict

**Submit fills the AtCoder form with your current solution. You send it.** You can submit without running the samples first. Review the active task and source before clicking.

1. Select **Submit** in the sidebar. Companion opens AtCoder in your default browser, selects the task and a C++ language, and fills the editor.
2. Review the form and **click Submit on AtCoder yourself** within 5 minutes. Companion never clicks Submit and never completes verification for you. If AtCoder asks for verification, complete it on the page first. If you change the task, language or code before clicking, that submission is not tracked. Closing the tab without clicking frees **Submit** in VS Code.
3. **Once VS Code shows a submission number, you can close the tab.** Keep VS Code and the signed-in browser running. The sidebar shows judging progress, the final verdict, and execution time and memory when available.

The open page reports verdict changes quickly. After four seconds without progress, the browser extension checks **My Submissions** in the background. It looks for a new C++ submission for the same task, then follows that exact ID. It allows 30 seconds to identify the submission and up to 210 seconds from submission to follow judging.

Avoid sending another solution for the same task during confirmation. If multiple rows match, Companion reports **Result unconfirmed**. It never automatically resubmits your code.

## Submission history and statistics

Expand **Submissions** below Submit. Switch between **This problem** and **Workspace**. Click a row to open the official submission. The timestamp is when Companion first saw the ID, in local time. The latest 200 confirmed IDs are stored in this workspace, including status, execution time and memory when available. History stores neither source code nor handoff tokens.

Choose **Saved history**, **Last 7 days** or **Last 30 days**. Click a verdict count to filter the list, then **All** to reset it. Stats cover the selected scope and period, even when the list is filtered by verdict.

- **AC rate** divides accepted submissions by completed verdicts. Pending and unconfirmed entries count toward activity only.
- **This problem** shows the fastest time and lowest memory among accepted runs. They may come from different submissions.
- **Workspace** shows unique problems solved out of attempted problems and the number of days with a submission.
- The daily chart shows AC and other submissions over the last 7 or 30 local calendar days. Saved history uses a 30-day chart. Hover over a bar for the date and exact counts.

Tracking starts with new submissions made through Companion. Use **My submissions on AtCoder** to see earlier or external attempts for the contest.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Clicking the browser icon does nothing | Open a solutions folder in VS Code. Reload the browser extension, refresh the task page and try again. If the import fails, the page shows the reason. |
| Imports go to another VS Code window | Only one window receives imports. The **AtCoder** status bar item shows a crossed plug while another window holds `localhost:10043`. This window takes over within a few seconds after that one closes. |
| The sidebar is missing | Open the Command Palette and run **AtCoder Companion: Open Testcases Sidebar**. |
| The compiler cannot be found | Run **AtCoder Companion: Choose C++ Compiler** and select a GCC-compatible executable. |
| Submit is disabled | Select a uniquely linked solution and check whether that task already has a pending submission. To give up on a pending one, click **Cancel tracking**. If you may already have clicked Submit on AtCoder, check **My Submissions** first. |
| The sidebar says to click Submit on AtCoder | Companion has filled the form. Review it, complete any requested verification, and click **Submit** on AtCoder yourself within 5 minutes. |
| A submission number is visible but the verdict is stale | Click the number in VS Code to open the official detail page. Reload it if it was already open during an extension update. The page can refresh the latest unfinished record for that task. |
| Result unconfirmed with no submission number | Check **My Submissions** on AtCoder before retrying. A form click alone does not prove that AtCoder received the code. |

Exiting the browser, restarting VS Code or reloading the extension can interrupt a pending job. Saved history and linked test cases stay in the workspace.

## Development

The [VS Code entry point](atcoderhelper/src/extension.ts) runs a [local HTTP server](atcoderhelper/src/server.ts) on `localhost:10043`. It answers only requests from a `chrome-extension://` origin addressed to `localhost:10043`. Web pages never call it. The [browser worker](web/background.js) sends task imports and submission updates to it. The [background reader](web/tracking.js) uses the same [result parser](web/verdict.js) as the visible tab.

Run every check from `atcoderhelper/` after `npm ci`. The local build tests require `g++`, and the browser fixtures need Chrome, Edge or Chromium (set `CHROME_PATH` to choose one). These checks use fixtures and do not submit solutions. [CI](.github/workflows/ci.yml) runs the same command on Ubuntu and Windows.

```sh
npm run check
```

It runs these steps, which you can also run one at a time:

```sh
npm run compile
npm run lint
node test-verdicts.cjs
node --test src/test/background.cjs
npm run test:unit      # mocha: unit, build, extension and panel tests with a stubbed vscode module
npm run test:browser   # headless browser: sample parsing and the submit form
```

The extension and panel tests use [a small stand-in for the `vscode` module](atcoderhelper/src/test/vscodeStub.ts) and start the local server on port 10943, so they do not disturb a running VS Code.

Open [samples.html](atcoderhelper/src/test/samples.html) to check sample parsing for both AtCoder statement layouts in English and Japanese. Open [submit-form.html](atcoderhelper/src/test/submit-form.html) locally in Brave, Chrome or Edge to check that the form is filled, never submitted automatically, and that edits before a manual click are detected. For interactive development, open `atcoderhelper/` in VS Code and press **F5** to launch an Extension Development Host. Close other Companion workspaces first to free the local port.
