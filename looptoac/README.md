# Universal CPH

Bring an **AtCoder**, **Codeforces**, **CodeChef** or **CSES** problem into VS Code, run its samples in **C++ or Python 3**, and follow the official verdict from the same sidebar.

*Previously LoopToAC. The extension ID stays `noobtheloop.looptoac`, so your settings, saved cases and submission history carry over.*

**[Download the browser companion from GitHub](https://github.com/NoobTheLoop/LoopToAC/releases/download/v0.5.2/looptoac-web-1.7.2.zip)** · [Setup guide](#get-started) · [Report an issue](https://github.com/NoobTheLoop/LoopToAC/issues)

The browser companion handles imports and submissions. For local testing alone, open a `.cpp` or `.py` file and choose **New case** in Universal CPH.

![Two Universal CPH sidebar views. Four C++ cases pass on the left. On the right, a Python solution prints YES instead of NO for input 2, with the debug trace shown separately.](media/screenshots/sidebar.png)

*Passing cases collapse. A failed case stays open with the input, expected answer, actual output and debug log.*

## Get started

1. **Open a solutions folder** in desktop VS Code 1.120 or later. Install a GCC-compatible C++ compiler such as `g++`, Python 3, or both.
2. **Load the browser companion.** Extract the [browser ZIP](https://github.com/NoobTheLoop/LoopToAC/releases/download/v0.5.2/looptoac-web-1.7.2.zip) into a permanent folder. In Brave or Chrome, open `brave://extensions` or `chrome://extensions`, enable **Developer mode**, then choose **Load unpacked**. Select the extracted folder containing `manifest.json`. Pin Universal CPH to the toolbar.
3. **Try [Codeforces 4A · Watermelon](https://codeforces.com/problemset/problem/4/A).** Click the Universal CPH toolbar icon on the problem page. VS Code opens `CF 4 A.cpp` with the sample and time limit in the sidebar. Prefer Python? Select **Python 3** below **Run All** to open `CF 4 A.py`.
4. **Write your solution and select Run All.** Add a case with input `2` and expected output `NO`. It catches solutions that check only whether the weight is even.

If you update the same folder, click **Reload** on the browser extension card, grant site access for the judges you use and refresh open problem tabs.

### Check for browser updates

After you import a problem or contest, or hand off a solution for submission, VS Code checks the latest public GitHub release for a browser ZIP. Automatic checks run at most once every 24 hours. The check sends no source code, problem URLs or account details to GitHub. Turn off **Universal CPH → Auto Check Browser Updates** in VS Code Settings to use manual checks only.

When a newer companion is available, Universal CPH shows a download icon in the status bar and offers **Download ZIP** or **View Release** once per version. Click the Universal CPH status bar item or run **Universal CPH: Check for Browser Extension Updates** to check again. Extract the ZIP into the browser extension folder, reload the extension in Brave or Chrome, and import another problem to confirm the update.

The check uses the last browser to connect to this VS Code window. Browser companions before **1.7.1** cannot report their version. In that case, compare the version shown in the browser's Extensions page with the latest release.

### CSES Problem Set

CSES requires browser companion **1.7.0** or later. After updating, reload the extension and refresh any open CSES tabs. Allow site access to `cses.fi` and [sign in](https://cses.fi/login) in your default browser.

Open [Weird Algorithm](https://cses.fi/problemset/task/1068/) and click Universal CPH to import the samples and time limit. Write your solution in `CSES 1068.cpp` or `CSES 1068.py`. **Submit** uploads the current solution as a file using C++20 or CPython 3. Keep the tab open until the submission number appears. Universal CPH follows that result in the background and saves the verdict in **Submissions**.

If the upload is interrupted and no number appears, check **Your submissions** on the CSES task before trying again. Universal CPH never retries an upload automatically. Only standard Problem Set tasks are supported.

### CodeChef

Open [Add Two Numbers](https://www.codechef.com/problems/FLOW001) and click the toolbar icon to import the samples and time limit. Practice files use names like `CC FLOW001.cpp`. Contest filenames include the contest code, such as `CC START100A AIRINDEX.py`. Click the icon on a contest overview to import its schedule.

Sign in and complete any account verification before submitting. **Submit** fills CodeChef’s desktop editor and clicks its Submit button once. Save any separate browser draft first. Universal CPH checks your submissions in the background, so you can follow the result in VS Code without refreshing CodeChef. Course exercises, read-only editors and contests that disable pasting are unsupported.

## Test and debug

| What you want to do | How to do it |
| --- | --- |
| Run a single case | Click the play button on its card. Stop a local run with `Ctrl+Alt+.`. |
| Check a mismatch | Open the case to compare output. Print diagnostics with `std::cerr` in C++ or `print(value, file=sys.stderr)` after `import sys` in Python. |
| Reuse a C++ build | **Cached** means Universal CPH reused a compiled program. Executables stay in a temporary folder outside your solutions folder until you run **Universal CPH: Clear Build Cache** or close the VS Code window. |
| Test judge-only code | Turn on **Online Judge** for local C++ builds. It defines `ONLINE_JUDGE` and undefines `LOCAL` for the solution. The switch leaves submissions and stress-test helpers unchanged. |
| Adjust the timeout | Click the time limit beside the problem title. Clear the override to use the imported or default limit. |
| Find a counterexample | Expand **Stress test**, choose a generator and a brute-force reference, then start the test. Replay a failing seed or choose **Add as test case**. [Try the example programs](https://github.com/NoobTheLoop/LoopToAC/tree/main/examples/stress). |
| Practice under time pressure | Run **Universal CPH: Contest Timer** for a practice countdown, or click the browser icon on a contest overview to import its schedule. |

Local checks normalize whitespace and compare output with the expected answer. Interactive problems, floating-point tolerances and tasks with multiple valid answers may need the official judge. Run only code, generators and reference programs you trust. They run directly on your computer.

### Switch problems and languages

Open another linked solution file to restore its saved cases. The first language switch copies the current cases and time limit. After that, C++ and Python keep separate edits. Reimporting preserves existing solution files. Set **Universal CPH → Default Language** to choose the language for future imports.

### Customize your setup

Open the gear in **Universal CPH → Testcases** or run **Universal CPH: Open Extension Settings**.

- **C++** — Run **Universal CPH: Choose C++ Compiler** if `g++` is missing from your PATH. Choose the language standard, compiler flags and build preset in Settings.
- **Python** — The default is `python` on Windows and `python3` elsewhere. Set **Python Path** to your interpreter or virtual environment executable. Local timing includes interpreter startup.
- **Test cases** — Set `looptoac.outputLimitMiB` to adjust the default 10 MiB stdout limit per case. Turn off `looptoac.autoCollapsePassedTestCases` to keep passing cases open.

### Start with a template

Choose **Testcases → … → Edit C++ Template** or **Edit Python Template**. Use a UTF-8 file and place problem metadata in comments. For example, a Python template can start with these lines.

```python
# $id$ · $name$
# $group$ · $url$

def solve():
    $CURSOR_PLACEHOLDER
    pass

solve()
```

| Placeholder | Example |
| --- | --- |
| `$name$`, `$id$` | A. Watermelon, CF 4 A |
| `$group$`, `$platform$` | Codeforces Beta Round 4 (Div. 2 Only), Codeforces |
| `$url$` | https://codeforces.com/contest/4/problem/A |
| `$timeLimit$`, `$language$` | 1000 ms, Python 3 |
| `$time$`, `$date$` | 17:35:42, 27-12-2026 in local time |

Universal CPH fills placeholders only when creating a solution. It removes `$CURSOR_PLACEHOLDER` and places the cursor at the first marker. If the full contest name is unavailable, `$group$` uses the short ID, such as `ABC 488` or `CF 4`.

## Submit and track a verdict

**Submit sends your solution to the judge.** Sign in to the correct account in your default browser first. Universal CPH uses that browser session to select the problem and language, fill the source code and submit it. For Python, it keeps a compatible selection or looks for CPython 3 or PyPy 3. If the site asks you to complete a verification check, finish it in the browser.

Keep the tab open until the sidebar shows a submission number. After that, you can close the tab and leave VS Code and the browser running. Expand **Submissions** for history and statistics. On Codeforces, **Pretests passed** is provisional. Open the submission number for the official result after system testing.

## Troubleshooting

- **Nothing imports.** Check that Universal CPH is listening on `localhost:10043` in the desired workspace. Only one VS Code window can receive imports at a time. Check browser site access and reload the problem tab.
- **Upgrading from a local build.** Disable older `undefined_publisher.atcoderhelper` or `undefined_publisher.looptoac` installs, then reload VS Code. The Marketplace ID is `noobtheloop.looptoac`. Your solution files stay in place. VS Code stores saved cases and submission history separately for each extension ID.
- **A verdict stalls.** Open its number to check the judge. If no number appears, check **My Submissions** before retrying to avoid sending the same solution twice. On Codeforces, make sure you can access the contest's **Submit Code** and **My Submissions** pages.

[Source code](https://github.com/NoobTheLoop/LoopToAC) · [Issues](https://github.com/NoobTheLoop/LoopToAC/issues) · [MIT license](LICENSE)
