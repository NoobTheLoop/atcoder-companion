# Universal CPH

Universal CPH was previously called LoopToAC. Update the [existing VS Code extension](https://marketplace.visualstudio.com/items?itemName=noobtheloop.looptoac) to keep your settings, test cases and submission history.

## Requirements

- VS Code 1.120.0 or newer
- Brave or Chrome
- Python 3 for Python solutions, or a GCC-compatible compiler such as `g++` for C++ solutions
- Node.js 22 and npm to build the VS Code extension from source

## Installation

### 1. Download the project

Download and extract the [latest Universal CPH source ZIP](https://github.com/NoobTheLoop/LoopToAC/archive/refs/heads/main.zip). It contains the VS Code extension in `looptoac` and the browser extension in `web`. Keep the `web` folder on your computer.

Check [GitHub Releases](https://github.com/NoobTheLoop/LoopToAC/releases) for prebuilt packages. To build from the latest source, follow the steps below.

### 2. Install the VS Code extension

If you already have a VSIX, skip the build. Otherwise, open a terminal in the extracted project folder and run these commands.

```sh
cd looptoac
npm ci
npx @vscode/vsce package
```

In **VS Code → Extensions → … → Install from VSIX…**, select the downloaded file or the generated `.vsix` file in `looptoac`.

**Upgrading from a local VSIX?** Disable earlier copies of AtCoder Companion or LoopToAC from `undefined_publisher` before enabling `noobtheloop.looptoac`. They share port 10043. Your files and settings stay in place. VS Code keeps saved test cases and submission history under the original extension ID.

### 3. Install the browser extension

1. Open `brave://extensions` or `chrome://extensions` in your default browser.
2. Enable **Developer mode** and click **Load unpacked**.
3. Select the extracted `web` folder containing `manifest.json`. If you updated the folder already loaded, click **Reload**. Allow site access for the judges you use.
4. Pin **Universal CPH** to the toolbar and sign in to [AtCoder](https://atcoder.jp/), [Codeforces](https://codeforces.com/), [CodeChef](https://www.codechef.com/) or [CSES](https://cses.fi/login) in your default browser.

### 4. Configure your language

**Python 3** — Check `python --version` on Windows or `python3 --version` on macOS and Linux. Select **Python 3** in **Universal CPH → Default Language** in VS Code Settings. For a virtual environment, set **Python Path** to its interpreter executable. If Windows uses the Python launcher, set **Python Path** to `py`.

**C++ (default)**

Run `g++ --version` in a terminal. If the command is unavailable, install a GCC-compatible compiler such as MinGW-w64 on Windows. In VS Code, press **Ctrl+Shift+P**, run **Universal CPH: Choose C++ Compiler**, and select the compiler executable.
