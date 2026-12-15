# Change Log

All notable changes to the "atcoderhelper" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [0.1.0] - 2026-12-16

Use with browser extension 1.3.0. Update both together: this version rejects imports from older browser extensions.

### Changed

- **Submit no longer clicks Submit for you.** Companion fills the task, language and code, and you click **Submit** on AtCoder within 5 minutes. It never completes a CAPTCHA. A submission made after the task, language or code was changed is not tracked.
- The Custom build preset now defaults to `-O2`.
- Imported tasks use AtCoder's time limit. Your override still wins, and clearing it returns to the imported limit.
- Reimporting a task refreshes samples you have not edited. Edited cases are kept, including a deliberately empty list.
- The extension activates after startup instead of on every event.

### Added

- **Cancel tracking** in the sidebar while a submission is pending. If it may already have been sent, Companion asks you to check My Submissions first.
- **Reset Samples from AtCoder** in the Testcases menu.
- `gnu++17`, `gnu++20` and `gnu++23` standards.
- A status bar item shows whether this window receives imports. A window waiting for the port takes over when the other one closes.
- Documentation for `-Wl,--stack,268435456` for deep recursion with MinGW.

### Fixed

- A `git:` diff view of the solution could be saved or submitted instead of the file. Paths are case-insensitive only on Windows.
- Closing the AtCoder tab before clicking Submit no longer locks Submit for 5 minutes.
- A run whose program left a child process holding stdout never finished after a time limit or Stop.
- Samples were missed on older task pages that place the heading just before its section.
- Imports larger than 100 KB failed, and import errors were not shown.

### Security

- The local server accepts only the browser extension's worker (`chrome-extension://` origin) on `localhost:10043`, and no longer sends CORS headers. Web pages cannot call it.
- Imported samples are validated.

### Removed

- The unused `GET /sessions` route and the `axios` and `cors` dependencies.