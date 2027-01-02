# Universal CPH changelog

## 0.5.3

- Import Codeforces Gym problems directly from the problemset. Both links to a Gym problem now open the same solution file and saved test cases.
- Verdict tracking now recognizes Gym problemset links and keeps Gym submissions separate from regular contests.
- To enable the fix, extract browser companion 1.7.3 into your existing folder, click **Reload** in Brave or Chrome, and refresh open Codeforces tabs.

## 0.5.2

- LoopToAC is now **Universal CPH** in VS Code and in the browser companion. Look for **Universal CPH** in the Command Palette, Settings and browser toolbar.
- The VS Code extension ID, settings keys and saved data stay the same. Extract browser companion 1.7.2 into your existing folder and click **Reload** to see the new name.

## 0.5.1

- C++ runs and stress tests now keep executables in a temporary folder. Clearing the build cache or closing the VS Code window removes those builds. Existing executables beside your solutions stay untouched.
- Browser companion 1.7.1 reports its version to VS Code during imports and submission handoffs. LoopToAC checks GitHub for newer browser ZIPs and offers a download when an update is available.
- Use **LoopToAC: Check for Browser Extension Updates** for a manual check. Automatic checks can be disabled in Settings.

## 0.5.0

- Import CSES Problem Set examples and time limits, submit C++20 or CPython 3 solutions from VS Code, and follow the official verdict in the sidebar and submission history.
- Update the browser companion to 1.7.0 and allow access to cses.fi. An interrupted upload is never resent automatically.

## 0.4.1

- Switch between saved problems faster. Opening an imported solution now renders the sidebar once.
- Editing a test case sends only the field that changed. Run All updates progress in place, and the submission history keeps focus on unchanged rows.
- Large outputs are compared incrementally. LoopToAC reports the first differing non-empty line without comparing the output again in the sidebar.
- C++ cache checks read files in small parallel batches while still verifying the source, headers and executable.
- Browser companion 1.6.1 shares overlapping verdict requests and skips unrelated submission details when tracking a known ID. Reload the companion after updating it.

## 0.4.0

- Added CodeChef practice and contest imports with samples, time limits, contest schedules and separate solution files.
- Browser companion 1.6.0 supports C++ and Python submissions in the CodeChef editor, automatic verdict updates and links to official results. Reload the browser companion and allow access to www.codechef.com.

## 0.3.2

- Renamed the VS Code and browser extensions to **LoopToAC — Your CP Companion**. The VS Code package and settings now use `looptoac`.
- Prepared the Marketplace package under `noobtheloop.looptoac` with installation instructions, a new icon and sidebar screenshots.
- Existing preferences are read from the old settings when a LoopToAC value is unset. Disable previous VSIX installations to free port 10043. VS Code keeps saved cases and submission history under the extension ID that created them.

## [0.3.1] - 2026-12-27

### Added

- New C++ and Python solutions can fill in the problem title, contest, ID, judge, URL, time limit, language, local time and date from a UTF-8 template. Existing files and templates stay unchanged.
- Put `$CURSOR_PLACEHOLDER` where you want to start typing. LoopToAC removes the marker and positions the cursor there.
- Browser extension 1.5.1 imports contest names from AtCoder and Codeforces for `$group$`. When the name is unavailable, LoopToAC uses the short contest ID.

## [0.1.1] - 2026-12-19

### Added

- The Online Judge switch below Run All defines `ONLINE_JUDGE` and undefines `LOCAL` for local C++ solutions, including stress tests. VS Code remembers the setting across restarts.

## [0.1.0] - 2026-12-16

Use with browser extension 1.3.0. Update both together: this version rejects imports from older browser extensions.

### Changed

- **Submit waits for verification instead of getting stuck.** Forms without a check are submitted at once. If AtCoder shows a check, LoopToAC waits up to 5 minutes for you to complete it, then submits; it never completes the check itself. **Cancel tracking** before that point stops the submission. A form whose task, language or code was changed is not submitted, and a hand-sent edited submission is not tracked.
- The Custom build preset now defaults to `-O2`.
- Imported tasks use AtCoder's time limit. Your override still wins, and clearing it returns to the imported limit.
- Reimporting a task refreshes samples you have not edited. Edited cases are kept, including a deliberately empty list.
- The extension activates after startup instead of on every event.

### Added

- **Cancel tracking** in the sidebar while a submission is pending. If it may already have been sent, LoopToAC asks you to check My Submissions first.
- **Reset Samples from AtCoder** in the Testcases menu.
- `gnu++17`, `gnu++20` and `gnu++23` standards.
- A status bar item shows whether this window receives imports. A window waiting for the port takes over when the other one closes.
- Documentation for `-Wl,--stack,268435456` for deep recursion with MinGW.

### Fixed

- A `git:` diff view of the solution could be saved or submitted instead of the file. Paths are case-insensitive only on Windows.
- Closing the AtCoder tab before the submission is sent no longer locks Submit for 5 minutes.
- A run whose program left a child process holding stdout never finished after a time limit or Stop.
- Samples were missed on older task pages that place the heading just before its section.
- Imports larger than 100 KB failed, and import errors were not shown.

### Security

- The local server accepts only the browser extension's worker (`chrome-extension://` origin) on `localhost:10043`, and no longer sends CORS headers. Web pages cannot call it.
- Imported samples are validated.

### Removed

- The unused `GET /sessions` route and the `axios` and `cors` dependencies.
