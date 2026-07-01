import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useFocusMachine } from './hooks/useFocusMachine';
import { useActivity, useTauriCommands, resetMockIdle } from './hooks/useActivity';
import { useInterventionPopup } from './hooks/useInterventionPopup';
import { useFloatingWindow } from './hooks/useFloatingWindow';
import { useSessionTimer } from './hooks/useSessionTimer';
import FloatingWidget from './components/FloatingWidget';
import ExpandedPanel from './components/ExpandedPanel';
import SettingsPanel from './components/SettingsPanel';
import InterventionBubble from './components/InterventionBubble';
import type { AudioConfig } from './types';
import { DEFAULT_AUDIO } from './types';

/* Vite 编译时将此文件解析为独立的 asset URL，生产/开发路径一致 */
import defaultAudioUrl from '/testaudio.wav?url';

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

let _idCounter = 0;
function genId(prefix: string) {
  _idCounter += 1;
  return `${prefix}${_idCounter}`;
}

const TASK_COLORS = ['#64b5f6', '#81c784', '#ffb74d', '#ce93d8', '#e57373', '#4dd0e1'];

const DEMO_TASKS = [
  {
    id: 'A',
    title: '任务 A：项目设计',
    color: '#64b5f6',
    submodules: [
      { id: 'A1', title: '需求梳理', status: 'todo' },
      { id: 'A2', title: '写第一部分', status: 'todo' },
      { id: 'A3', title: '写第二部分', status: 'todo' },
    ],
  },
  {
    id: 'B',
    title: '任务 B：学习新框架',
    color: '#81c784',
    submodules: [
      { id: 'B1', title: '看文档', status: 'todo' },
      { id: 'B2', title: '写 Demo', status: 'todo' },
      { id: 'B3', title: '总结笔记', status: 'todo' },
    ],
  },
  {
    id: 'C',
    title: '任务 C：整理笔记',
    color: '#ffb74d',
    submodules: [
      { id: 'C1', title: '回顾本周', status: 'todo' },
      { id: 'C2', title: '归档资料', status: 'todo' },
      { id: 'C3', title: '写下待办', status: 'todo' },
    ],
  },
];

export default function App() {
  const { state, context, send } = useFocusMachine();
  const { setFocus, unsetFocus, recordEpisode, getPreference, updatePreference } = useTauriCommands();
  const { isExpanded, expand, collapse } = useFloatingWindow();
  const [showSettings, setShowSettings] = useState(false);
  const [tasks, setTasks] = useState(DEMO_TASKS);

  // ── 阈值 ──
  const [thresholds, setThresholds] = useState(() => {
    try {
      const saved = localStorage.getItem('adhdholder-thresholds');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.thresholdActive != null) return parsed;
      }
    } catch {}
    return { thresholdActive: 45, thresholdQuiet: 180, thresholdStallLong: 600 };
  });

  useEffect(() => {
    send({ type: 'UPDATE_THRESHOLDS', ...thresholds });
    localStorage.setItem('adhdholder-thresholds', JSON.stringify(thresholds));
  }, [thresholds, send]);

  // ── 双态音频配置 ──
  const [audioConfig, setAudioConfig] = useState<AudioConfig>(DEFAULT_AUDIO);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [l1Src, setL1Src] = useState(defaultAudioUrl);
  const [l3Src, setL3Src] = useState(defaultAudioUrl);

  // 从后端加载双音频配置
  useEffect(() => {
    if (!isTauri) return;
    (async () => {
      try {
        const [p1, p3, volStr] = await Promise.all([
          getPreference('audio_path_l1'),
          getPreference('audio_path_l3'),
          getPreference('audio_volume'),
        ]);
        setAudioConfig({
          pathL1: p1 || '',
          pathL3: p3 || '',
          volume: volStr ? parseFloat(volStr) : 1.0,
        });
      } catch (e) { console.error('加载音频配置失败:', e); }
    })();
  }, []);

  // 路径 → data URL（绕过 asset 协议的跨域限制）
  const resolveSrc = useCallback(async (path: string): Promise<string> => {
    if (!path) return '';
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const exists = await invoke<boolean>('file_exists', { path });
      if (!exists) return '';
      const dataUrl = await invoke<string>('read_audio_as_data_url', { path });
      console.log('[音频] 已加载自定义音频:', path.substring(path.lastIndexOf('\\') + 1));
      return dataUrl;
    } catch (e) { console.error('解析音频路径失败:', path, e); return ''; }
  }, []);

  // 配置变化 → 重新解析 + 持久化
  useEffect(() => {
    (async () => {
      const [u1, u3] = await Promise.all([
        resolveSrc(audioConfig.pathL1),
        resolveSrc(audioConfig.pathL3),
      ]);
      setL1Src(u1 || defaultAudioUrl);
      setL3Src(u3 || defaultAudioUrl);

      if (!isTauri) return;
      try {
        await Promise.all([
          updatePreference('audio_path_l1', audioConfig.pathL1),
          updatePreference('audio_path_l3', audioConfig.pathL3),
          updatePreference('audio_volume', String(audioConfig.volume)),
        ]);
      } catch (e) { console.error('持久化音频配置失败:', e); }
    })();
  }, [audioConfig, resolveSrc]);

  // ── 音频播放：根据状态切换 <audio> 的 src 并调用 play/stop ──
  //    逻辑：state 变化时直接操作 DOM audioRef，所有异常打印到控制台
  const prevStateRef = useRef<string | null>(null);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) { console.error('audioRef 未挂载'); return; }

    const prev = prevStateRef.current;
    prevStateRef.current = state;

    const isL1 = state === 'stallSuspected';
    const isL3 = state === 'stallLong';
    const wasL1 = prev === 'stallSuspected';
    const wasL3 = prev === 'stallLong';
    const isPlaying = wasL1 || wasL3;
    const shouldPlay = isL1 || isL3;

    console.log(`[音频] 状态 ${prev} → ${state}, 播放=${shouldPlay}`);

    // 离开 stall → 停止
    if (!shouldPlay && isPlaying) {
      audio.pause();
      audio.currentTime = 0;
      console.log('[音频] 已停止');
      return;
    }

    // 进入 stall → 设置 src 并播放
    if (shouldPlay && !isPlaying) {
      const targetSrc = isL3 ? l3Src : l1Src;
      audio.loop = isL3;
      audio.volume = audioConfig.volume;
      audio.src = targetSrc;
      audio.load();
      const promise = audio.play();
      if (promise) {
        promise.catch((err) => console.error('[音频] play() 被阻止:', err));
      }
      console.log(`[音频] 播放: ${targetSrc}, 循环=${isL3}`);
      return;
    }

    // L1→L3 升级
    if (wasL1 && isL3) {
      audio.pause();
      audio.currentTime = 0;
      audio.loop = true;
      audio.volume = audioConfig.volume;
      audio.src = l3Src;
      audio.load();
      const promise = audio.play();
      if (promise) {
        promise.catch((err) => console.error('[音频] L3 play() 被阻止:', err));
      }
      console.log(`[音频] 升级到 L3: ${l3Src}`);
      return;
    }
  }, [state, l1Src, l3Src, audioConfig.volume]);

  // ── 活动检测 + 心跳追踪 ──
  const [idleSeconds, setIdleSeconds] = useState(0);
  const lastActivityRef = useRef(Date.now());
  const [activityAlive, setActivityAlive] = useState(false);

  useActivity((signal) => {
    lastActivityRef.current = Date.now();
    setActivityAlive(true);
    setIdleSeconds(signal.idle_seconds);
    send({ type: 'INPUT_UPDATE', idleSeconds: signal.idle_seconds, burstRate: signal.burst_rate });
  });

  // 如果超过 5 秒没有收到 activity-update，标记为断连
  useEffect(() => {
    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current > 5000) {
        setActivityAlive(false);
      }
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // ── 窗口展开/折叠 ──
  const handleExpand = useCallback(async () => {
    if (showSettings) return;
    await expand();
  }, [expand, showSettings]);

  const handleCollapse = useCallback(async () => {
    setShowSettings(false);
    await collapse();
  }, [collapse]);

  const handleOpenSettings = useCallback(async () => {
    setShowSettings(true);
    await expand();
  }, [expand]);

  // ── 锚定 ──
  const handleAnchor = async (taskId: string, submoduleId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    const sub = task?.submodules.find((s) => s.id === submoduleId);
    if (!task || !sub) return;

    resetMockIdle();

    send({
      type: 'ANCHOR',
      taskId,
      submoduleId,
      taskTitle: task.title,
      submoduleTitle: sub.title,
    });

    await setFocus(taskId, submoduleId);
    await recordEpisode('anchor', JSON.stringify({ taskId, submoduleId, taskTitle: task.title, submoduleTitle: sub.title }));
  };

  const handleUnanchor = async () => {
    resetMockIdle();
    send({ type: 'UNANCHOR' });
    await unsetFocus();
    await recordEpisode('snooze', '{}');
  };

  // ── 回复 ──
  const handleReply = async (intent: string) => {
    resetMockIdle();
    send({ type: 'REPLY', intent: intent as any });
    await recordEpisode('reply', JSON.stringify({ intent }));

    if (intent === 'switch_task' || intent === 'need_break') {
      send({ type: 'UNANCHOR' });
      await unsetFocus();
    }
  };

  // ── 弹窗 ──
  const { onReply: onPopupReply } = useInterventionPopup(state, context.submoduleTitle || '');

  const handleReplyRef = useRef(handleReply);
  handleReplyRef.current = handleReply;
  useEffect(() => {
    onPopupReply((intent: string) => handleReplyRef.current(intent));
  }, [onPopupReply]);

  // ── 子模块完成 ──
  const handleSubmoduleDone = async (submoduleId: string) => {
    resetMockIdle();
    send({ type: 'SUBMODULE_DONE' });
    await recordEpisode('complete', JSON.stringify({ submoduleId }));

    setTasks((prev) =>
      prev.map((task) => ({
        ...task,
        submodules: task.submodules.map((sub) =>
          sub.id === submoduleId ? { ...sub, status: 'done' } : sub
        ),
      }))
    );
  };

  // ── Task CRUD ──
  const handleAddTask = useCallback((title: string) => {
    const id = genId('T');
    const color = TASK_COLORS[_idCounter % TASK_COLORS.length];
    setTasks((prev) => [...prev, { id, title, color, submodules: [] }]);
  }, []);

  const handleDeleteTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  }, []);

  const handleAddSubmodule = useCallback((taskId: string, title: string) => {
    const id = genId('S');
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, submodules: [...t.submodules, { id, title, status: 'todo' as const }] }
          : t
      )
    );
  }, []);

  const handleDeleteSubmodule = useCallback((taskId: string, submoduleId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, submodules: t.submodules.filter((s) => s.id !== submoduleId) }
          : t
      )
    );
  }, []);

  const handleFinishReview = async () => {
    resetMockIdle();
    send({ type: 'UNANCHOR' });
    await collapse();
  };

  const fsmState = state;
  const sessionKey = context.taskId && context.submoduleId
    ? `${context.taskId}::${context.submoduleId}`
    : null;
  const { time: sessionTimer, isPaused, togglePause } = useSessionTimer(sessionKey);

  return (
    <div
      className="app-container"
      onMouseEnter={handleExpand}
      onMouseLeave={handleCollapse}
      style={{ position: 'relative' }}
    >
      {/* 指令一：原生 <audio> 标签渲染，默认 src 由 Vite dev / Tauri 自定义协议提供 */}
      <audio ref={audioRef} src={defaultAudioUrl} preload="auto" />

      {fsmState === 'review' ? (
        <ReviewSummary context={context} onFinish={handleFinishReview} />
      ) : showSettings ? (
        <SettingsPanel
          thresholds={thresholds}
          onChange={setThresholds}
          audioConfig={audioConfig}
          onAudioChange={setAudioConfig}
          onClose={() => {
            setShowSettings(false);
            collapse();
          }}
        />
      ) : !isExpanded ? (
        <FloatingWidget
          fsmState={fsmState}
          context={context}
          sessionTimer={sessionTimer}
          isPaused={isPaused}
          onTogglePause={togglePause}
          onOpenSettings={handleOpenSettings}
          idleSeconds={idleSeconds}
          activityAlive={activityAlive}
          onForceL1={() => send({ type: 'FORCE_L1' })}
          onForceL3={() => send({ type: 'FORCE_L3' })}
        />
      ) : (
        <ExpandedPanel
          fsmState={fsmState}
          context={context}
          tasks={tasks}
          onAnchor={handleAnchor}
          onUnanchor={handleUnanchor}
          onSubmoduleDone={handleSubmoduleDone}
          onAddTask={handleAddTask}
          onDeleteTask={handleDeleteTask}
          onAddSubmodule={handleAddSubmodule}
          onDeleteSubmodule={handleDeleteSubmodule}
          sessionTimer={sessionTimer}
          isPaused={isPaused}
          onTogglePause={togglePause}
          onOpenSettings={handleOpenSettings}
        />
      )}

      {!isTauri && (fsmState === 'stallSuspected' || fsmState === 'stallLong' || fsmState === 'intervening') && (
        <InterventionBubble
          fsmState={fsmState}
          context={context}
          onReply={handleReply}
        />
      )}
    </div>
  );
}

function ReviewSummary({ context, onFinish }: { context: any; onFinish: () => void }) {
  const [text] = React.useState(() => {
    const anchor = context.taskTitle || '未知';
    return `完成专注周期 — 航线：${anchor}`;
  });

  return (
    <div className="review-panel">
      <div className="review-text">{text}</div>
      <button className="review-close-btn" onClick={onFinish}>
        完成回顾
      </button>
    </div>
  );
}
