import { useCallback, useState, useRef } from 'react';

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** 窗口尺寸常量（逻辑像素） */
export const WINDOW_SIZES = {
  COLLAPSED: { width: 380, height: 64 },
  EXPANDED: { width: 380, height: 600 },
} as const;

/**
 * useFloatingWindow
 *
 * 核心职责：将 React UI 状态（折叠/展开）与 Tauri 物理窗口尺寸深度绑定。
 *
 * 工作流：
 *   展开 → await appWindow.setSize(EXPANDED) → UI 展开
 *   折叠 → await appWindow.setSize(COLLAPSED) → UI 折叠
 *
 * 非 Tauri 模式（浏览器预览）下仅管理 React 状态，不操作窗口。
 */
export function useFloatingWindow() {
  const [isExpanded, setIsExpanded] = useState(false);
  const windowPromise = useRef<Promise<any> | null>(null);

  const getWindow = useCallback(async () => {
    if (!windowPromise.current) {
      windowPromise.current = import('@tauri-apps/api/window').then(m => m.getCurrentWindow());
    }
    return windowPromise.current;
  }, []);

  const resizeWindow = useCallback(async (width: number, height: number) => {
    if (!isTauri) return;
    try {
      const { LogicalSize } = await import('@tauri-apps/api/window');
      const win = await getWindow();
      await win.setSize(new LogicalSize(width, height));
    } catch { /* 静默失败 */ }
  }, [getWindow]);

  const expand = useCallback(async () => {
    await resizeWindow(WINDOW_SIZES.EXPANDED.width, WINDOW_SIZES.EXPANDED.height);
    setIsExpanded(true);
  }, [resizeWindow]);

  const collapse = useCallback(async () => {
    await resizeWindow(WINDOW_SIZES.COLLAPSED.width, WINDOW_SIZES.COLLAPSED.height);
    setIsExpanded(false);
  }, [resizeWindow]);

  const toggle = useCallback(async () => {
    if (isExpanded) {
      await collapse();
    } else {
      await expand();
    }
  }, [isExpanded, expand, collapse]);

  return {
    isExpanded,
    expand,
    collapse,
    toggle,
    resizeWindow,
    isTauri,
  };
}
