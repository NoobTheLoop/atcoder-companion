# AtCoder Companion — Interview guide

**The main idea to remember** is that three things need to stay together throughout the workflow — the AtCoder task, the C++ source file, and the test cases. The most interesting engineering questions arise when the user switches tasks, edits code, or has several browser tabs open while work is still running.

This guide describes the checked-in VS Code extension **0.0.21** and browser extension **1.2.6**. The code shows what was built. The reasons below are defensible engineering explanations inferred from that code. Use first-person answers only where they match your actual decisions and contribution. Describe proposed changes in the future tense.

**If you have 10 minutes**, rehearse sections 1, 2, 5, 7 and 13. For a technical round, draw the architecture from memory and trace one example through sections 3–8. For a project demo, use section 12.

## 1. How to introduce the project

### A 30-second answer

> AtCoder Companion connects an AtCoder problem page to VS Code. I can click the browser extension to open a C++ file and import the sample tests, edit or add cases in a sidebar, and run them locally. When I choose Submit, the browser extension fills the AtCoder form and attempts submission. The part I’d highlight is how the browser, VS Code and local compiler coordinate while keeping the problem and its tests together.

### A 90-second answer

> When solving a contest problem, I repeatedly move between the problem page, editor and terminal. There are several chances to make a mistake, like pasting the wrong sample or submitting a different file. I wanted to keep the edit–run loop inside VS Code.
>
> I split the work according to what each environment can do. The browser can read the rendered AtCoder statement and interact with the submission editor. The VS Code extension can work with open documents, create files and launch g++. They exchange JSON through a small HTTP server running inside the extension. The sidebar communicates with the extension through VS Code messages.
>
> One optimization is that Run All normally compiles once, then starts a fresh process for each input. That avoids repeated compilation while giving each case its own program state. The sidebar reports timing and distinguishes a wrong answer from compilation, runtime and timeout errors.
>
> There are limits. The local checker compares normalized text. A local pass only covers those examples. The browser tracks the official result separately. If it cannot identify the submission, the user gets a link to verify it on AtCoder.

### What makes this a useful engineering project?

A basic runner can compile a file. Here the file can already be open with unsaved changes, the UI lives in a separate webview, and a browser page may load after the user clicks Submit. Each boundary needs a way to transfer data and identify which operation the reply belongs to. Explain one boundary in detail instead of listing every technology.

## 2. Architecture to draw on a whiteboard

```text
  Browser toolbar click
          |
          v
  background.js --> content.js on the task page
                           |
                           | POST /  {title, url, samples}
                           v
  +----------- VS Code extension host ---------------------+
  | extension.ts  Express on port 10043                    |
  |    |          sessions Map + per-task attempts         |
  |    |                                                   |
  |    +--> workspace .cpp file                            |
  |    +--> panel.ts <------ messages ------> webview      |
  |           |                            HTML / JS / CSS |
  |           +--> runner.ts --> g++ --> executable        |
  |           +--> judge.ts  --> local verdict             |
  |           +--> verdicts.ts --> per-task status        |
  +--------------------------------------------------------+
         | opens submit page             ^ POST /claim and /verdict
         v                               |
  AtCoder submit page <---------- submit_listener.js
         |
         +--> inject.js --> task, language, editor, submit button
```

**Three communication mechanisms** serve different purposes.

| Boundary | Mechanism | Why it fits |
|---|---|---|
| Browser ↔ extension host | HTTP and JSON | Independently started programs can exchange structured data without sharing memory. |
| Sidebar ↔ extension host | VS Code webview messages | UI events go to the host that owns editor and filesystem operations. |
| Host ↔ compiler and solution | Child processes, arguments, standard streams and exit events | g++ and the compiled solution are command-line programs with different inputs and failure modes. |

The Express app runs in the extension host. There is no separate cloud service or database in this repository. AtCoder still handles the official submission and judging. Local clients use `localhost:10043`. The HTTP listener binds to localhost.

### Where to point in the repository

| Source | What to show an interviewer |
|---|---|
| [Browser manifest](web/manifest.json) and [background script](web/background.js) | Manifest V3, action click, task script injection and submit-page registration |
| [Problem reader](web/content.js) | Language selection, sample pairing, schedule extraction and outgoing JSON |
| [Clock calculations](atcoderhelper/src/contestClock.ts) and [timer controller](atcoderhelper/src/contestTimer.ts) | Deadline arithmetic, workspace persistence and updates to both displays |
| [Extension entry point](atcoderhelper/src/extension.ts) | Activation, URL helpers, routes, session map and file creation |
| [Sidebar provider](atcoderhelper/src/panel.ts) | Document selection, message handling, execution and submission |
| [Runner](atcoderhelper/src/runner.ts) and [judge](atcoderhelper/src/judge.ts) | Child processes, timeout, output normalization |
| [HTML](atcoderhelper/src/ui/html.ts), [client script](atcoderhelper/src/ui/script.ts), [styles](atcoderhelper/src/ui/styles.ts) | Card rendering, asynchronous runs, theme and layout |
| [Browser listener](web/submit_listener.js) and [page script](web/inject.js) | Polling, editor selection, form filling and delayed click |
| [Extension manifest](atcoderhelper/package.json) and [TypeScript configuration](atcoderhelper/tsconfig.json) | Activation, scripts, dependencies, target and build output |

## 3. Why these technologies?

A good answer gives the constraint, explains the choice, acknowledges its cost, and says when you would change it.

| Question | Reason you can defend | Cost or alternative |
|---|---|---|
| Why two extensions? | The browser already displays the problem and submission form. VS Code owns the editable document and local build workflow. | Two installations and two lifecycles. A standalone CLI could simplify local testing but would need another way to interact with the rendered page. |
| Why TypeScript in VS Code? | Types such as `ProblemMeta`, `RunOptions` and `WebviewViewProvider` document boundaries and help catch refactoring mistakes. | Several payloads still use `any`. TypeScript alone cannot verify incoming JSON at runtime. |
| Why plain JavaScript in the browser? | Four small scripts can run directly with the manifest. No separate browser build step is required. | The scripts and host can disagree on message shapes. Shared types and contract tests would help. |
| Why Node.js and Express? | The extension already uses Node facilities. Express provides routing and JSON parsing for a small set of endpoints. | It adds dependencies and a server lifecycle. Node’s HTTP module could also handle this small API. |
| Why HTTP instead of WebSockets? | Imports are occasional requests, and a submit page can ask for pending work after it loads. Requests are easy to trace independently. | Polling creates idle traffic. A persistent connection would become more attractive for continuous status updates, but needs reconnect and delivery logic. |
| Why a webview instead of a tree view? | A case needs editable multiline fields, buttons, diagnostics and progress. HTML and CSS support this directly. | The extension must coordinate UI state, accessibility and message ordering itself. |
| Why vanilla DOM instead of React? | The UI is one sidebar with a small number of actions. Direct DOM updates avoid another build pipeline. | Imported and new cases share a template. The script still coordinates state, keyboard controls and rendering manually. |
| Why default to g++ and C++17? | The built-in starter uses GNU’s `bits/stdc++.h`, and an explicit standard gives a predictable local language mode. | The compiler must be installed. The header is GNU-specific. AtCoder’s selected compiler and flags can differ. |
| Why `spawn`? | It accepts an executable and separate arguments, allows streaming input and output, and gives process events for timeout and failure handling. | You own stream collection, cancellation and cleanup. Local stdout and debug output have separate byte limits. |
| Why a Map? | A normalized task URL is a natural key when reopening a problem. A lookup avoids scanning all sessions. | A workspaceState snapshot restores the map after restart. Each write serializes all saved tasks. |
| Why a background service worker? | The browser scripts use extension messaging to relay claims and updates to the local host. | Both halves must agree on the protocol version. |

**Why not just use an existing competitive programming tool?** Explain your specific goal and what you learned from building it. A credible answer is that you wanted to explore an AtCoder-specific import, run and submit workflow and learn how editor APIs and process execution fit together. Avoid claiming competitors lack features unless you have checked them.

## 4. Follow a problem from the browser to disk

Consider this illustrative payload. The title and numbers are examples.

```json
{
  "title": "A - Add Two Numbers",
  "url": "https://atcoder.jp/contests/demo/tasks/demo_a?lang=en",
  "samples": [
    { "input": "2 3\n", "output": "5\n" },
    { "input": "8 4\n", "output": "12\n" }
  ]
}
```

1. The toolbar click reaches `chrome.action.onClicked`. The background service worker checks the tab ID and AtCoder URL, then injects `content.js`. The task reader runs on demand. The submission listener is registered separately in the manifest.
2. `sendProblemToVSCode()` checks for a task statement or task-shaped path. `getProblemTitle()` clones the title element and removes buttons and links so page controls do not become filename text. Cloning leaves the original page intact.
3. `getStatementRoot()` prefers a visible English or Japanese statement, then falls back to an available language or the statement root. This avoids collecting both translations in the ordinary case.
4. `getSamples()` scans sections, falling back to `.part` containers if there are no sections. It reads headings and preformatted text, removes copy controls and converts full-width digits such as `２` to `2`.
5. It pairs input and output by heading number. If Output 2 appears before Output 1, numbered matching still works. Unnumbered headings get sequence numbers. A missing output becomes an empty string, which the checker treats as a real expectation.
6. The browser posts JSON to `/`. The host requires an open workspace for import, uses its first folder, formats the contest ID and problem index, and opens or creates `DEMO A.cpp`. Existing code is preserved. A new file contains the include and namespace lines, without a `main` function.
7. `normalizeTaskUrl()` retains origin and pathname and removes trailing slashes, query and fragment. The session key becomes `https://atcoder.jp/contests/demo/tasks/demo_a`. Reopening in Japanese can reuse the same edited tests.
8. The host derives `https://atcoder.jp/contests/demo/submit?taskScreenName=demo_a`, associates metadata with the sidebar and focuses the testcase view.

**Why pair by number?** With inputs 1, 2, 3 and outputs 1, 3, pairing by array position would give input 2 the answer for input 3. The map leaves case 2 empty and preserves case 3. A better UI would explicitly mark case 2 as having no expected output.

**A subtle parser detail.** The final fallback attempts sequential pairing only when the input map is empty. Every recognized input also populates that map, so this branch cannot recover an unrecognized input heading. A useful regression test would supply a saved page fixture with an unfamiliar heading.

### Identity and persistence

| State | Owner | Lifetime |
|---|---|---|
| C++ source | Workspace filesystem and VS Code document | Saved file survives restart. Unsaved text belongs to the editor. |
| Per-problem samples | [SessionStore](atcoderhelper/src/sessions.ts) and VS Code workspaceState | Survive restarts in the same workspace |
| Current problem | Sidebar metadata and saved active task key | Replaced on another import |
| Verdicts, expanded cards, pending UI promises | Webview DOM and script | Lost when the webview HTML is rebuilt |
| Submission history | SubmissionHistory and VS Code workspaceState | Latest 200 confirmed IDs per workspace, without source code or handoff tokens |
| Pending submission | VerdictTracker, tab metadata and an in-memory background job | Bounded by timers and the current host lifetime |
| Contest and practice clocks | ContestTimer and VS Code workspaceState | Selected contest, schedules, visibility and practice pause state survive a workspace reload |
| Compiled executable | Beside the source file | Can survive a run or restart |

The normalized task URL identifies a session. Filenames combine the formatted contest ID with the displayed problem index, falling back to the task slug. Explicit reimport migrates an older filename if the destination is free and the link is unique.

**How does a custom template work?** The extension reads the machine-specific user setting at import time. Each new file receives a copy of the saved template, so later edits only affect future imports. An exclusive write prevents concurrent imports from overwriting a solution. If a configured template is unavailable, the extension warns the user and falls back to the built-in starter.

## 5. Local execution in depth

### Which file actually runs?

`resolveCppDocument()` first tries the imported problem’s preferred path, searching open documents and then disk. Only for an unlinked sidebar does it consider the active C++ editor and then a visible C++ editor. A dirty document is saved before running. The code awaits the save but does not check its boolean result.

The active editor event selects the session by full file path. Switching from A.cpp to B.cpp loads B without focusing the sidebar. An unknown or ambiguous path opens standalone cases with submission disabled. Non-C++ editors leave the current task unchanged.

### What happens when you press Run All?

1. The webview snapshots the current cards and disables Run All. Each card has a numeric index that remains stable when visible labels are renumbered.
2. `runSingle()` stores a Promise resolver in `pendingRuns` keyed by index and sends the input, expected output, index and time limit.
3. The host resolves the source and calls `runCpp()`. On a cache miss it starts the compiler with arguments equivalent to the following.

   ```text
   g++ "DEMO A.cpp" -o ".atcoder-<unique-id>.exe" -std=c++17 -O0 -MMD -MF - -MT solution
   ```

4. The host takes one compiler settings snapshot per batch. Custom uses the chosen optimization, Debug adds symbols and LOCAL, and Release uses O2 and NDEBUG. All presets use the selected standard and extra flags. The runner passes an argument array directly to spawn. After a successful build, it checks that the source is unchanged and the temporary executable exists before renaming it to the regular executable path. This prevents accidentally running an old binary when a compiler reports success without linking. A separate process starts in the source directory. The runner writes the input to stdin and closes the stream. Closing matters for C++ programs that read until end-of-file.
5. The runner collects stdout and stderr separately. When the process closes, it checks exit code and signal. Only successful runs reach the answer checker.
6. The host posts a result with the card index. The webview updates the verdict, resolves the waiting Promise and advances to the next case. A compilation error stops the batch. Wrong answers, runtime errors and timeouts normally allow it to continue.
7. The runner checks the cache on every request, including later batches. GCC emits a Make dependency list on stdout. The extension remembers a SHA-256 fingerprint of the source, non-system dependencies and executable, plus compiler path, size, modification time, flags and selected environment settings. Reuse requires a match. Failed builds are never cached. Cache metadata is local to the extension host and can be cleared manually. Every input still gets a fresh process, so a global variable changed by case 1 starts from its initial value in case 2.

**Why sequential execution?** It makes progress and error handling easy to follow and limits simultaneous CPU demand within a batch. Launching all cases at once could distort wall-clock timings. Bounded parallelism could help for many independent cases after the build artifact and result identities are made reliable.

### Timing and failure handling

| Event | User-visible result | Detail worth knowing |
|---|---|---|
| No source, compiler launch failure or nonzero compiler exit | CE | Compiler stderr supplies diagnostics. A missing compiler is an environment problem grouped under CE. |
| Program fails to launch, exits nonzero or receives a signal | RE | A program can print the right answer and still fail due to its exit status. |
| Execution timer fires | TLE | The runner requests termination and resolves the result. It does not wait for confirmed process shutdown before reporting TLE. |
| Standard output exceeds the configured byte limit | OLE | The runner stops the process, skips the checker and shows a 64 KiB preview. |
| Successful exit, normalized output differs | WA | Actual stdout is shown for comparison. |
| Successful exit, normalized output matches | AC | This verdict applies to one local case. |

**Why both an error handler and a close handler?** Launch can fail before the program runs. A successfully launched program can also exit unsuccessfully. The execution guard prevents later callbacks from handling a completed run twice. Compilation and execution use spawn. An AbortController links the active case to the Stop button and command. On Windows the runner uses taskkill with the child PID and tree flag. On Unix it signals the child process group. It waits for close before releasing the executable queue. A cancellation ends the batch, preserves previous results and is counted separately from failures. Clearing the timer prevents a successful run from later triggering a timeout callback. The Promise itself settles once, but surrounding side effects still need guards.

**What does 2,000 ms mean?** The timer starts around executable launch. It measures elapsed wall time including process startup and scheduling, excluding compilation. JavaScript timers can fire later than requested. A saved task override takes priority over the VS Code setting atcoderhelper.timeLimitMs, which defaults to 2000 ms. Run All freezes this value for the batch. There is no separate compilation timeout or memory limit. A solution runs as a normal local child process. Only use this workflow with code you trust.

**Where does debugging output go?** Only stdout reaches the answer checker. The runner decodes stderr incrementally so a multibyte character can span reads. It batches updates every 50 ms to reduce webview traffic and flushes remaining text when execution ends. Each case displays up to 64 KiB and the runner keeps draining the pipe so a full buffer cannot stall the child. Only the final result advances Run All. Compiler errors use a separate diagnostics path.

### Cost model you can derive on a whiteboard

Let `n ≥ 1` be the number of cases, `C` one compilation cost, and `Rᵢ` the process startup and execution cost for case i. Assume a stable source, a successful build and no missing executable.

```text
Compile for every case     n × C + ΣRᵢ
Cold batch                 C + ΣRᵢ plus validation costs
Warm batch                 ΣRᵢ plus validation costs
Compilation time avoided   (n − 1) × C
```

For five cases with a hypothetical 800 ms build and 20 ms per execution, those totals are 4,100 ms and 900 ms. These are illustrative calculations. **Do not present them as measured project performance.** To measure the actual improvement, time the entire batch, include compilation, repeat with the same source and inputs, and report median times and environment details. Adding the UI’s per-case timings omits compilation.

Each summary update scans all cards. A batch can still take O(n^2) card visits across n cases. Only edits, additions and deletions send sample snapshots to the host.

## 6. How the local judge decides AC or WA

[The checker](atcoderhelper/src/judge.ts) normalizes both strings and uses strict equality. It removes carriage returns, trims outer whitespace, splits on newlines, trims each line, collapses internal whitespace to one space, drops empty lines and rejoins the remaining lines with newline separators.

The following six comparisons were checked directly against the compiled judge. The table uses escaped whitespace.

| Expected | Actual | Local decision | Reason |
|---|---|---|---|
| `"1  2\r\n\n3"` | `"1 2\n3"` | AC | Extra spaces, CRLF and blank lines normalize away. |
| `"1 2"` | `"1\n2"` | WA | Nonempty line boundaries remain significant. |
| `"1.0"` | `"1.000"` | WA | No numeric conversion or tolerance. |
| `"Yes"` | `"YES"` | WA | Comparison is case-sensitive. |
| `""` | `" \n"` | AC | Both become empty. |
| `"42\n"` | `"42\nDEBUG"` | WA | Extra stdout counts toward the answer. |

**Why normalize at all?** A Windows newline or a trailing space should rarely distract someone testing an ordinary numeric problem. Keeping line breaks still catches many formatting mistakes. This policy is a compromise. Some problems accept several correct constructions, require precise formatting or allow numerical error. A single sample string cannot represent all valid answers.

**How would you add a floating-point checker?** Make it an explicit per-problem option. Compare token counts, keep text tokens exact, and parse numeric tokens only where appropriate. One possible rule for finite values is

```text
abs(actual − expected) ≤ max(absTolerance, relTolerance × abs(expected))
```

Absolute tolerance handles values near zero. Relative tolerance scales with large expected values. Use the problem’s stated rule, handle nonfinite values deliberately, and keep large integers as exact strings when precision matters. Interactive tasks would require an interactor that exchanges messages with a running program. The current runner sends one fixed input and closes stdin.

### Differential testing with a brute-force reference

A deterministic generator maps each seed to one input. The reference and candidate run separately on that same input. The first disagreement gives a reproducible counterexample. Preserve generator whitespace because the input may be line-sensitive. Normalize only the answers. If the generator or reference fails, report that stage instead of treating the candidate as incorrect. A saved case uses the reference answer, never the candidate output.

The demo compares a quadratic enumeration of non-empty subarrays with a linear running-sum algorithm. Seed 9 generates only negative numbers and exposes an accidental empty-subarray choice. Stress testing depends on valid inputs, a trustworthy reference and a suitable checker. It cannot prove correctness or judge arbitrary alternative valid answers.

## 7. Submission flow and its guarantees

### What actually happens after Submit?

1. The webview temporarily disables Submit and posts a `submit` message. Passing tests is **not a prerequisite** in the code. The user initiates this action.
2. The sidebar resolves the preferred C++ document, attempts to save dirty text and reads the document contents. This is a fresh snapshot, so edits after Run All can change what gets submitted.
3. [VerdictTracker](atcoderhelper/src/verdicts.ts) creates a unique attempt, associates it with the normalized task and opens a browser URL containing an attempt identifier in the fragment. Only one attempt per task can be active at a time.
4. The browser worker claims the code once. The host drops the code at pickup. Unclaimed attempts expire after 45 seconds.
5. The browser records the highest ID on My Submissions. It fills the editor and waits up to 60 seconds for verification and an enabled Submit button. Immediately before clicking, it checks that the task, C++ language selection and editor contents still match the intended submission.
6. On form submission, the listener stores the attempt metadata in tab-scoped session storage. The source code is excluded. A form event alone does not prove that the site recorded the submission.
7. [The tracker](web/verdict.js) reads the result rows. It looks for a new C++ entry on the target task, then follows that ID. Multiple matching candidates mean the result is unconfirmed. The open page checks its displayed table every 1.5 seconds. A background reader handles network refreshes once it takes over. The tab keeps its own network fallback on browsers without offscreen support.
8. The host validates the attempt, task and submission ID. A progress row containing a partial WA stays pending. A final result closes the attempt. The history store inserts one row when AtCoder assigns an ID, updates that row during judging and saves the final result. Serialized writes preserve update order. After a restart, any interrupted entry is marked unconfirmed so the sidebar can link to the original submission without resending code or leaving Submit disabled.

### Why split the listener and page script?

The listener coordinates extension-side polling and knows how to locate the packaged script. The injected page script can use page-managed editor objects such as `window.monaco` and `window.ace`. A rich editor may store its own document model. Changing an underlying textarea alone can leave the visible editor and submitted value out of sync. The code updates the model where available and synchronizes textareas.

**Trade-off.** Page-specific selectors and editor APIs can change. The code takes the first Monaco model and uses fallback selectors. A page with several editors needs stronger checks.

### Debugging a race condition in automatic submission

**A 30-second answer for “Tell me about a bug you fixed.”**

> In a live test, the extension filled the right solution and clicked Submit, but AtCoder showed an error and no new submission appeared. The button could become enabled while Cloudflare was still checking the browser. I changed the extension to wait for both signals, recheck the solution, then click once. I verified the fix by matching a new submission ID in VS Code with the accepted result on AtCoder.

**Why did the earlier approach fail?** The first implementation waited five seconds. Version 1.2.3 removed that delay and watched the button. Both approaches assumed the page and its verification widget would finish in a predictable order. The failed test exposed a missing case in the original fixtures — the button could already be enabled before the widget appeared. AtCoder displayed a generic error, so the exact server-side rejection reason remains unknown.

**How does version 1.2.4 decide when to click?**

1. [The listener](web/submit_listener.js) sets a deadline before loading the page script. [The page script](web/inject.js) registers a `MutationObserver` on the form and schedules an initial check. That first check handles a form that was already ready when the observer attached.
2. The observer watches for elements being added or removed and for relevant attribute changes. Each check looks for an enabled, populated Turnstile response field and an enabled Submit button on the same form. Either can become ready first. The extension checks presence without copying the response into VS Code, logs or history.
3. Immediately before clicking, it compares the task ID, selected language ID, C++ label and editor text against the prepared submission. It normalizes line endings so Windows and browser newlines compare consistently. An edit that still differs at this point cancels the click.
4. The script marks the attempt finished, disconnects the observer and clears the timer **before** clicking. A manual form submission or leaving the page also stops the pending click. This ordering prevents a second event from triggering another automatic click.

**What if verification never finishes?** The attempt expires after 60 seconds. A missing or renamed field also causes a timeout. If Cloudflare asks for human interaction, the user must complete it on AtCoder. The site validates the response. The extension cannot guarantee acceptance, so it waits for a new official submission ID before reporting judge progress.

### Know exactly what each acknowledgment means

| Observed event | What you can conclude |
|---|---|
| Opening browser | A local attempt exists. |
| Preparing submission | The browser claimed the code. |
| Waiting for AtCoder to enable Submit | The verification signal, the enabled button or both are still missing. This label covers both conditions. |
| Confirming submission | The form event fired. The judge may not have a record yet. |
| Waiting or judging with an ID | A matching row was found. The link opens the official record. |
| Accepted or another final result | The browser observed a terminal status for that ID. |
| Result unconfirmed | Inspect My Submissions before sending anything again. |

### Can this guarantee exactly-once delivery?

No. Attempt identifiers prevent duplicate pickup and stale status updates. AtCoder assigns its own submission ID later. A second manual submission of the same task and language during that interval could make matching ambiguous. The tracker declines multiple candidates and never retries a submission automatically. A future improvement would use a direct submission receipt if one is available.

### What if the original browser tab closes during judging?

**Interview answer.** The original tab was doing two jobs. It submitted the form and watched the judge. Closing the tab destroyed its polling loop. I moved the network checks into a separate browser extension document. Once AtCoder accepts the submission, I can close the tab and see the result in VS Code. The background reader only checks results and cannot resend code.

**Why use an offscreen document?** The [service worker](web/background.js) receives the form event through the browser listener. It can go idle and lacks a DOM parser. It starts an [offscreen document](web/tracking.html) that can reuse the same HTML table parser as the visible page. The [background reader](web/tracking.js) receives the task, attempt identifier, time and pre-submit ID boundary. It never needs the solution text. Jobs live in memory. Closing the browser or reloading the extension interrupts them.

**How do the two readers cooperate?** The visible tab reports changes quickly. Each progress report postpones the next background read. After four seconds without new progress, the document checks My Submissions. It shares recent reads across tasks in the same contest, retries transient failures after eight seconds and stops on a final verdict or an expired attempt. It allows 30 seconds to identify a new entry and up to 210 seconds from submission to follow judging. The last job schedules the document to close after 15 idle seconds.

**How do you prevent a wrong match?** The reader requires a newer C++ submission for the same task. Two candidates are ambiguous. Once it identifies one row, it follows that exact ID even if a newer solution appears. VS Code rejects updates for a different ID or a completed attempt.

**Recovery after interruption.** Once the extension knows the official ID, it can recover the final result by matching the task and ID against workspace history. The detail reader checks the overall judge status in the submission summary, avoiding individual test outcomes. The browser sends the result to `POST /verdict/detail`. The host checks the latest unfinished record for that task, rejects stale or conflicting results and updates the existing row. If the attempt is still running, it also clears the timer and releases Submit.

In the original failure, [submission 81508634](https://atcoder.jp/contests/abc488/submissions/81508634) showed AC on AtCoder while VS Code still displayed Waiting for judge. After a workspace reload, opening the detail page restored Accepted, 1 ms and 3524 KiB. History stayed at three entries. This recovery requires a known ID and an open detail page. If no ID was confirmed, check My Submissions before retrying.

### HTTP contract quick reference

| Endpoint | Caller and input | Behavior |
|---|---|---|
| `GET /` | Health check | Returns plain text `AtCoder Helper Running`. |
| `POST /` | Task reader sends title, URL, samples and optional schedule | Opens the source and requests the sidebar. A missing schedule does not block task import. |
| `POST /contest` | Contest overview or task list sends URL and schedule | Validates the contest URL and timestamps, saves the selection and focuses the sidebar without creating a source file. Invalid input returns 400. |
| `GET /sessions` | Optional client | Returns title, URL and sample count per session. The current UI does not use this endpoint for switching. |
| `POST /claim` | Browser sends attempt identifier and submit page | Hands over the source once for the matching attempt. |
| `POST /verdict` | Browser reports progress or completion | Accepts the current task and ID. Rejects expired or mismatched updates. |

### Submission analytics

The history store keeps at most 200 confirmed IDs per workspace. [Analytics](atcoderhelper/src/analytics.ts) derives the metrics from those rows when history changes or the view opens. An update replaces the verdict for an existing ID, so progress events do not inflate the denominator. Acceptance rate counts completed AC submissions divided by all completed verdicts. With no final verdicts it displays a dash. A set of normalized task URLs counts distinct solves. Repeated ACs raise the submission count while the solved count stays fixed.

Calendar-day buckets use the recorded local date to keep adjacent dates one day apart even across daylight saving transitions. The host computes both scopes and the three windows with a fixed number of passes. Aggregation time is linear in retained history, and the bounded list avoids a separate statistics database. This measures activity tracked in one workspace and cannot represent a full AtCoder account.

## 8. Sidebar state and asynchronous JavaScript

### How the UI stays responsive

The extension registers a `WebviewViewProvider` and a focus command during activation. The provider renders HTML from the current sample data when VS Code resolves the view. `retainContextWhenHidden` helps preserve the view while hidden. Replacing its HTML for another problem creates a new UI state.

The host escapes title, URL and sample strings before inserting them in the HTML. The client builds additional cards dynamically. Click handling is delegated to the case list, using `closest()` so that a click on an SVG inside a button still finds the right action. A new card therefore works without a new set of event listeners.

The webview uses `acquireVsCodeApi().postMessage()` to ask the host for work. The host uses `webview.postMessage()` to send results back. The webview’s Promise represents the time between sending a request and receiving its matching reply. Awaiting that Promise pauses the batch loop while the UI can continue to process events.

| Webview request | Host response or effect |
|---|---|
| `run` | `result`, `compile_error`, `runtime_error` or `tle` |
| `samples_updated` | Replaces the provider’s sample array and updates the session through a callback |
| `open_url` | Opens the problem in an external browser |
| `submit` or `verdict_ready` | Status updates through `verdict` or a submission error |

### Why the case number and index are different

Start with internal indices 0, 1 and 2. Delete the middle card. The displayed labels become TC 1 and TC 2, but their internal indices remain 0 and 2. A delayed reply for index 2 can still reach the correct remaining card. The next new card gets index 3. This works within a single rendered view.

### Four follow-up questions about races

| Scenario | What can happen now | Improvement |
|---|---|---|
| A test for problem A finishes after B replaces the view | Both views can have index 0. A render revision filters stale requests and responses across views. | Extend the run ID check used for cancellation to every result if concurrent runs are added. |
| A user edits an expected output after AC | The edit is saved after a 250 ms debounce, but the old AC can remain visible. | Mark the card untested on edit and associate results with a case revision. |
| A user runs a single case during Run All | The sidebar disables concurrent runs and the runner serializes requests targeting one executable. Resolving a UI Promise as cancelled does not terminate the old child process. | Consider separate artifacts across VS Code windows. Track running processes separately. |
| Source changes halfway through a batch | Later cases can rebuild from a newer saved revision. A batch can therefore mix revisions. | Freeze a batch revision, show when the source has changed, and offer a rerun before submission. |

The webview sends each edit immediately with the problem URL. The host updates its map immediately and debounces workspace writes by 250 ms. Opening a problem and deactivation flush pending edits. A crash during the delay can lose recent changes. The active local C++ editor takes priority on startup. Without one, the sidebar restores the last selected task if its file exists, without forcing the sidebar open.

### Contest timer and countdown

**How would you explain this feature in 30 seconds?**

> I wanted to see how much contest time I had left without switching tabs. The browser reads the schedule once. VS Code saves the deadlines and computes the remaining time for both the sidebar and status bar. If my laptop sleeps for ten minutes, the next update accounts for those ten minutes automatically. For practice, I can pause the clock because I control the deadline.

**How does the data travel?**

1. Clicking the browser extension runs [content.js](web/content.js). It looks for AtCoder’s start and end values in the page scripts, then falls back to the two visible contest timestamps. Both must include a time zone. An ambiguous time could silently give a different answer on another PC.
2. The browser sends epoch milliseconds. A contest overview uses `POST /contest`, so a countdown can start before tasks open. A task import carries the schedule alongside the samples.
3. [The extension host](atcoderhelper/src/extension.ts) checks the contest URL and schedule. Both timestamps must be safe integers, with a positive start, a later end and a valid date range. These checks catch malformed data. The schedule still comes from the browser and can become outdated.
4. The controller stores schedules by contest ID. Switching from ABC 488 A to ABC 488 B keeps the same deadline. Opening an archived task leaves a running contest alone. An explicit overview import can select a different contest. If practice is running, the user is asked before switching away.
5. The host computes one reading for both displays. When the sidebar is rebuilt, it sends `timer_ready` to request the latest reading. This also restores paused and ended displays, which have no ticking callback.

**Why store deadlines instead of counting ticks?**

Suppose a contest runs from 12:00 to 13:40 UTC. At 12:20 the display shows 80 minutes. The PC sleeps until 12:30. Subtracting one second on the next callback would show 79:59. Subtracting the current time from the deadline gives the correct 70:00. The timeout only schedules a repaint. The PC clock determines the value, so clock errors affect the display. A changed AtCoder schedule requires another import.

| State | Calculation | What the user sees |
|---|---|---|
| Before start | `start - now` | Starts in |
| From start until just before end | `end - now` | Time left, with a warning at five minutes or less |
| Practice paused | `end - pausedAt` | Frozen remaining time |
| At or after end | Zero | Ended, with no further ticks |

The display rounds remaining milliseconds up to whole seconds so the final millisecond reads `00:00:01`. Elapsed progress is `(now - start) / (end - start)`, clamped to the range 0–1. The host writes workspace state when the selection or controls change. It avoids a disk write and a network request on every tick.

**Why shift both timestamps on resume?** Imagine pausing a 20-minute practice session after five minutes and returning ten minutes later. Moving both endpoints forward ten minutes preserves 15 minutes remaining and 25% progress. Moving only the end would make the duration 30 minutes and incorrectly show 50% progress. Official schedules stay fixed.

**What happens when time runs out?** The timer displays the end state and can notify the user. It never submits code, terminates a running solution or changes the two-second default per-test limit. AtCoder determines whether a submission is on time.

## 9. Design improvements to discuss in order

When asked what you would build next, start with the failure that matters most to a user. A contest participant can recover from an inconvenient layout more easily than from submitting the wrong source.

### First — keep the task, file and revision consistent

- Give every task a stable key and map it to a saved document URI. Keep a reverse lookup for editor changes. Show the active mapping in the sidebar.
- For larger sessions, consider versioned files for larger or shareable cases. Keep original imported samples separate from user edits so refresh can be explicit.
- Attach a batch ID, case ID and source revision to results. After a source edit, show previous results as stale. Require a deliberate choice if submission targets an unverified file.
- **Acceptance test:** Import two same-title tasks, edit both, restart VS Code, switch files and finish an old run. Each task should recover its own tests, and an old reply should never overwrite another task’s result.

### Second — make execution predictable

- Split compilation from execution. A build function returns a verified artifact or a compile failure. A run function accepts that artifact and one input. This removes the need for the UI to decide whether a binary is reusable.
- GCC -MMD excludes system headers. Clear the build cache after changing system headers or other untracked build inputs. Consider toolchain fingerprinting if extending cache lifetime beyond a session.
- Consider an automatic compilation deadline in addition to manual cancellation.
- Keep strict typing at the result boundary. A discriminated union lets TypeScript narrow fields based on a shared tag. The following sketch is a proposal.

```ts
type CaseResult =
  | { kind: 'completed'; stdout: string; stderr: string; durationMs: number }
  | { kind: 'compile_error'; diagnostics: string }
  | { kind: 'runtime_error'; diagnostics: string; durationMs: number }
  | { kind: 'timeout'; durationMs: number }
  | { kind: 'cancelled' };
```

The judge only receives a completed result. A switch over `kind` can make it obvious when a new result type lacks UI handling. Incoming JSON still needs runtime validation.

### Third — improve lifecycle and deployment

- The extension activates on `*`, making the import listener available before a command is used. The cost is startup work in every applicable window. Two windows may compete for port 10043. The host reports bind errors and disposes the listener on shutdown.
- The design assumes the extension host, local compiler, workspace and browser can reach one another. A remote workspace can break the meaning of localhost. Define supported environments before promising remote compatibility.
- The project uses `.exe` naming, case-insensitive path comparisons and a GNU-specific starter header. Test on each intended operating system before claiming portability.
- Keep dependencies reproducible with the lockfile. Exclude installed dependency folders from source control, decide how to distribute compiled output, and release a versioned VSIX after automated checks.

## 10. Testing strategy and evidence

### What was checked while preparing this guide

The [background tests](atcoderhelper/src/test/background.cjs) simulate losing the tab before an ID is known and after WJ, a network failure, competing rows, foreground completion and a missing result. A separate read-only check in Brave used the offscreen reader to retrieve the existing ABC 488 A result #81508634 (AC, 1 ms, 3524 KiB). No new solution was submitted for that check.

**Live submission test on 15 December 2026.** The saved ABC 488 A solution passed all four official samples locally. The first browser attempt showed an error. My Submissions still listed `81503880` as the latest ID. After reloading browser extension 1.2.4 with VS Code extension 0.0.20, one new attempt produced [submission 81508630](https://atcoder.jp/contests/abc488/submissions/81508630). VS Code showed **Waiting for judge → Judging (1/15) → Accepted**. AtCoder and the sidebar agreed on **1 ms** and **3584 KiB**. AtCoder awarded **100 points**. No manual verification was needed on this run.

**How to reproduce the timing checks offline.** Open [submit-form.html](atcoderhelper/src/test/submit-form.html) in Brave. The fixture runs the actual page script against local forms and intercepts submission. All 12 cases passed. These cover an immediately ready form, delayed button, manual submit, expired deadline, changed source, changed task, changed language, page exit, pending verification, late widget insertion, missing field and cleared response. The last four cases exercise the gap in the original tests. The fixture simulates form changes and makes no submission to AtCoder.

The 0.0.19 local suite passed **58 tests**. Five [clock tests](atcoderhelper/src/test/contestClock.test.ts) cover phase boundaries, the warning threshold, pause and resume, input validation and browser extraction from sample page data. Passing fixtures cannot guarantee that a future AtCoder layout will parse correctly.

A separate isolated VS Code window received a simulated schedule through `POST /contest`. The rendered sidebar showed **Starts in**, switched to **Time left** with the warning active, restored the live countdown after a window reload and reached **Ended** at zero. This checked the installed extension and actual sidebar. It used a simulated contest without submitting anything to AtCoder.

The TypeScript project passed a no-emit type check. Six direct judge examples are listed in section 6. A separate local smoke check exercised the compiled runner with a temporary C++ file, real g++, an explicit source path and a stub for the VS Code module. The temporary files were removed. These checks are not part of the repository’s automated test suite.

The program read two integers. For a negative first value it exited with code 7, for zero it looped indefinitely, and otherwise it printed the sum. A syntax error was then introduced separately.

| Input or change | Expected output | Observed outcome |
|---|---|---|
| `2 3` | `5` | Successful run and judge match |
| `2 3` with executable reuse | `4` | Successful run and judge mismatch |
| `-1 2` | Irrelevant | Runtime failure with exit code 7 |
| `0 1` | Irrelevant | Timeout after approximately two seconds |
| Invalid C++ syntax | Irrelevant | Compile failure |

The [session tests](atcoderhelper/src/test/sessions.test.ts) simulate workspace persistence and restarts. The [original test](atcoderhelper/src/test/extension.test.ts) checks JavaScript array behavior. It does not test the companion’s features. The smoke check above did not exercise the actual sidebar, live browser, extension activation or AtCoder submission.

### What you should automate next

| Layer | Test case | Expected assertion |
|---|---|---|
| Pure unit tests | URL with query, fragment and trailing slash | Same session key as the base task URL |
| Parser fixtures | English and Japanese statements, full-width digits, missing Output 2 | One language extracted and no shifted sample pairing |
| Judge | CRLF, whitespace, decimal formats, empty output | Exact decisions documented in section 6 |
| Runner integration | Source path with spaces, failure to compile, nonzero exit, infinite loop | Correct result category and bounded completion |
| Batch integration | Three cases, then a compile failure in a new batch | One successful build for the first batch. The second stops at CE. |
| Sidebar | Delete case 2 while case 3 finishes | Reply belongs to the original case 3 even after renumbering |
| Session switching | Delay A’s response until B is loaded | No stale verdict on B thanks to render revisions |
| Submission | Two tabs in one contest, failed selection and delayed editor | Only a verified task can proceed after improvements |

Use local HTML fixtures and a fake submission action to test the form without making a real contest submission. Test current behavior separately from tests that define future fixes.

## 11. Technical interview questions with short answers

**Why does the browser extension need a service worker?**  
It provides an event handler for the toolbar click. The handler checks the active tab and asks Chrome to execute the task reader there. The DOM work happens in the tab.

**Why does the server live inside VS Code?**  
The extension already has the workspace and document APIs. Hosting the bridge there avoids a separate daemon installation. It couples availability to the extension host and requires handling port ownership.

**Is the project asynchronous or parallel?**  
The host reacts to messages and process events asynchronously. The compiler and solution run in separate operating-system processes. One Run All loop awaits each case in sequence. Other UI actions can still overlap it.

**Why not run the C++ program inside the webview?**  
The code is native C++ built by a local toolchain. The webview is responsible for presentation and event handling. The extension host coordinates the compiler and executable.

**Why use a fresh process for each case instead of writing all inputs to one process?**  
A solution may read until EOF or assume a single instance of the problem. Combining inputs would change its contract and could carry state between tests.

**Does a successful compile imply a correct solution?**  
Compilation establishes that the toolchain produced a binary. Execution can still fail or time out. Correct output on a finite set of examples gives limited evidence of correctness.

**What is the complexity of sample extraction?**  
For ordinary non-overlapping sample sections, work is roughly proportional to the DOM content examined and text copied, with expected constant-time map operations per sample. The maps and arrays retain sample text and references. Nested repeated DOM scans can change that estimate.

**How does memory usage grow?**  
The host keeps all active sessions’ sample text. A running process also contributes captured stdout and stderr. Debug output is capped at 64 KiB per case. The runner counts raw stdout bytes before decoding or trimming. Fixed-size pages bound captured output to 10 MiB per case by default. A chunk that crosses the limit triggers OLE. The finished flag prevents later process events from reporting a second verdict. This is an output limit, not a process memory cap. Decoding, normalization and retaining outputs in multiple cards can still require additional memory.

**Can the extension work offline?**  
With the toolchain installed and a local C++ file available, a user can add and run custom cases locally. Loading new online problems and submitting to AtCoder require connectivity.

**Why can a local AC still get WA or TLE on AtCoder?**  
Official tests include inputs the user never ran. The checker, compiler, hardware, flags and timing rules can differ. Local sample success is feedback during development.

**What if an interviewer asks why you chose 1.5 seconds for polling?**  
Reading the local DOM every 1.5 seconds is cheap. Refresh requests are spaced farther apart. The interval is a design choice that could be tuned with measurements.

**How would you scale this for thousands of users?**  
Each installation currently runs its own local service and compiler. There is no shared execution cluster to scale. The main concerns are installation reliability, local resource usage and compatibility with changing AtCoder pages. A hosted multi-user judge would be a different system with its own resource isolation and scheduling requirements.

**What was the hardest problem you solved?**  
Pick a problem you actually worked on. For example, explain why an editor’s visible text and its submitted value can differ, then show the editor adapters in `inject.js`. If your real challenge was process lifecycle management, trace the timeout and close handlers instead. Be ready to describe how you reproduced the issue and verified your fix.

## 12. A three-minute demo plan

**Prepare beforehand.** Use a local test workspace, an installed g++ and one running copy of the extension. The VS Code manifest declares `^1.120.0`. Load the browser extension from `web/`. For development, open `atcoderhelper/` as the VS Code project and use its launch configuration. Starting another copy while an installed version owns the port can interfere with the demo.

| Time | Action | Talking point |
|---|---|---|
| 0:00–0:30 | Open a practice task and click the browser extension. | Show how the task becomes a file and sample cards. |
| 0:30–1:10 | Use a prepared solution for that exact task and Run All. | Explain compile-once behavior, fresh processes and timing. |
| 1:10–1:45 | Add a custom case with an intentionally wrong expected answer, then correct and rerun it. | Distinguish an execution failure from an answer mismatch. |
| 1:45–2:15 | Reimport the same task during the same session. | Explain the normalized URL key and the lifetime of edits. |
| 2:15–3:00 | Trace the submit flow using the diagram. | Explain why queued, clicked and judged are different states. |

**Optional timer demo.** Replace the reimport step with **AtCoder Companion: Contest Timer → Start practice countdown**. Enter one minute, pause for five seconds and resume. Point out the unchanged remaining time and explain why a real contest cannot pause. Stop practice when done.

**Avoid clicking Submit casually during a demo.** The current script attempts a real submission as soon as the form is ready. Use a recording you own or explain the code if you do not intend to submit.

If the browser is unavailable, open a separate C++ file in a fresh sidebar without an imported problem, add custom tests and demonstrate this small program.

```cpp
#include <iostream>
int main() {
    long long a, b;
    if (!(std::cin >> a >> b)) return 1;
    std::cout << a + b << '\n';
}
```

Use `2 3 → 5`, `-4 4 → 0` and `1000000000 2000000000 → 3000000000`. The last example gives you a reason to explain the choice of a wider integer type.

### Development commands worth knowing

Run these from `atcoderhelper/` with dependencies installed.

| Command | What it does |
|---|---|
| `npm run compile` | Compiles TypeScript under `src/` into JavaScript under `out/`. |
| `node node_modules/mocha/bin/mocha.js --ui tdd out/test/contestClock.test.js` | Runs the five timer tests after compilation from the repository checkout. |
| `npm run watch` | Rebuilds when source changes. |
| `npm run lint` | Runs ESLint on the TypeScript sources. |
| `npm test` | Runs the pretest compile and lint steps, then launches the configured VS Code test runner. |
| `node node_modules/typescript/bin/tsc -p . --noEmit` | Type-checks without replacing compiled files. |

The extension loads `out/extension.js`. Editing a TypeScript file alone will not update an already packaged VSIX. Rebuild and run the intended development or packaged version when verifying a change.

## 13. Personalize your answer before the interview

Write down real answers to these prompts. Code alone cannot establish your original motivation, ownership, user count or productivity gains.

1. **Situation.** Which contest or practice workflow made you want this? What did you have to do by hand?
2. **Task.** What did you personally decide to build first? Which pieces did you implement, adapt or receive help with?
3. **Action.** Pick one design decision. What alternative did you consider, and what constraint made your choice appropriate?
4. **Result.** Demonstrate a working behavior. If you have measurements, explain how you collected them. Otherwise, use concrete evidence such as a batch compiling once and running multiple cases.
5. **Reflection.** Name a limitation, explain a specific failure it can cause, and give a test that would prove your improvement works.

### Resume wording you can adapt

- Built a VS Code extension and a Chromium browser extension that import AtCoder samples into an editable C++ testing sidebar through a local HTTP API.
- Implemented a C++17 runner with compilation reuse across test cases, per-case process execution, timeout handling and normalized output comparison.
- Integrated browser-assisted submission with task selection and support for plain text, Ace and Monaco editors.

### Final revision card

| Remember | Explain it in one sentence |
|---|---|
| Problem identity | Normalized URL keys sessions. Contest IDs and problem indices determine filenames. |
| Process identity | A batch usually shares a binary, while each case gets a fresh process. |
| Result identity | Card indices identify cases within a view. Render revisions separate views. Run IDs target cancellation at the active run. |
| Persistence | Source files survive restart. Imported tasks and edited cases survive in workspace storage. Local test verdicts are temporary. Confirmed submission history persists. |
| Timing | The contest clock measures time to an absolute deadline. Each local test has its own configurable wall-clock limit, default two seconds, excluding compilation. |
| Submission | One active attempt per task, then a single official ID once matched. |
| Evidence | Local AC covers examples. Opening the browser only confirms a local attempt. Official results come from AtCoder. |

**Best closing point:** “The next change I’d prioritize is keeping a verified link between task, file and source revision from import through submission. That would let the user see exactly which code passed the tests and which code is about to be sent.”
