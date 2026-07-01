import React, { useEffect, useCallback } from 'react';

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/* ── 从 URL hash 解析参数 ── */
function getPopupParams() {
  const hash = window.location.hash;
  const qs = hash.replace(/^#popup\??/, '');
  const params = new URLSearchParams(qs);
  return {
    state: params.get('state') || '',
    sub: params.get('sub') || '当前任务',
  };
}

/* ── 发送回复到主窗口 ── */
async function sendReply(intent: string) {
  if (!isTauri) return;
  try {
    const { emit } = await import('@tauri-apps/api/event');
    await emit('intervention-reply', { intent });
  } catch { /* ignore */ }
}

/* ── 关闭当前窗口 ── */
function closeSelf() {
  try { window.close(); } catch {}
}

/* ================================================================
 *  InterventionPopup
 *  独立的弹窗页面，由 Tauri 以独立 webview 打开。
 *  支持两个层级：stallSuspected（L1）和 stallLong（L3）。
 *
 *  修复 ①：音频改由主窗口（App.tsx）播放，弹窗不负责音频，
 *           彻底绕过 WebView 自动播放策略的限制。
 * ================================================================ */
export default function InterventionPopup() {
  const { state, sub } = getPopupParams();
  const isStallLong = state === 'stallLong';

  // ── 监听 close-popup 事件（主窗口要求关闭） ──
  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | null = null;
    import('@tauri-apps/api/event').then(({ listen }) => {
      listen('close-popup', () => closeSelf()).then((fn) => { unlisten = fn; });
    });
    return () => { unlisten?.(); };
  }, []);

  // ── 回复按钮 ──
  const handleReply = useCallback(async (intent: string) => {
    await sendReply(intent);
    closeSelf();
  }, []);

  // ── 选择对应层级 ──
  if (isStallLong) {
    return (
      <div className="popup-overlay">
        <div className="popup-card stall-long">
          <div className="popup-icon">🔔</div>
          <div className="popup-title">还在吗？</div>
          <div className="popup-desc">
            <strong>{sub}</strong> 已经好一阵子没动静了
          </div>
          <div className="popup-replies">
            <button className="popup-btn" onClick={() => handleReply('progressing')}>✅ 在推进</button>
            <button className="popup-btn warn" onClick={() => handleReply('stuck_start')}>⛔ 卡住了</button>
            <button className="popup-btn" onClick={() => handleReply('need_break')}>☕ 想休息</button>
            <button className="popup-btn" onClick={() => handleReply('switch_task')}>🔄 换任务</button>
          </div>
        </div>
      </div>
    );
  }

  // L1 / 默认
  return (
    <div className="popup-overlay">
      <div className="popup-card">
        <div className="popup-icon">💭</div>
        <div className="popup-title">还在写 <strong>{sub}</strong>？</div>
        <div className="popup-replies">
          <button className="popup-btn" onClick={() => handleReply('progressing')}>✅ 在推进</button>
          <button className="popup-btn warn" onClick={() => handleReply('stuck_start')}>⛔ 卡住了</button>
          <button className="popup-btn" onClick={() => handleReply('need_break')}>☕ 想休息</button>
        </div>
      </div>
    </div>
  );
}
