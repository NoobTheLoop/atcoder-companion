# AtCoder Companion

## Requirements

- VS Code 1.120.0 or newer
- Brave or Chrome
- A GCC-compatible C++ compiler such as `g++`
- Node.js 22 and npm if you need to build the VS Code extension from source

## Installation

### 1. Download the project

[Download the ZIP](https://github.com/NoobTheLoop/atcoder-companion/archive/refs/heads/main.zip) and extract it. Keep the extracted folder on your computer.

### 2. Install the VS Code extension

[Download atcoderhelper-0.1.1.vsix](https://github.com/NoobTheLoop/atcoder-companion/releases/download/v0.1.1/atcoderhelper-0.1.1.vsix), open **VS Code → Extensions → … → Install from VSIX…** and select the file.

If the package is missing or older, open a terminal in the extracted project folder and run these commands to install the dependencies and build it.

```sh
cd atcoderhelper
npm ci
npx @vscode/vsce package --allow-missing-repository --skip-license
```

Install the generated `.vsix` file from the `atcoderhelper` folder using **Install from VSIX…**.

### 3. Install the browser extension

1. Open `brave://extensions` or `chrome://extensions` in your default browser.
2. Enable **Developer mode** and click **Load unpacked**.
3. Select the extracted `web` folder containing `manifest.json`.
4. Pin **AtCoder Companion** to the toolbar and sign in to [AtCoder](https://atcoder.jp/).

### 4. Configure the C++ compiler

Run `g++ --version` in a terminal. If the command is unavailable, install a GCC-compatible compiler such as MinGW-w64 on Windows. In VS Code, press **Ctrl+Shift+P**, run **AtCoder Companion: Choose C++ Compiler**, and select the compiler executable.
