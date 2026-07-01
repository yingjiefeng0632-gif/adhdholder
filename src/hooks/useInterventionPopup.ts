import { useEffect, useRef, useCallback } from 'react';

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

type PopupState = 'closed' | 'opening' | 'open';

/**
 * 管理干预弹窗的独立窗口生命周期。
 *
 * 修复要点：
 * ① 音频改由主窗口播放，绕过 Webview 自动播放策略
 * ② 监听窗口 tauri://destroyed，防止 OS 强制关闭导致的幽灵状态
 * ③ 使用 Tauri 内置 center: true，彻底避免PI 缩放陷阱
 * ④ 生产用 index.html#popup? 避免资源解析错误
 */
export function useInterventionPopup(
  state: string,
  submoduleTitle: string,
) {
  const popupStateRef = useRef<PopupState>('closed');
  const popupCleanupRef = useRef<(() => void) | null>(null);
  const onDestroyedRef = useRef<(() => void) | null>(null);
  const stateRef = useRef(state);
  const subRef = useRef(submoduleTitle);
  stateRef.current = state;
  subRef.current = submoduleTitle;

  // ── 暴露给外部注册 reply handler ──
  const replyHandlerRef = useRef<((intent: string) => void) | null>(null);
  const onReply = useCallback((handler: (intent: string) => void) => {
    replyHandlerRef.current = handler;
  }, []);

  // ── 监听 Tauri intervention-reply 事件（弹窗按钮回传） ──
  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | null = null;
    import('@tauri-apps/api/event').then(({ listen }) => {
      listen<{ intent: string }>('intervention-reply', (event) => {
        replyHandlerRef.current?.(event.payload.intent);
      }).then((fn) => { unlisten = fn; });
    });
    return () => { unlisten?.(); };
  }, []);

  // ── 在状态变化时控制弹窗的开与关 ──
  useEffect(() => {
    if (!isTauri) return;

    const isStall = state === 'stallSuspected' || state === 'stallLong' || state === 'intervening';

    if (isStall) {
      if (popupStateRef.current !== 'closed') return;

      popupStateRef.current = 'opening';
      const currentSub = subRef.current;
      const currentState = stateRef.current;

      (async () => {
        // 修复 ②：hook 的 ref 通过回调传给 createPopupWindow
        let destroyed = false;
        onDestroyedRef.current = () => {
          destroyed = true;
          popupStateRef.current = 'closed';
          popupCleanupRef.current = null;
        };

        const { cleanup } = await createPopupWindow(
          currentState, currentSub,
          () => onDestroyedRef.current?.(),
        );

        if (destroyed || popupStateRef.current === 'closed') {
          cleanup();
          return;
        }
        popupStateRef.current = 'open';
        popupCleanupRef.current = cleanup;
      })();
    } else {
      if (popupStateRef.current === 'closed') return;

      popupStateRef.current = 'closed';
      onDestroyedRef.current = null;
      popupCleanupRef.current?.();
      popupCleanupRef.current = null;
    }
  }, [state]);

  return { onReply };
}

// ── 工具函数 ──

async function createPopupWindow(
  state: string,
  sub: string,
  onDestroyed: () => void,
) {
  const encodedSub = encodeURIComponent(sub || '当前任务');
  const isStallLong = state === 'stallLong';
  const popupWidth = 420;
  const popupHeight = isStallLong ? 380 : 280;

  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
  console.log('[弹窗] 创建 WebviewWindow:', state, sub);
  const popup = new WebviewWindow('intervention-popup', {
    url: `index.html#popup?state=${state}&sub=${encodedSub}`,
    width: popupWidth,
    height: popupHeight,
    center: true,
    decorations: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    shadow: false,
  });

  // 监听创建成功/失败 + 销毁事件
  popup.once('tauri://created', () => {
    console.log('[弹窗] 窗口创建成功');
  });
  popup.once('tauri://error', (e: any) => {
    console.error('[弹窗] 窗口创建底层失败:', e);
  });
  popup.once('tauri://destroyed', onDestroyed);

  return {
    cleanup: () => {
      try { popup.close?.(); } catch (e) { console.error('[弹窗] cleanup 关闭失败:', e); }
    },
  };
}
