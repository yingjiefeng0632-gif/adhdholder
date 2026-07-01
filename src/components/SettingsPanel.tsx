import React, { useCallback } from 'react';
import type { AudioConfig } from '../types';

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

interface Thresholds {
  thresholdActive: number;
  thresholdQuiet: number;
  thresholdStallLong: number;
}

interface SettingsPanelProps {
  thresholds: Thresholds;
  onChange: (t: Thresholds) => void;
  audioConfig: AudioConfig;
  onAudioChange: (cfg: AudioConfig) => void;
  onClose: () => void;
}

interface SliderItem {
  key: 'thresholdActive' | 'thresholdQuiet' | 'thresholdStallLong';
  label: string;
  desc: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderItem[] = [
  { key: 'thresholdActive', label: '安静模式', desc: '无操作多久后进入安静监听状态', min: 10, max: 120, step: 5 },
  { key: 'thresholdQuiet', label: '停滞提醒', desc: '无操作多久后弹出第一次提醒', min: 10, max: 600, step: 5 },
  { key: 'thresholdStallLong', label: '深度停滞', desc: '无操作多久后弹出「还在吗？」', min: 10, max: 1800, step: 5 },
];

function fmtTime(seconds: number): string {
  if (seconds >= 60) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s > 0 ? `${m}分${s}秒` : `${m}分钟`;
  }
  return `${seconds}秒`;
}

/** 单个音频选择器控件 */
function AudioSelector({
  label,
  desc,
  currentPath,
  onSelect,
  onReset,
}: {
  label: string;
  desc: string;
  currentPath: string;
  onSelect: () => void;
  onReset: () => void;
}) {
  const fileName = currentPath ? currentPath.split(/[\\/]/).pop() : null;
  return (
    <div className="setting-row">
      <div className="setting-label-row">
        <span className="setting-label">{label}</span>
      </div>
      <div className="setting-desc">{fileName ? `当前：${fileName}` : desc}</div>
      <div className="audio-btn-row">
        <button className="audio-action-btn" onClick={onSelect}>📂 浏览</button>
        {currentPath && <button className="audio-action-btn reset" onClick={onReset}>↩ 默认</button>}
      </div>
    </div>
  );
}

export default function SettingsPanel({ thresholds, onChange, audioConfig, onAudioChange, onClose }: SettingsPanelProps) {
  // ── 浏览 L1 提示音 ──
  const handleBrowseL1 = useCallback(async () => {
    if (!isTauri) return;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selectedPath = await open({
        multiple: false,
        title: '选择轻度走神提示音 (L1)',
        filters: [{ name: '音频文件', extensions: ['wav', 'mp3', 'ogg', 'flac', 'aac'] }],
      });
      if (selectedPath && typeof selectedPath === 'string') {
        onAudioChange({ ...audioConfig, pathL1: selectedPath });
      }
    } catch { /* 静默 */ }
  }, [audioConfig, onAudioChange]);

  const handleResetL1 = useCallback(() => {
    onAudioChange({ ...audioConfig, pathL1: '' });
  }, [audioConfig, onAudioChange]);

  // ── 浏览 L3 警报音 ──
  const handleBrowseL3 = useCallback(async () => {
    if (!isTauri) return;
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selectedPath = await open({
        multiple: false,
        title: '选择深度停滞警报音 (L3)',
        filters: [{ name: '音频文件', extensions: ['wav', 'mp3', 'ogg', 'flac', 'aac'] }],
      });
      if (selectedPath && typeof selectedPath === 'string') {
        onAudioChange({ ...audioConfig, pathL3: selectedPath });
      }
    } catch { /* 静默 */ }
  }, [audioConfig, onAudioChange]);

  const handleResetL3 = useCallback(() => {
    onAudioChange({ ...audioConfig, pathL3: '' });
  }, [audioConfig, onAudioChange]);

  return (
    <div className="settings-panel">
      <div className="settings-header">
        <span className="settings-title">设置</span>
        <button className="settings-close-btn" onClick={onClose}>×</button>
      </div>

      <div className="settings-body">
        {/* ── 时间阈值 ── */}
        <div className="settings-section-title">⏱ 时间阈值</div>
        {SLIDERS.map((item) => (
          <div key={item.key} className="setting-row">
            <div className="setting-label-row">
              <span className="setting-label">{item.label}</span>
              <span className="setting-value">{fmtTime(thresholds[item.key])}</span>
            </div>
            <div className="setting-desc">{item.desc}</div>
            <input
              className="setting-slider"
              type="range"
              min={item.min}
              max={item.max}
              step={item.step}
              value={thresholds[item.key]}
              onChange={(e) => onChange({ ...thresholds, [item.key]: Number(e.target.value) })}
            />
          </div>
        ))}

        {/* ── 双态提示音设置 ── */}
        <div className="settings-section-title" style={{ marginTop: 16 }}>🔊 双态提示音</div>

        <AudioSelector
          label="轻度走神 (L1)"
          desc="轻度提示音，不循环播放"
          currentPath={audioConfig.pathL1}
          onSelect={handleBrowseL1}
          onReset={handleResetL1}
        />

        <AudioSelector
          label="深度停滞 (L3)"
          desc="警报音，循环播放直到回复"
          currentPath={audioConfig.pathL3}
          onSelect={handleBrowseL3}
          onReset={handleResetL3}
        />

        {/* ── 音量 ── */}
        <div className="setting-row">
          <div className="setting-label-row">
            <span className="setting-label">音量</span>
            <span className="setting-value">{Math.round(audioConfig.volume * 100)}%</span>
          </div>
          <input
            className="setting-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(audioConfig.volume * 100)}
            onChange={(e) => onAudioChange({ ...audioConfig, volume: Number(e.target.value) / 100 })}
          />
        </div>
      </div>
    </div>
  );
}
