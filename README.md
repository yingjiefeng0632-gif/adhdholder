# 🧘 ADHDHolder

> **Your desktop focus copilot — judgment-free, rhythm-aware, always-on-top.**
>
> **你的桌面专注副驾驶 — 零评判、感知节奏、常驻桌面。**

[![Rust](https://img.shields.io/badge/Rust-1.75%2B-orange)](https://www.rust-lang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-2-blueviolet)](https://v2.tauri.app/)
[![React](https://img.shields.io/badge/React-19-blue)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-strict)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-MIT-green)](LICENSE)

---

## 📖 Overview / 概述

**English** — ADHDHolder is a desktop application that helps people with ADHD maintain focus. It runs silently in the background, monitors keyboard/mouse activity rhythm (not content), and gently pulls you back when you drift away — without judgment, without noise.

**中文** — ADHDHolder 是一款面向 ADHD 人群的桌面专注力辅助应用。它安静地在后台运行，只感知键盘/鼠标的**活动节奏**（不记录内容），在你走神时用最轻的方式把你拉回来 — 不评判、不吵闹。

### Core Philosophy / 核心理念

| Principle | 原则 |
|---|---|
| **Course set by you, not guessed by machine** — focus is declared by clicking a sub-module anchor | **航线由人定，不由机器猜** — 通过点击子模块锚定当前任务 |
| **Perception is rhythm, not content** — only "is there input", never "what input" | **感知是节奏，不是内容** — 只检测"有没有动作"，不读"在做什么" |
| **Lightest intervention first** — always start from L0/L1, escalate only if ignored | **从最轻一档起步** — 永远从最低打扰级别开始，无回应才升级 |

---

## ✨ Features / 功能特性

### 🎯 Focus Management / 专注管理

| Feature | Description |
|---|---|
| **Task Tree** | Up to 3 tasks, each with multiple sub-modules |
| **Anchor Focus** | Click any sub-module to declare "I'm working on this" |
| **Session Timer** | Automatic per-task focus timer, pause/resume |
| **Review Summary** | Brief review when completing a sub-module |

### 🧠 Activity Detection / 活动感知

| Feature | Description |
|---|---|
| **Global Hooks** | Windows low-level keyboard/mouse hooks (WH_KEYBOARD_LL + WH_MOUSE_LL) |
| **Polling Fallback** | Secondary `GetAsyncKeyState` polling thread — independent of hooks |
| **Dual-Thread Architecture** | Hook thread + poll thread for maximum reliability |
| **Content-Blind** | Only tracks timestamps — never reads keys, windows, or screens |

### 🔔 Graduated Intervention / 分级干预

| Level | When | What happens |
|---|---|---|
| **L0 — Active** | `idleSeconds < thresholdActive` | Persona "working" pose, no alert |
| **L1 — Stall Suspected** | `idleSeconds ≥ thresholdQuiet` | 🟡 Gentle reminder + optional sound |
| **L2 — Dialog** | User taps "reply" on L1 | Popup with intent buttons |
| **L3 — Deep Stall** | `idleSeconds ≥ thresholdStallLong` | 🔴 Full-screen popup + looping alarm |
| **Backoff** | After user replies | 15-minute quiet period — no interruptions |

### 🔊 Custom Audio / 自定义提示音

- **L1 Sound**: Light alert, plays once (default or user-selected)
- **L3 Alarm**: Looping alarm until acknowledged (default or user-selected)
- **Volume Control**: Per-level volume slider
- **Formats**: MP3, WAV, OGG, FLAC, AAC

### 🎨 UI / 界面

- **Floating Widget**: Always-on-top, transparent background, minimal footprint (380×64)
- **Expanded Panel**: Collapsed/expanded states, hover-activated
- **Persona Avatar**: Visual state indicator (idle/focused/stall)
- **Settings Panel**: Thresholds, audio, volume configuration

---

## 🖥️ Screenshots / 截图

*(Coming soon — PR welcome!)*

---

## 🏗 Architecture / 架构

```
┌────────────────────────────────────────────┐
│  Floating UI Layer     Persona + Tasks     │ ← User declares focus here
├────────────────────────────────────────────┤
│  Perception Layer     Input rhythm (only)  │
├────────────────────────────────────────────┤
│  State Layer          Focus + Activity     │
├────────────────────────────────────────────┤
│  Decision Layer       FSM State Machine    │
├────────────────────────────────────────────┤
│  Execution Layer      Audio + Popup + UI   │ → Back to UI
└────────────────────────────────────────────┘
         Local Storage (SQLite)
```

### State Machine (FSM)

```
idleNoTask ──ANCHOR──▶ focusedActive ──idle▼──▶ focusedQuiet
    ▲                     │  ▲                     │
    │UNANCHOR             │  │                     │ idle▲
    │                     │  │INPUT_UPDATE          │
    │                     │  │(idle < threshold)    ▼
    │                     │  │              stallSuspected
    │                     │  │                     │
    │                     │  │                     │ idle▲
    │                     │  │                     ▼
    │                     │  │              stallLong
    │                     │  │                     │
    │                     │  │                     │ REPLY
    │                     │  │                     ▼
    │                     │  │              intervening
    │                     │  │                     │
    │                     │  │                     │ REPLY
    │                     │  ▼                     ▼
    │                     │  backoff ◀──(15min)────┘
    └─────────────────────┘
```

### Input Monitoring (Dual-Thread)

```
Thread A (Hook)
  ├── WH_KEYBOARD_LL → keyboard_hook_proc()
  ├── WH_MOUSE_LL    → mouse_hook_proc()
  └── GetMessageW loop (blocking)

Thread B (Poll + Emit) ← CORE HEARTBEAT
  ├── GetAsyncKeyState() every 1s
  ├── compute_signal() → ActivitySignal
  ├── emit("activity-update") → frontend
  └── burst window reset every 10s
```

---

## 🛠 Tech Stack / 技术栈

| Layer       | Technology |
|-------------|-----------|
| Desktop Shell | **Tauri 2** (Rust + WebView2) |
| Frontend      | **React 19** · **TypeScript 5.7** · **Vite 6** |
| Backend       | **Rust 1.96** · **windows-sys 0.59** |
| State Machine | Pure function FSM (useReducer) |
| Database      | **SQLite** (rusqlite, bundled) |
| Audio         | HTML5 Audio + base64 data URL |
| UI            | CSS · Floating transparent window |

---

## 🚀 Quick Start / 快速开始

### Prerequisites / 前置条件

- [Node.js](https://nodejs.org/) ≥ 20
- [Rust](https://www.rust-lang.org/) ≥ 1.75
- [WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (Windows — usually pre-installed)
- System: **Windows 10/11** (macOS/Linux support planned)

### Install & Build / 安装与构建

```bash
# Clone
git clone https://github.com/your-org/adhdholder
cd adhdholder

# Install frontend dependencies
npm install

# Build frontend
npm run build

# Build desktop app (release)
cd src-tauri
cargo build --release
cd ..

# Or use Tauri CLI (recommended — embeds frontend correctly)
npx tauri build --no-bundle
```

The compiled executable will be at `src-tauri/target/release/adhdholder.exe`.

### Development / 开发模式

```bash
# Run with hot-reload in browser (no desktop window)
npm run dev

# Run full Tauri dev (desktop + hot reload)
npx tauri dev
```

### Run / 运行

```bash
# After build, run directly
./src-tauri/target/release/adhdholder.exe
```

---

## ⚙️ Configuration / 配置

### Thresholds (adjustable in Settings)

| Parameter | Default | Description |
|-----------|---------|-------------|
| `thresholdActive` | 45s | Idle time before entering "quiet" mode |
| `thresholdQuiet` | 180s (3min) | Idle time before "stall suspected" (L1) |
| `thresholdStallLong` | 600s (10min) | Idle time before "deep stall" (L3) |

### Audio

| Setting | Description |
|---------|-------------|
| L1 Sound | Mild alert (plays once on stall suspected) |
| L3 Sound | Alarm (loops until acknowledged) |
| Volume | 0–100% slider |

---

## 📁 Project Structure / 项目结构

```
ADHDHolder/
├── index.html                 ← Entry HTML
├── package.json               ← Node dependencies
├── tsconfig.json              ← TypeScript config
├── vite.config.ts             ← Vite config
├── app-icon.svg               ← App icon
│
├── src/                       ← Frontend (React + TypeScript)
│   ├── main.tsx               ← React entry
│   ├── App.tsx                ← Main app component
│   ├── types.ts               ← TypeScript types
│   ├── components/            ← React components
│   │   ├── FloatingWidget.tsx ← Always-on-top widget
│   │   ├── ExpandedPanel.tsx  ← Full task panel
│   │   ├── SettingsPanel.tsx  ← Settings UI
│   │   ├── InterventionBubble.tsx ← Bubble popup
│   │   ├── InterventionPopup.tsx  ← Full popup
│   │   ├── DragHandle.tsx     ← Drag handle
│   │   ├── ResizeHandle.tsx   ← Resize handle
│   │   └── Persona.tsx        ← Persona avatar
│   ├── hooks/                 ← Custom React hooks
│   │   ├── useActivity.ts     ← Activity signal listener
│   │   ├── useFocusMachine.ts ← FSM integration
│   │   ├── useInterventionPopup.ts ← Popup management
│   │   ├── useFloatingWindow.ts    ← Window state
│   │   └── useSessionTimer.ts ← Session timer
│   ├── machines/              ← State machine
│   │   └── focusMachine.ts    ← 8-state FSM
│   └── styles/
│       └── index.css          ← All styles
│
├── src-tauri/                 ← Backend (Rust)
│   ├── Cargo.toml             ← Rust dependencies
│   ├── build.rs               ← Build script
│   ├── tauri.conf.json        ← Tauri configuration
│   ├── capabilities/          ← Permission capabilities
│   ├── icons/                 ← App icons
│   └── src/
│       ├── main.rs            ← App entry + Tauri setup
│       ├── commands.rs        ← Tauri IPC commands
│       ├── state.rs           ← App state (ActivitySignal)
│       ├── input_monitor.rs   ← Keyboard/mouse monitoring
│       └── db.rs              ← SQLite database
│
├── docs/                      ← Documentation
│   ├── DESIGN.md              ← Design philosophy & spec
│   ├── TECHNICAL_MANUAL.md    ← Technical reference
│   └── CHANGELOG.md           ← Version history
│
├── public/                    ← Static assets
│   └── testaudio.wav          ← Default alert sound
│
├── .gitignore
├── LICENSE                    ← MIT License
├── CONTRIBUTING.md
└── README.md                  ← This file
```

---

## 🔒 Privacy / 隐私

ADHDHolder is designed with **privacy as a feature, not an afterthought**.

- **Content-blind**: The input monitor only tracks timestamps — it never records what keys you press, what windows you have open, or what's on your screen
- **Local-first**: All data (episodes, preferences) is stored in a local SQLite database on your machine
- **No telemetry**: The app does not phone home, collect analytics, or send data anywhere
- **LLM optional**: LLM integration (for generating contextual prompts) is entirely optional and opt-in

> "We only detect whether you're active — not what you're doing."
> "我们只检测你有没有在操作，不记录你在操作什么。"

---

## 🤝 Contributing / 贡献

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

Key points:
- Read [docs/DESIGN.md](docs/DESIGN.md) first — understand the philosophy
- One feature/fix per PR
- Build & test before submitting
- Be kind — zero judgment applies to contributors too

---

## 📄 License / 许可证

[MIT](LICENSE) © 2026 ADHDHolder Contributors

---

## 🙏 Acknowledgements / 致谢

- Built with [Tauri](https://v2.tauri.app/) — the lightweight desktop framework
- State machine design inspired by [XState](https://xstate.js.org/) concepts
- Sound effects from [爱给网](https://www.aigei.com/)
- Thanks to all ADHD research and communities that informed the design principles

---

<p align="center">
  <sub>Made with 💛 for the ADHD community · 为ADHD群体而建</sub>
</p>
