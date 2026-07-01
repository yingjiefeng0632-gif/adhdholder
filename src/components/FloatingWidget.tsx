import React, { useCallback } from 'react';

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

interface FloatingWidgetProps {
  fsmState: string;
  context: any;
  sessionTimer: string;
  isPaused: boolean;
  onTogglePause: () => void;
  onOpenSettings: () => void;
  /** 心跳数据 */
  idleSeconds?: number;
  activityAlive?: boolean;
  /** 脱水测试 */
  onForceL1?: () => void;
  onForceL3?: () => void;
}

export default function FloatingWidget({ fsmState, context, sessionTimer, isPaused, onTogglePause, onOpenSettings, idleSeconds, activityAlive, onForceL1, onForceL3 }: FloatingWidgetProps) {
  const stateClass = fsmState === 'idleNoTask' ? 'idle-no-task'
    : fsmState === 'focusedActive' ? 'focused-active'
    : fsmState === 'focusedQuiet' ? 'focused-quiet'
    : fsmState === 'stallSuspected' || fsmState === 'stallLong' ? 'stall-suspected'
    : 'idle-no-task';

  const anchorLabel = context.taskTitle && context.submoduleTitle
    ? `${context.taskTitle} → ${context.submoduleTitle}`
    : context.taskTitle || '未设定航线';

  const handleClose = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isTauri) {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        await getCurrentWindow().close();
      } catch { /* ignore */ }
    }
  }, []);

  const handleExit = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isTauri) {
      try {
        const { exit } = await import('@tauri-apps/plugin-process');
        await exit(0);
      } catch { /* ignore */ }
    }
  }, []);

  return (
    <div className="floating-widget" data-tauri-drag-region onClick={(e) => { e.stopPropagation(); }}>
      <div className={`persona ${stateClass}`}>
        <div className="persona-body" />
      </div>

      <div className={`anchor-label ${context.taskId ? 'active' : ''}`}>
        {anchorLabel}
      </div>

      <div className={`activity-indicator ${
        fsmState === 'focusedActive' ? 'active'
        : fsmState === 'focusedQuiet' ? 'quiet'
        : fsmState === 'stallSuspected' || fsmState === 'stallLong' ? 'stall'
        : ''
      }`} />

      {/* 心跳指示灯：绿=连接中，灰=断连；显示 idle 秒数 */}
      {idleSeconds !== undefined && (
        <span className="heartbeat" title={`空闲 ${idleSeconds} 秒 | 活动链路: ${activityAlive ? '连通' : '断连'}`}>
          <span className={`heartbeat-dot ${activityAlive ? 'alive' : 'dead'}`} />
          <span className="heartbeat-text">{Math.round(idleSeconds)}s</span>
        </span>
      )}

      {sessionTimer && (
        <div className="timer-block">
          <button
            className="pause-btn"
            onClick={(e) => { e.stopPropagation(); onTogglePause(); }}
            title={isPaused ? '继续计时' : '暂停计时'}
          >
            {isPaused ? '▶' : '⏸'}
          </button>
          <span className={`session-timer-collapsed ${isPaused ? 'paused' : ''}`}>
            {sessionTimer}
          </span>
        </div>
      )}

      <div className="window-controls">
        {onForceL1 && <button className="window-btn debug-l1" onClick={(e) => { e.stopPropagation(); onForceL1(); }} title="脱水测试 L1" style={{fontSize:9,color:'#ffb74d'}}>L1</button>}
        {onForceL3 && <button className="window-btn debug-l3" onClick={(e) => { e.stopPropagation(); onForceL3(); }} title="脱水测试 L3" style={{fontSize:9,color:'#e57373'}}>L3</button>}
        <button className="window-btn gear-btn" onClick={(e) => { e.stopPropagation(); onOpenSettings(); }} title="设置">⚙</button>
        <button className="window-btn close-btn" onClick={handleClose} title="关闭">×</button>
        <button className="window-btn exit-btn" onClick={handleExit} title="彻底退出">⏻</button>
      </div>
    </div>
  );
}
