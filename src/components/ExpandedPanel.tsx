import React, { useState, useRef, useEffect } from 'react';
import ResizeHandle from './ResizeHandle';

interface Submodule {
  id: string;
  title: string;
  status: string;
}

interface Task {
  id: string;
  title: string;
  color: string;
  submodules: Submodule[];
}

interface ExpandedPanelProps {
  fsmState: string;
  context: any;
  tasks: Task[];
  onAnchor: (taskId: string, submoduleId: string) => void;
  onUnanchor: () => void;
  onSubmoduleDone: (submoduleId: string) => void;
  onAddTask: (title: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddSubmodule: (taskId: string, title: string) => void;
  onDeleteSubmodule: (taskId: string, submoduleId: string) => void;
  sessionTimer: string;
  isPaused: boolean;
  onTogglePause: () => void;
  onOpenSettings: () => void;
}

function AddTaskBar({ onAdd }: { onAdd: (title: string) => void }) {
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setValue('');
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit();
  };

  return (
    <div className="add-task-bar">
      <input
        ref={inputRef}
        className="task-input"
        placeholder="＋ 添加新任务..."
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      <button className="add-btn" onClick={handleSubmit}>＋</button>
    </div>
  );
}

function AddSubmoduleRow({ taskId, onAdd }: { taskId: string; onAdd: (taskId: string, title: string) => void }) {
  const [value, setValue] = useState('');
  const [visible, setVisible] = useState(false);

  if (!visible) {
    return (
      <button className="add-sub-trigger" onClick={() => setVisible(true)}>
        ＋ 添加子项
      </button>
    );
  }

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    onAdd(taskId, trimmed);
    setValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit();
  };

  return (
    <div className="add-sub-row">
      <input
        className="task-input"
        placeholder="子项名称..."
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        autoFocus
      />
      <button className="add-btn small" onClick={handleSubmit}>＋</button>
      <button className="cancel-btn" onClick={() => setVisible(false)}>×</button>
    </div>
  );
}

export default function ExpandedPanel({
  fsmState, context, tasks,
  onAnchor, onUnanchor, onSubmoduleDone,
  onAddTask, onDeleteTask, onAddSubmodule, onDeleteSubmodule,
  sessionTimer, isPaused, onTogglePause, onOpenSettings,
}: ExpandedPanelProps) {
  return (
    <div className="expanded-panel">
      <div className="expanded-header" data-tauri-drag-region>
        <div className="drag-dots">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <circle cx="5" cy="4" r="1.5" fill="currentColor" />
            <circle cx="11" cy="4" r="1.5" fill="currentColor" />
            <circle cx="5" cy="8" r="1.5" fill="currentColor" />
            <circle cx="11" cy="8" r="1.5" fill="currentColor" />
            <circle cx="5" cy="12" r="1.5" fill="currentColor" />
            <circle cx="11" cy="12" r="1.5" fill="currentColor" />
          </svg>
        </div>
        <span className="drag-title">ADHDHolder</span>
        <span style={{ flex: 1 }} />
        <button className="window-btn gear-btn" onClick={(e) => { e.stopPropagation(); onOpenSettings(); }} title="设置">⚙</button>
      </div>

      <AddTaskBar onAdd={onAddTask} />

      <div className="task-columns">
        {tasks.map((task) => (
          <div key={task.id} className="task-column">
            <div className="task-header" style={{ color: task.color }}>
              <span className="task-header-text">{task.title}</span>
              <button
                className="delete-btn"
                onClick={(e) => { e.stopPropagation(); onDeleteTask(task.id); }}
                title="删除任务"
              >×</button>
            </div>

            {task.submodules.map((sub) => {
              const isActive = context.taskId === task.id && context.submoduleId === sub.id;
              const isDone = sub.status === 'done';
              return (
                <div
                  key={sub.id}
                  className={`submodule-item ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                >
                  <span
                    className="submodule-label"
                    onClick={() => { if (!isDone) onAnchor(task.id, sub.id); }}
                    onDoubleClick={() => { onSubmoduleDone(sub.id); }}
                  >
                    {sub.title}
                    {isDone && ' ✓'}
                  </span>
                  <button
                    className="delete-btn faint"
                    onClick={(e) => { e.stopPropagation(); onDeleteSubmodule(task.id, sub.id); }}
                    title="删除子项"
                  >×</button>
                </div>
              );
            })}

            <AddSubmoduleRow taskId={task.id} onAdd={onAddSubmodule} />
          </div>
        ))}
      </div>

      {context.taskId && (
        <div style={{ padding: '8px 12px', display: 'flex', gap: '8px', justifyContent: 'center' }}>
          <button
            className="reply-tag"
            onClick={onUnanchor}
            style={{ borderColor: 'rgba(229,115,115,0.3)', color: '#e57373' }}
          >
            取消航线
          </button>
        </div>
      )}

      {sessionTimer && (
        <div className="expanded-footer">
          <button
            className="pause-btn"
            onClick={(e) => { e.stopPropagation(); onTogglePause(); }}
            title={isPaused ? '继续计时' : '暂停计时'}
          >
            {isPaused ? '▶' : '⏸'}
          </button>
          <span className={`session-timer-expanded ${isPaused ? 'paused' : ''}`}>
            {sessionTimer}
          </span>
        </div>
      )}

      <ResizeHandle direction="South" />
      <ResizeHandle direction="SouthEast" />
    </div>
  );
}
