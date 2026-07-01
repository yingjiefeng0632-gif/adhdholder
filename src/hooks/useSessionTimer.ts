import { useState, useEffect, useRef, useCallback } from 'react';

/**
 * 跟踪当前锚定（航线）的持续时长，支持暂停/继续。
 * @param sessionKey 格式 `${taskId}::${submoduleId}`，有值时计时器运行，null 时隐藏
 * @returns { time, isPaused, togglePause, elapsed }
 *   time      — 格式化时间字符串，如 "05:23" 或 "1:02:15"；无活动时为空字符串
 *   isPaused  — 是否暂停中
 *   togglePause — 切换暂停/继续
 *   elapsed   — 原始秒数（方便外部读取）
 */
export function useSessionTimer(sessionKey: string | null) {
  const [elapsed, setElapsed] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const baseStartRef = useRef<number | null>(null);
  const pausedAtRef = useRef<number | null>(null);
  const accumulatedRef = useRef(0); // 暂停前已累积的秒数

  // 当 sessionKey 变化时重置
  useEffect(() => {
    if (!sessionKey) {
      baseStartRef.current = null;
      pausedAtRef.current = null;
      accumulatedRef.current = 0;
      setElapsed(0);
      setIsPaused(false);
      return;
    }

    // 新航程或切换子模块 → 重置
    baseStartRef.current = Date.now();
    pausedAtRef.current = null;
    accumulatedRef.current = 0;
    setIsPaused(false);
    setElapsed(0);
  }, [sessionKey]);

  // 每秒 tick
  useEffect(() => {
    if (!sessionKey) return;

    const interval = setInterval(() => {
      if (isPaused) {
        // 暂停时不再增加
        return;
      }
      if (baseStartRef.current !== null) {
        const now = Date.now();
        setElapsed(Math.floor((now - baseStartRef.current) / 1000 + accumulatedRef.current));
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [sessionKey, isPaused]);

  const togglePause = useCallback(() => {
    if (isPaused) {
      // Resume: update baseStart so next tick uses current time as reference
      baseStartRef.current = Date.now();
      setIsPaused(false);
    } else {
      // Pause: accumulate current elapsed
      if (baseStartRef.current !== null) {
        accumulatedRef.current += Math.floor((Date.now() - baseStartRef.current) / 1000);
        baseStartRef.current = Date.now();
      }
      setIsPaused(true);
    }
  }, [isPaused]);

  // 格式化
  let time = '';
  if (sessionKey) {
    const h = Math.floor(elapsed / 3600);
    const m = Math.floor((elapsed % 3600) / 60);
    const s = elapsed % 60;
    if (h > 0) {
      time = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    } else {
      time = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
  }

  return { time, isPaused, togglePause, elapsed };
}
