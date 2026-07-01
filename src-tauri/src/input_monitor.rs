// Windows 全局输入监听 — 双线程高可用架构
//
// 线程 A（钩子线程）：负责 WH_KEYBOARD_LL + WH_MOUSE_LL 安装 + 消息循环。
//                    若钩子被安全软件拦截，线程自然退出，**绝不 panic**。
//
// 线程 B（轮询 + 发射线程）：每秒 GetAsyncKeyState 扫描常用按键，
//                          调用 compute_signal()，emit activity-update。
//                          **完全独立于线程 A**，即使 A 被系统杀掉，心跳永不断。

use crate::state::AppState;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

use windows_sys::Win32::Foundation::*;
use windows_sys::Win32::UI::WindowsAndMessaging::*;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;

// ─── 线程 A：钩子线程 ────────────────────────────────────────��───
// 职责：安装低层级钩子并运行 GetMessageW 消息循环。
// 约束：任何失败只打印警告，绝不 panic/退出程序。
//       即使钩子全挂，这个消息循环也会阻塞，所以线程 A 自然死亡也无妨。

thread_local! {
    static HOOK_STATE: std::cell::RefCell<Option<AppState>> = std::cell::RefCell::new(None);
}

unsafe extern "system" fn keyboard_hook_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        let msg = wparam as u32;
        match msg {
            WM_KEYDOWN | WM_SYSKEYDOWN | WM_KEYUP | WM_SYSKEYUP => {
                HOOK_STATE.with(|s| {
                    if let Some(ref state) = *s.borrow() {
                        state.on_input_event();
                    }
                });
            }
            _ => {}
        }
    }
    CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
}

unsafe extern "system" fn mouse_hook_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        let msg = wparam as u32;
        match msg {
            WM_MOUSEMOVE | WM_LBUTTONDOWN | WM_LBUTTONUP
            | WM_RBUTTONDOWN | WM_RBUTTONUP
            | WM_MBUTTONDOWN | WM_MBUTTONUP
            | WM_XBUTTONDOWN | WM_XBUTTONUP
            | WM_MOUSEWHEEL | WM_MOUSEHWHEEL => {
                HOOK_STATE.with(|s| {
                    if let Some(ref state) = *s.borrow() {
                        state.on_input_event();
                    }
                });
            }
            _ => {}
        }
    }
    CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
}

fn spawn_hook_thread(app: AppHandle, state: AppState) {
    std::thread::spawn(move || {
        // catch_unwind 兜底：任何 panic 只打日志，不炸进程
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            unsafe {
                let hmod = GetModuleHandleW(std::ptr::null());
                if hmod.is_null() {
                    eprintln!("[input_monitor] GetModuleHandleW 返回 NULL，钩子线程退出");
                    return;
                }

                HOOK_STATE.with(|s| {
                    *s.borrow_mut() = Some(state);
                });

                let kb_hook = SetWindowsHookExW(
                    WH_KEYBOARD_LL,
                    Some(keyboard_hook_proc),
                    hmod as HINSTANCE,
                    0,
                );
                let mouse_hook = SetWindowsHookExW(
                    WH_MOUSE_LL,
                    Some(mouse_hook_proc),
                    hmod as HINSTANCE,
                    0,
                );

                if kb_hook.is_null() && mouse_hook.is_null() {
                    eprintln!("[input_monitor] 两个钩子都安装失败（被安全软件拦截？），钩子线程自然退出");
                    // ⚠️ 不 panic，直接 return，线程静默结束
                    return;
                }

                if kb_hook.is_null() {
                    eprintln!("[input_monitor] 键盘钩子安装失败，仅使用鼠标钩子");
                }
                if mouse_hook.is_null() {
                    eprintln!("[input_monitor] 鼠标钩子安装失败，仅使用键盘钩子");
                }

                // 消息循环 — 阻塞直到 WM_QUIT
                let mut msg = std::mem::zeroed::<MSG>();
                while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) != 0 {}

                // 清理
                if !kb_hook.is_null() {
                    UnhookWindowsHookEx(kb_hook);
                }
                if !mouse_hook.is_null() {
                    UnhookWindowsHookEx(mouse_hook);
                }
            }
        }));

        if let Err(e) = result {
            eprintln!("[input_monitor] 钩子线程发生 panic: {:?}", e);
        }
    });
}

// ─── 线程 B：轮询 + 发射线程（核心心跳） ──────────────────────
// 职责：每秒无条件运行，完全不依赖线程 A 的存在。
//       即使钩子线程已死，本线程稳如泰山地向前端发送 activity-update。
//
// 轮询的按键列表：
//   鼠标左/中/右/X1/X2 键
//   空格、回车、退格、Tab、Shift、Ctrl、Alt
//   方向键、字母 A-Z、数字 0-9

const POLL_KEYS: &[i32] = &[
    // 鼠标
    0x01, 0x02, 0x04, 0x05, 0x06, // VK_LBUTTON..VK_XBUTTON2
    // 键盘核心
    0x20, 0x0D, 0x08, 0x09,       // Space, Enter, Back, Tab
    0x10, 0x11, 0x12,             // Shift, Ctrl, Alt
    // 字母 A-Z
    0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48,
    0x49, 0x4A, 0x4B, 0x4C, 0x4D, 0x4E, 0x4F, 0x50,
    0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58,
    0x59, 0x5A,
    // 数字 0-9
    0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39,
    // 方向键
    0x25, 0x26, 0x27, 0x28,
];

fn spawn_poll_thread(app: AppHandle, state: AppState) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_secs(1));

            // 用 catch_unwind 隔离每次循环，任何 panic 不影响下一轮
            let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                // 1. 轮询：扫描常用按键
                unsafe {
                    for &vk in POLL_KEYS {
                        let pressed = GetAsyncKeyState(vk) as u16;
                        // bit 15 = 当前按下状态
                        if (pressed & 0x8000) != 0 {
                            state.on_input_event();
                            break; // 一个就够，不必扫完
                        }
                    }
                }

                // 2. 计算信号
                let signal = state.compute_signal();

                // 3. 发射 activity-update（显式捕获错误，绝不 unwrap）
                if let Err(e) = app.emit("activity-update", &signal) {
                    eprintln!("[input_monitor] emit activity-update 失败: {}", e);
                }

                // 4. 每 10 秒重置 burst window 并立即发射更新
                let burst_start = *state.burst_window_start
                    .lock()
                    .unwrap_or_else(|e| e.into_inner());

                if burst_start.elapsed().as_secs_f64() >= 10.0 {
                    state.reset_burst_window();
                    let fresh = state.compute_signal();
                    if let Err(e) = app.emit("activity-update", &fresh) {
                        eprintln!("[input_monitor] emit activity-update (burst reset) 失败: {}", e);
                    }
                }
            }));
        }
    });
}

// ─── 入口 ────────────────────────────────────────────────────────

pub fn start_input_monitor(app: AppHandle, state: AppState) {
    // 克隆一份给钩子线程，原值给轮询线程
    let hook_app = app.clone();
    let hook_state = state.clone();

    // 线程 A：钩子（被拦截就静默退出，不影响任何功能）
    spawn_hook_thread(hook_app, hook_state);

    // 线程 B：轮询 + 发射（核心心跳，永远存活）
    spawn_poll_thread(app, state);

    eprintln!("[input_monitor] 双线程架构已启动：钩子线程 + 轮询线程");
}
