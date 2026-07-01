import { useEffect, useRef, useCallback } from 'react';

// ── 强健的 Tauri 环境检测 ──
// 多级判定：__TAURI_INTERNALS__ 是官网方式，但生产构建后可能被压缩混淆，
//          __TAURI_IPC__ 是底层 IPC 通道标记，不会被删
//          try-import 兜底确保绝对准确
let _isTauri: boolean | undefined;
function detectTauri(): boolean {
  if (_isTauri !== undefined) return _isTauri;
  _isTauri =
    typeof window !== 'undefined' && (
      '__TAURI_INTERNALS__' in window ||
      typeof (window as any).__TAURI_IPC__ !== 'undefined' ||
      typeof (window as any).__TAURI__ !== 'undefined'
    );
  return _isTauri;
}

export function isTauri(): boolean {
  return detectTauri();
}

export const WINDOW = {
  COLLAPSED: { width: 380, height: 64 },
  EXPANDED: { width: 380, height: 400 },
} as const;

export interface ActivitySignal {
  idle_seconds: number;
  burst_rate: number;
  last_input_at: number;
}

// Module-level mock idle tracker — 可从外部通过 resetMockIdle() 重置
let _mockIdle = 0;
let _mockBurst = 0;

export function resetMockIdle() {
  _mockIdle = 0;
  _mockBurst = 8;
}

export function useActivity(onSignal: (signal: ActivitySignal) => void) {
  const onSignalRef = useRef(onSignal);
  onSignalRef.current = onSignal;

  useEffect(() => {
    if (!isTauri()) {
      // Browser mock: simulate realistic idle progression
      // idle monotonically increases; anchor/unanchor resets it via resetMockIdle()
      _mockIdle = 0;
      _mockBurst = 0;

      const interval = setInterval(() => {
        // 每秒 idle 增加 2 秒（模拟时间加速，方便测试）
        _mockIdle += 2;
        _mockBurst = Math.max(0, _mockBurst - 0.3);

        onSignalRef.current({
          idle_seconds: _mockIdle,
          burst_rate: _mockBurst,
          last_input_at: Date.now(),
        });
      }, 1000);

      // Immediately send one to get out of idleNoTask if needed
      setTimeout(() => {
        onSignalRef.current({ idle_seconds: 0, burst_rate: 8, last_input_at: Date.now() });
      }, 100);

      return () => clearInterval(interval);
    }

    // Tauri mode: listen for real events
    let cleanup: (() => void) | undefined;
    import('@tauri-apps/api/event').then(({ listen }) => {
      listen<ActivitySignal>('activity-update', (event) => {
        onSignalRef.current(event.payload);
      }).then((fn) => {
        cleanup = fn;
      });
    }).catch(() => {
      // fallback — silently continue
    });

    return () => {
      cleanup?.();
    };
  }, []);
}

export function useTauriCommands() {
  const setFocus = useCallback(async (_taskId: string, _submoduleId: string) => {
    if (!isTauri) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('set_focus', { task_id: _taskId, submodule_id: _submoduleId });
    } catch (e) {
      console.error('set_focus error:', e);
    }
  }, []);

  const unsetFocus = useCallback(async () => {
    if (!isTauri) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('unset_focus');
    } catch (e) {
      console.error('unset_focus error:', e);
    }
  }, []);

  const recordEpisode = useCallback(async (_type: string, _payload: string) => {
    if (!isTauri) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('record_episode_cmd', { epType: _type, payload: _payload });
    } catch (e) {
      console.error('record_episode error:', e);
    }
  }, []);

  const getEpisodes = useCallback(async (_limit: number = 50) => {
    if (!isTauri) return [];
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      return await invoke<[number, string, string][]>('get_episodes_cmd', { limit: _limit });
    } catch (e) {
      console.error('get_episodes error:', e);
      return [];
    }
  }, []);

  const updatePreference = useCallback(async (_key: string, _value: string) => {
    if (!isTauri) return;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('update_preference', { key: _key, value: _value });
    } catch (e) {
      console.error('update_preference error:', e);
    }
  }, []);

  const getPreference = useCallback(async (_key: string) => {
    if (!isTauri) return null;
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      return await invoke<string | null>('get_preference', { key: _key });
    } catch (e) {
      console.error('get_preference error:', e);
      return null;
    }
  }, []);

  return { setFocus, unsetFocus, recordEpisode, getEpisodes, updatePreference, getPreference };
}

// Lazy-loaded Tauri window handle (set once on first resizeWindow call)
let _tauriWindow: Promise<any> | null = null;
async function getWindow() {
  if (!_tauriWindow) {
    _tauriWindow = import('@tauri-apps/api/window').then(m => m.getCurrentWindow());
  }
  return _tauriWindow;
}

export async function resizeWindow(width: number, height: number) {
  if (!isTauri) return;
  try {
    const { LogicalSize } = await import('@tauri-apps/api/window');
    const win = await getWindow();
    await win.setSize(new LogicalSize(width, height));
  } catch (e) {
    console.error('resizeWindow error:', e);
  }
}

export async function startWindowDrag() {
  if (!isTauri) return;
  try {
    const win = await getWindow();
    await win.startDragging();
  } catch (e) {
    console.error('startWindowDrag error:', e);
  }
}

export async function startResize(direction: 'East' | 'North' | 'NorthEast' | 'NorthWest' | 'South' | 'SouthEast' | 'SouthWest' | 'West') {
  if (!isTauri) return;
  try {
    const win = await getWindow();
    await win.startResizing(direction);
  } catch (e) {
    console.error('startResize error:', e);
  }
}
