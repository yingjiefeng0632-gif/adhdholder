# ADHDHolder 技术手册 (v0.1.0-dev)

> ADHD 专注副驾驶桌面应用 — 技术实现文档
> 最后更新：2026-06-30

---

## 目录

1. [项目概览](#1-项目概览)
2. [技术栈](#2-技术栈)
3. [目录结构](#3-目录结构)
4. [架构总览](#4-架构总览)
5. [前端：状态机 (FSM)](#5-前端状态机-fsm)
6. [前端：组件体系](#6-前端组件体系)
7. [前端：Hooks 层](#7-前端-hooks-层)
8. [前端：路由与双模式渲染](#8-前端路由与双模式渲染)
9. [前端：弹窗系统](#9-前端弹窗系统)
10. [前端：样式系统](#10-前端样式系统)
11. [Rust 后端](#11-rust-后端)
12. [数据流全链路](#12-数据流全链路)
13. [构建与部署](#13-构建与部署)
14. [关键 API 参考](#14-关键-api-参考)
15. [常见问题](#15-常见问题)

---

## 1. 项目概览

ADHDHolder 是一款面向 ADHD 人群的专注力辅助桌面应用。它通过后台监控用户的键盘/鼠标活动，检测"走神/停滞"状态，并通过渐进式干预（气泡提示 → 弹窗提醒 + 音频警报）将用户拉回专注。

### 核心特性

- **后台空闲检测** — 通过 Windows 底层钩子监控全局输入活动
- **渐进式干预** — 3 级干预（L1 提示 / L2 对话 / L3 强提醒 + 音频）
- **任务管理** — 任务 → 子模块树形结构，支持锚定专注
- **会话计时** — 按任务/子模块记录专注时长，支持暂停
- **独立弹窗** — L3 时弹出置顶窗口，居中覆盖屏幕
- **双模式运行** — Tauri 桌面模式 + 浏览器开发模式

---

## 2. 技术栈

| 层级 | 技术 | 版本 |
|---|---|---|
| 桌面框架 | **Tauri** | v2.11.3 |
| 前端框架 | **React** | 19.0.0 |
| 前端语言 | **TypeScript** | 5.7.x (strict) |
| 构建工具 | **Vite** | 6.4.3 |
| 后端语言 | **Rust** | 1.96.0 |
| 数据库 | **SQLite** (via rusqlite) | 0.32.1 |
| 窗口钩子 | **windows-sys** | 0.59 |
| 状态管理 | **useReducer** (手写纯函数 FSM) | — |
| 包管理 | **npm** / **Cargo** | — |

### 核心依赖

```
前端 (package.json)
├── react / react-dom       ^19.0.0       UI 框架
├── @tauri-apps/api         ^2.4.0        Tauri 前端 API
├── xstate                  ^5.18.0       (未使用，残留依赖)
├── @vitejs/plugin-react    ^4.3.0        Vite React 插件
└── @tauri-apps/cli         ^2.5.0        Tauri CLI

后端 (Cargo.toml)
├── tauri                   v2.11.3       Tauri 框架
├── tauri-build             v2.6.3        构建脚本
├── serde / serde_json      —             序列化
├── rusqlite                v0.32.1       SQLite (bundled feature)
├── uuid                    v1             UUID 生成
├── dirs                    v6             系统目录
└── windows-sys             v0.59         Windows API 绑定
```

---

## 3. 目录结构

```
E:\ADHDHolder/
│
├── index.html                     # Vite HTML 入口
├── package.json                   # Node 配置与脚本
├── tsconfig.json                  # TypeScript 配置
├── vite.config.ts                 # Vite 构建配置
├── testaudio.wav                  # L3 提示音文件 (396 KB)
├── app-icon.svg                   # SVG 图标源文件
│
├── src/                           # 前端源代码
│   ├── main.tsx                   # React 入口（双分支路由）
│   ├── App.tsx                    # 主应用组件（~300 行）
│   ├── vite-env.d.ts              # Vite 类型声明
│   │
│   ├── machines/
│   │   └── focusMachine.ts        # 核心 FSM（纯函数，180 行）
│   │
│   ├── hooks/
│   │   ├── useFocusMachine.ts     # useReducer 包装 FSM
│   │   ├── useActivity.ts         # 活动感知 + Tauri IPC 封装
│   │   ├── useInterventionPopup.ts # 弹窗生命周期管理
│   │   └── useSessionTimer.ts     # 专注会话计时器
│   │
│   ├── components/
│   │   ├── FloatingWidget.tsx     # 折叠态小部件
│   │   ├── ExpandedPanel.tsx      # 展开态面板
│   │   ├── SettingsPanel.tsx      # 阈值设置滑块
│   │   ├── InterventionBubble.tsx # 窗口内气泡（非 Tauri 模式）
│   │   ├── InterventionPopup.tsx  # 独立弹窗 UI
│   │   ├── Persona.tsx            # 头像指示器
│   │   ├── DragHandle.tsx         # 窗口拖拽控件
│   │   └── ResizeHandle.tsx       # 窗口大小调整控件
│   │
│   └── styles/
│       └── index.css              # 全局样式（~890 行）
│
└── src-tauri/                     # Rust 后端
    ├── build.rs                   # Tauri 构建钩子
    ├── Cargo.toml                 # Rust 依赖
    ├── tauri.conf.json            # Tauri 配置
    │
    ├── capabilities/
    │   └── default.json           # 运行时权限声明
    │
    ├── icons/                     # 应用图标
    │   ├── icon.ico
    │   ├── icon.png
    │   ├── 32x32.png
    │   ├── 128x128.png
    │   └── 128x128@2x.png
    │
    └── src/
        ├── main.rs                # 入口 + Tauri Builder
        ├── commands.rs            # 7 个 IPC 命令
        ├── state.rs               # 线程安全 AppState
        ├── input_monitor.rs       # Windows 全局钩子
        └── db.rs                  # SQLite 数据层
```

---

## 4. 架构总览

```
┌─────────────────────────────────────────────────────────────────┐
│                       桌面窗口 (Tauri Webview)                   │
│                                                                 │
│  ┌───────────────────────────────────────────────────────┐      │
│  │  App.tsx (主应用)                                       │      │
│  │                                                         │      │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │      │
│  │  │ FloatingWidget│  │ ExpandedPanel│  │SettingsPanel │  │      │
│  │  │  (折叠态)     │  │  (展开态)    │  │  (设置)     │  │      │
│  │  └──────────────┘  └──────────────┘  └──────────────┘  │      │
│  │                                                         │      │
│  │  ┌──────────────────────────────────────────────────┐   │      │
│  │  │ useFocusMachine()  ←  useReducer(focusMachine)   │   │      │
│  │  │ useActivity()      ←  Tauri event 'activity……'   │   │      │
│  │  │ useSessionTimer()  ←  每秒 tick                   │   │      │
│  │  │ useInterventionPopup()  ←  状态驱动弹出窗口       │   │      │
│  │  └──────────────────────────────────────────────────┘   │      │
│  └───────────────────────────────────────────────────────┘      │
│                            │                                     │
│                            ▼ 干预（stallSuspected/stallLong）    │
│  ┌───────────────────────────────────────────────────────┐      │
│  │ InterventionPopup.tsx (独立 Webview 窗口)              │      │
│  │ URL: index.html#popup?state=X&sub=Y                    │      │
│  │  ┌─────────────────────────────────────┐              │      │
│  │  │ L1: 💭 还在写 [任务]？  + 3 按钮    │              │      │
│  │  │ L3: 🔔 还在吗？        + 4 按钮+音频│              │      │
│  │  └─────────────────────────────────────┘              │      │
│  └───────────────────────────────────────────────────────┘      │
└──────────────────────────┬──────────────────────────────────────┘
                           │ Tauri Event
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│  Rust 后端                                                      │
│                                                                 │
│  input_monitor.rs                                               │
│  ├── 线程1: WH_KEYBOARD_LL + WH_MOUSE_LL 钩子                   │
│  ├── 线程2: GetAsyncKeyState 轮询兜底                            │
│  └── 每秒发送 activity-update 事件                              │
│                        │                                         │
│                        ▼                                         │
│  state.rs → compute_signal() → { idle_seconds, burst_rate }     │
│                        │                                         │
│                        ▼                                         │
│  commands.rs ← IPC invoke (set/unset_focus, record_episode...)   │
│                        │                                         │
│                        ▼                                         │
│  db.rs → SQLite (episodes, preferences)                          │
└─────────────────────────────────────────────────────────────────┘
```

---

## 5. 前端状态机 (FSM)

### 5.1 文件位置

`src/machines/focusMachine.ts` — 纯函数，零依赖，180 行。

### 5.2 状态定义

8 种状态：

| 状态 | 含义 | 触发条件 |
|---|---|---|
| `idleNoTask` | 空闲，未锚定任何任务 | 初始状态 / UNANCHOR |
| `focusedActive` | 专注中，活跃操作 | idleSeconds < thresholdActive (45s) |
| `focusedQuiet` | 专注中，安静期 | thresholdActive ≤ idleSeconds < thresholdQuiet (180s) |
| `stallSuspected` | 疑似停滞（L1 干预） | idleSeconds ≥ thresholdQuiet |
| `stallLong` | 深度停滞（L3 干预） | idleSeconds ≥ thresholdStallLong (600s) |
| `intervening` | 干预中，等待回复 | REPLY 事件 |
| `backoff` | 冷却期（15 分钟） | 用户回复 progressing |
| `review` | 完成回顾 | SUBMODULE_DONE |

### 5.3 事件类型

```typescript
type FocusEvent =
  | { type: 'INPUT_UPDATE'; idleSeconds: number; burstRate: number }
  | { type: 'ANCHOR'; taskId: string; submoduleId: string; taskTitle: string; submoduleTitle: string }
  | { type: 'UNANCHOR' }
  | { type: 'REPLY'; intent: string }
  | { type: 'SUBMODULE_DONE' }
  | { type: 'TICK' }
  | { type: 'UPDATE_THRESHOLDS'; thresholdActive: number; thresholdQuiet: number; thresholdStallLong: number };
```

### 5.4 守卫函数（纯函数）

```typescript
isIdleUnder45(c)     → c.idleSeconds < c.thresholdActive     // 活跃中
isIdleUnder180(c)    → c.idleSeconds < c.thresholdQuiet       // 安静观察期
isStalled(c)         → c.idleSeconds >= c.thresholdQuiet      // 停滞怀疑
isStallLong(c)       → c.idleSeconds >= c.thresholdStallLong  // 深度停滞
isBackoffActive(c)   → Date.now() < c.backoffUntil           // 冷却中
```

### 5.5 状态转换图

```
                    ┌──────────────────────┐
                    │     idleNoTask       │
                    └──────┬──────▲────────┘
                           │      │
                        ANCHOR  UNANCHOR
                           │      │
                    ┌──────▼──────┴────────┐
              ┌─────│    focusedActive     │◄──── idle < active
              │     └──────┬──────▲────────┘
              │            │      │
              │    idle ≥ active   idle < active
              │            │      │
              │     ┌──────▼──────┴────────┐
              │     │    focusedQuiet      │◄──── idle < quiet
              │     └──────┬──────▲────────┘
              │            │      │
              │    idle ≥ quiet   idle < quiet
              │            │      │
              │     ┌──────▼──────┴────────┐   idle ≥ stallLong
              │     │   stallSuspected     │─────────────────────┐
              │     └──────┬──────▲────────┘                     │
              │            │      │                              │
              │          REPLY  idle < quiet                     │
              │            │      │                              │
              │     ┌──────▼──────┴────────┐   ┌─────────────────▼──────┐
              │     │     intervening      │   │      stallLong        │
              │     └──────┬──────▲───���────┘   └──────┬──────▲─────────┘
              │            │      │                   │      │
              │       REPLY (冷却)                REPLY  idle < quiet
              │            │      │                   │      │
              │     ┌──────▼──────┴────────┐          │      │
              └─────│       backoff        │──────────┘      │
                    └──────────────────────┘                 │
                                                             │
              SUBMODULE_DONE                                 │
                    │                                         │
              ┌─────▼──────┐                                   │
              │   review   │                                   │
              └────────────┘                                   │
```

### 5.6 上下文 (context)

```typescript
interface FocusContext {
  taskId: string | null;          // 当前锚定任务
  submoduleId: string | null;     // 当前锚定子模块
  taskTitle: string | null;
  submoduleTitle: string | null;
  idleSeconds: number;            // 当前空闲秒数
  burstRate: number;              // 突发活动率
  backoffUntil: number;           // 冷却截止时间戳
  lastDriftCheck: number;         // 保留字段
  interventionLevel: number;      // 干预级别 0-3
  thresholdActive: number;        // 活跃阈值（默认 45s）
  thresholdQuiet: number;         // 安静阈值（默认 180s）
  thresholdStallLong: number;     // 深度停滞阈值（默认 600s）
}
```

---

## 6. 前端组件体系

### 6.1 主应用 `App.tsx`

**角色**：应用中枢，编排所有 hooks 和组件。

**核心逻辑**：
- 3 个硬编码演示任务（A/B/C），各含 3 个子模块
- `useActivity` → 接收活动信号 → dispatch `INPUT_UPDATE`
- `useFocusMachine` → 接收状态变更 → 条件渲染 UI
- `useInterventionPopup` → 状态驱动弹窗开闭
- `useSessionTimer` → 按 `taskId::submoduleId` 追踪专注时长
- 音频管理：`stallLong` 时在主窗口播放 testaudio.wav

**窗口大小**：
- 折叠态：380×64 px
- 展开态：380×400 px
- 悬停展开 / 离开折叠

**回复处理 (`handleReply`)**：

```typescript
intent: 'progressing'  → 进入 backoff（15 分钟冷却）
intent: 'stuck_start'  → 进入 intervening
intent: 'interrupted'  → 进入 intervening
intent: 'need_break'   → UNANCHOR + 回到 idleNoTask
intent: 'switch_task'  → UNANCHOR + 回到 idleNoTask
```

### 6.2 `FloatingWidget.tsx` — 折叠态

- 头像指示器（带状态颜色动画）
- 锚定标签：`任务名 → 子模块名`
- 活动指示灯（绿色/橙色/红色脉冲）
- 会话计时器 + 暂停按钮
- ⚙ 设置齿轮按钮
- **× 关闭按钮**（Tauri 下关闭整个窗口）

### 6.3 `ExpandedPanel.tsx` — 展开态

- 拖拽手柄头部
- 添加任务输入框
- 3 列任务布局（弹性 flex）
- 子模块点击锚定 / 双击完成
- 取消锚定按钮
- 底部会话计时器
- 右下角缩放手柄

### 6.4 `SettingsPanel.tsx` — 设置面板

- 安静模式阈值滑块：10-120s（步长 5）
- 停滞提醒阈值滑块：10-600s（步长 5）
- 深度停滞阈值滑块：10-1800s（步长 5）

### 6.5 `InterventionBubble.tsx` — 非 Tauri 模式气泡

开发模式（浏览器）中使用的窗口内覆盖气泡：

```typescript
L1 (stallSuspected, level=1) → "还在写 {sub}？" + 3 按钮
L2 (intervening, level>=2)   → "卡在 {sub} 了？" + 5 按钮
L3 (stallLong)               → "还在吗？" + 4 按钮（红色）
```

### 6.6 `InterventionPopup.tsx` — 独立弹窗

Tauri 模式中作为独立 Webview 窗口渲染：
- 从 URL hash 解析 state/sub
- **无音频**（音频由主窗口播放）
- L1: 💭 卡片 + 3 按钮
- L3: 🔔 卡片 + 4 按钮
- 监听 `close-popup` 事件，回复时 emit `intervention-reply`

### 6.7 `Persona.tsx` + `DragHandle.tsx` + `ResizeHandle.tsx`

- Persona：简单的 2-div 圆形指示器，CSS 类驱动颜色/动画
- DragHandle：6 点网格 SVG，mousedown → `startWindowDrag()`
- ResizeHandle：South（底部条）和 SouthEast（角手柄）

---

## 7. 前端 Hooks 层

### 7.1 `useFocusMachine.ts`

```typescript
const { state, context, send } = useFocusMachine();
// 返回: { state: FsmState, context: FocusContext, send: (event) => void }
```

封装 `useReducer(focusReducer, INITIAL_SNAPSHOT)`。初始快照：
- state: `'idleNoTask'`
- context: `INITIAL_CONTEXT`（阈值 45/180/600，无锚定）

### 7.2 `useActivity.ts`

双模式活动感知：

| 模式 | 机制 | 行为 |
|---|---|---|
| **Tauri** | 监听 `activity-update` 事件 | 接收 Rust 端计算的 idle_seconds / burst_rate |
| **浏览器** | setInterval 每秒 | idle += 2s/tic（加速测试），burst -= 0.3/tic |

**导出的工具函数**：

```typescript
resizeWindow(width, height)    // Tauri 调整窗口大小（LogicalSize）
startWindowDrag()              // Tauri 启动拖拽
startResize(direction)         // Tauri 启动缩放
resetMockIdle()                // 浏览器模式重置空闲计数
```

**`useTauriCommands()`** — 6 个 IPC 调用封装：

| 函数 | Rust 命令 | 用途 |
|---|---|---|
| `setFocus(tid, sid)` | `set_focus` | 设置锚定 |
| `unsetFocus()` | `unset_focus` | 解除锚定 |
| `recordEpisode(type, payload)` | `record_episode_cmd` | 记录事件 |
| `getEpisodes(limit)` | `get_episodes_cmd` | 查询历史 |
| `updatePreference(key, value)` | `update_preference` | 保存偏好 |
| `getPreference(key)` | `get_preference` | 读取偏好 |

### 7.3 `useInterventionPopup.ts`

**角色**：管理独立弹窗窗口的完整生命周期。

**状态机**：

```
closed → opening → open
   ↑         │
   └─────────┘ (异常终止时回退)
```

**核心逻辑**：
1. 监听 FSM state 变化
2. 进入 stallSuspected/stallLong/intervening → 创建弹窗
3. 创建时：`center: true`（OS 层面居中，避免 DPI 缩放问题）
4. URL 路径：`index.html#popup?state=X&sub=Y`（生产环境兼容）
5. 监听 `tauri://destroyed`（用户 OS 级关闭窗口时重置状态）
6. 离开 stall 状态 → 发射 `close-popup` 事件关闭弹窗
7. 监听 `intervention-reply` 事件 → 转发到 App 的 handleReply

**弹窗参数**：

| 参数 | L1 (stallSuspected) | L3 (stallLong) |
|---|---|---|
| 尺寸 | 420×280 | 420×380 |
| 按钮数 | 3 | 4 |

### 7.4 `useSessionTimer.ts`

**会话追踪**：按 `taskId::submoduleId` 键追踪专注时长。

**行为**：
- sessionKey 变化 → 重置计时器
- 暂停 → 冻结累计时长
- 恢复 → 从当前时间继续计时
- 无 sessionKey → 返回空字符串

**返回**：`{ time: string, isPaused: boolean, togglePause: () => void, elapsed: number }`

---

## 8. 前端路由与双模式渲染

### 8.1 路由机制 (`main.tsx`)

```typescript
const isPopup = window.location.hash.startsWith('#popup');
createRoot(document.getElementById('root')!).render(
  isPopup ? <InterventionPopup /> : <App />
);
```

单个 `index.html` 支持两种完全不同的渲染树，通过 URL hash 区分：

| Hash | 渲染组件 | 场景 |
|---|---|---|
| 无 / 其他 | `<App />` | 主桌面窗口 |
| `#popup?state=X&sub=Y` | `<InterventionPopup />` | 弹窗窗口 |

### 8.2 双模式检测

```typescript
const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
```

- **Tauri 模式**：使用 Rust 后端数据 + 原生窗口 API + 独立弹窗
- **浏览器模式**：模拟空闲数据 + 窗口内气泡覆盖

---

## 9. 前端弹窗系统

### 9.1 创建弹窗

弹窗通过 Tauri 的 `WebviewWindow` API 创建为一个独立窗口：

```typescript
const popup = new WebviewWindow('intervention-popup', {
  url: 'index.html#popup?state=stallLong&sub=写代码',
  width: 420,
  height: 380,
  center: true,                     // OS 层面居中
  decorations: false,               // 无边框
  transparent: true,                // 透明背景
  alwaysOnTop: true,                // 置顶
  resizable: false,
  shadow: false,
});
```

### 9.2 弹窗状态生命周期

```
主窗口 FSM 进入 stallSuspected / stallLong
  │
  ▼
useInterventionPopup 检测 isStall = true
  │ popupStateRef === 'closed'
  ▼
标记为 'opening'
  │ 异步创建 WebviewWindow
  ▼
创建完成 → 监听 tauri://destroyed → 标记为 'open'
  │
  ├── 用户点击回复按钮
  │   └── emit('intervention-reply', { intent })
  │       └── 主窗口 handleReply → 关闭弹窗
  │
  ├── 用户 OS 级关闭 (Alt+F4/点×)
  │   └── tauri://destroyed → 重置为 'closed'
  │
  └── 主窗口 FSM 离开 stall
      └── emit('close-popup') → 弹窗关闭自身
```

### 9.3 弹窗 → 主窗口通信

```typescript
// 弹窗中
await emit('intervention-reply', { intent: 'progressing' });

// 主窗口中
listen('intervention-reply', (event) => {
  handleReply(event.payload.intent);
});
```

### 9.4 主窗口 → 弹窗通信

```typescript
// 主窗口中
await emit('close-popup', {});

// 弹窗中
listen('close-popup', () => window.close());
```

---

## 10. 前端样式系统

### 10.1 技术方案

纯 CSS（`src/styles/index.css`，约 890 行），无 CSS-in-JS 或预处理器。

### 10.2 设计规范

| 项 | 值 |
|---|---|
| 字体 | `-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` |
| 基础字号 | 12px |
| 文字颜色 | `#e0e0e0` |
| 背景色 | 半透明 `rgba(30,30,30,0.85)` |
| 毛玻璃 | `backdrop-filter: blur(12px)` |
| 主色 | `#64b5f6`（蓝色） |
| 成功色 | `#81c784`（绿色） |
| 警告色 | `#ffb74d`（橙色） |
| 错误色 | `#e57373`（红色） |
| 信息色 | `#ce93d8`（紫色） |

### 10.3 关键 CSS 类

| 类名 | 用途 |
|---|---|
| `.floating-widget` | 折叠态小部件 |
| `.persona` / `.persona-body` | 头像指示器 |
| `.expanded-panel` | 展开态面板 |
| `.task-column` | 任务列 |
| `.submodule-item` | 子模块项 |
| `.intervention-bubble` | 非 Tauri 气泡 |
| `.popup-overlay` | 弹窗遮罩层 |
| `.popup-card` | 弹窗卡片 |
| `.popup-btn` | 弹窗按钮 |
| `.reply-tag` | 回复标签 |
| `.settings-panel` | 设置面板 |
| `.window-btn` | 窗口控制按钮 |

### 10.4 动画

```css
@keyframes popupFadeIn    /* 弹窗淡入 */
@keyframes popupCardIn    /* 弹窗卡片弹入（缩放 + 上移） */
@keyframes fadeIn         /* 气泡淡入 */
@keyframes slideUp        /* 气泡上移 */
@keyframes pulse          /* 活动指示灯脉冲 */
@keyframes listening      /* 头像监听脉冲 */
@keyframes alert          /* 头像警报弹跳 */
```

---

## 11. Rust 后端

### 11.1 `main.rs` — 入口

```rust
fn main() {
    let db_conn = db::init_db().expect("...");
    let app_state = AppState::new(db_conn);

    tauri::Builder::default()
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            commands::set_focus,
            commands::unset_focus,
            commands::record_episode_cmd,
            commands::get_episodes_cmd,
            commands::update_preference,
            commands::get_preference,
            commands::get_current_focus,
        ])
        .setup(|app| {
            // 克隆 AppState 并启动 input_monitor
            input_monitor::start_input_monitor(app.handle().clone(), shared_state);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### 11.2 `state.rs` — 应用状态

```rust
struct AppState {
    focus: Arc<Mutex<Option<(String, String)>>>,  // 当前锚定
    db: Arc<Mutex<Option<Connection>>>,            // SQLite 连接
    last_input_at: Arc<Mutex<SystemTime>>,         // 最后输入时间
    burst_count: Arc<Mutex<u32>>,                  // 突发计数
    burst_window_start: Arc<Mutex<SystemTime>>,    // 窗口开始时间
}

struct ActivitySignal {
    idle_seconds: f64,    // 空闲秒数
    burst_rate: f64,      // 突发活动率
    last_input_at: i64,   // 最后输入时间戳 (ms)
}
```

**核心方法**：

- `on_input_event()` — 更新 `last_input_at`，递增 `burst_count`
- `compute_signal()` — 计算 `idle_seconds`（当前时间 - last_input_at）和 `burst_rate`（10 秒窗口内事件密度）
- `reset_burst_window()` — 每 10 秒重置突发计数器

### 11.3 `input_monitor.rs` — Windows 全局钩子

**线程 1：钩子循环**

安装 `WH_KEYBOARD_LL` 和 `WH_MOUSE_LL` 低层级钩子：

```rust
// 键盘事件
WM_KEYDOWN / WM_SYSKEYDOWN / WM_KEYUP / WM_SYSKEYUP

// 鼠标事件
WM_MOUSEMOVE / WM_LBUTTONDOWN/UP / WM_RBUTTONDOWN/UP
WM_MBUTTONDOWN/UP / WM_XBUTTONDOWN/UP
WM_MOUSEWHEEL / WM_MOUSEHWHEEL
```

通过 `thread_local!` 存储传递 AppState，在 `GetMessageW` 消息循环中接收回调。

**线程 2：轮询 + 发射**

每秒执行：
1. `GetAsyncKeyState` 扫描所有虚拟键（1..0xFF）作为钩子被拦截时的保底方案
2. 调用 `compute_signal()` 获取 ActivitySignal
3. 通过 `app.emit("activity-update", signal)` 发送到前端
4. 每 10 秒重置 burst window

### 11.4 `commands.rs` — IPC 命令

| 命令 | 参数 | 行为 |
|---|---|---|
| `set_focus` | task_id, submodule_id | 设置锚定 + 重置 last_input_at + 记录 episode |
| `unset_focus` | — | 清除锚定 + 重置 last_input_at |
| `record_episode_cmd` | ep_type, payload | 写入 episodes 表 |
| `get_episodes_cmd` | limit | 按时间降序查询 |
| `update_preference` | key, value | INSERT OR REPLACE |
| `get_preference` | key | 查询偏好值 |
| `get_current_focus` | — | 返回当前锚定 |

### 11.5 `db.rs` — SQLite 数据层

**数据库路径**：`{local_data_dir}/adhdholder/adhdholder.db`

**表结构**：

```sql
CREATE TABLE episodes (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    ts      INTEGER NOT NULL,   -- 毫秒时间戳
    type    TEXT,
    payload TEXT
);

CREATE TABLE preferences (
    key   TEXT PRIMARY KEY,
    value TEXT
);
```

**函数**：`init_db`, `record_episode`, `get_episodes`, `set_preference`, `get_preference`

---

## 12. 数据流全链路

### 12.1 正常专注流程

```
用户锚定子模块
  ▼
App.handleAnchor() → send({ type: 'ANCHOR' }) → FSM → focusedActive
                  → invoke('set_focus') → Rust state.reset_idle()
                  → recordEpisode('anchor')
  ▼
Rust input_monitor 每秒计算 idle_seconds
  ▼
useActivity 收到 'activity-update' → dispatch INPUT_UPDATE
  ▼
FSM: idleSeconds < 45s  → focusedActive  (活跃)
FSM: 45s ≤ idle < 180s  → focusedQuiet   (安静)
```

### 12.2 停滞干预流程

```
用户停止操作（≥180 秒无输入）
  ▼
Rust: idle_seconds = 180+
  ▼
FSM: stallSuspected (L1)
  ▼
useInterventionPopup → 创建弹窗 WebviewWindow
  ▼
InterventionPopup.tsx 渲染 L1 卡片: "还在写 {sub}？"
  ▼
用户点击 "在推进"
  ▼
emit('intervention-reply', { intent: 'progressing' })
  ▼
主窗口 handleReply → FSM → backoff（15 分钟冷却）
  ▼
主窗口 emit('close-popup') → 弹窗关闭
```

### 12.3 深度停滞流程（L3 + 音频）

```
用户继续无操作（≥600 秒）
  ▼
FSM: stallLong (L3)
  ▼
useInterventionPopup → 创建弹窗
App.tsx 开始播放音频（主窗口，不受自动播放限制）
  ▼
InterventionPopup.tsx 渲染 L3 卡片: "还在吗？" + 🔔
音频在主窗口循环播放
  ▼
用户点击任意按钮 → 停止音频 + 关闭弹窗 + 回复处理
```

---

## 13. ��建与部署

### 13.1 开发环境

```bash
# 启动 Tauri 开发服务（桌面窗口 + 热更新）
npm run tauri:dev

# 仅浏览器模式（无桌面功能）
npm run dev
# → http://localhost:1420/

# 浏览器预览弹窗
# → http://localhost:1420/#popup?state=stallLong&sub=测试
```

### 13.2 生产构建

```bash
npm run tauri build
```

**构建产物**：

```
src-tauri/target/release/
├── adhdholder.exe                           # 便携版可执行文件
├── bundle/msi/ADHDHolder_0.1.0_x64_en-US.msi  # MSI 安装包
└── bundle/nsis/ADHDHolder_0.1.0_x64-setup.exe  # NSIS 安装包
```

**构建流程**：
1. `npm run build` → TypeScript 编译 + Vite 打包到 `dist/`
2. `cargo build --release` → Rust 编译
3. WiX toolset → MSI 安装包
4. NSIS → 安装程序

### 13.3 系统要求

- **操作系统**：Windows 10/11（仅 Windows）
- **运行时**：WebView2 Runtime（Windows 11 内置，Windows 10 自动安装）
- **依赖**：无（Rust 静态链接 SQLite，所有依赖打包在 exe 中）

---

## 14. 关键 API 参考

### 14.1 阈值配置

| 参数 | 默认值 | 范围 | 说明 |
|---|---|---|---|
| `thresholdActive` | 45s | 10-120s | 进入安静模式的空闲阈值 |
| `thresholdQuiet` | 180s | 10-600s | 触发 L1 干预的空闲阈值 |
| `thresholdStallLong` | 600s | 10-1800s | 触发 L3 干预的空闲阈值 |

存储位置：`localStorage['adhdholder-thresholds']`（JSON 格式）

### 14.2 Tauri 事件列表

| 事件名 | 方向 | 用途 |
|---|---|---|
| `activity-update` | Rust → 前端 | 携带 ActivitySignal |
| `intervention-reply` | 弹窗 → 主窗口 | 携带用户意图 |
| `close-popup` | 主窗口 → 弹窗 | 关闭弹窗指令 |
| `permission-error` | Rust → 前端 | 钩子安装失败通知 |

### 14.3 权限声明 (`capabilities/default.json`)

```json
{
  "windows": ["main"],
  "permissions": [
    "core:default",
    "core:window:default",
    "core:window:allow-set-always-on-top",
    "core:window:allow-set-focus",
    "core:window:allow-close",
    "core:window:allow-hide",
    "core:window:allow-show",
    "core:window:allow-maximize",
    "core:window:allow-unmaximize",
    "core:window:allow-minimize",
    "core:window:allow-unminimize",
    "core:window:allow-start-dragging",
    "core:event:default",
    "core:event:allow-listen",
    "core:app:allow-version",
    "core:app:allow-name",
    "core:app:allow-app-show",
    "core:app:allow-app-hide",
    "core:window:allow-current-monitor"
  ]
}
```

### 14.4 干预意图枚举

| 意图 | 来源按钮 | FSM 行为 |
|---|---|---|
| `progressing` | 在推进 | → backoff（15 分钟冷却） |
| `stuck_start` | 卡住了 / 开始难 | → intervening |
| `interrupted` | 被打断 | → intervening |
| `need_break` | 想休息 | → UNANCHOR → idleNoTask |
| `switch_task` | 换任务 | → UNANCHOR → idleNoTask |
| `dismissed` | （OS 关闭弹窗） | 无（仅重置弹窗状态） |

---

## 15. 常见问题

### Q: 弹窗没有按预期时间弹出？

检查阈值设置。默认：
- L1（stallSuspected）：≥ 180 秒无操作
- L3（stallLong）：≥ 600 秒无操作

排查链路：
1. Rust `input_monitor.rs` 是否正确安装钩子（检查是否有 `permission-error` 事件）
2. 前端 `useActivity` 是否正确监听 `activity-update` 事件
3. FSM 状态是否到达 `stallSuspected`/`stallLong`
4. `useInterventionPopup` 的 `popupStateRef` 是否为 `'closed'`

### Q: 浏览器模拟模式速度太快？

浏览器模式下 idle 每秒增加 2 秒（加速 2 倍），方便测试。这意味着：
- 默认 45s → 约 22 秒实际时间进入安静
- 默认 180s → 约 90 秒实际时间触发 L1
- 默认 600s → 约 5 分钟实际时间触发 L3

### Q: 如何在浏览器中单独测试弹窗 UI？

直接访问：`http://localhost:1420/#popup?state=stallLong&sub=测试任务`

### Q: Windows 钩子被安全软件拦截？

`input_monitor.rs` 有轮询兜底方案（`GetAsyncKeyState` 每���扫描所有虚拟键）。当钩子安装失败时，会发出 `permission-error` 事件（当前未在前端处理），但轮询仍然能检测到输入。

### Q: 添加新的干预意图？

1. 在 `focusMachine.ts` 的 `REPLY` 事件处理中添加分支
2. 在 `App.tsx` 的 `handleReply` 中添加对应的行为逻辑
3. 在 `InterventionPopup.tsx` / `InterventionBubble.tsx` 中添加按钮

---

> 本文档为 ADHDHolder v0.1.0-dev 的技术实现手册。
> 项目地址：E:\ADHDHolder
