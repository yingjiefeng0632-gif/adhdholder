/** 双态音频配置 */
export interface AudioConfig {
  /** L1 (stallSuspected) 提示音路径，空字符串=默认 */
  pathL1: string;
  /** L3 (stallLong) 警报音路径，空字符串=默认 */
  pathL3: string;
  /** 音量 0.0-1.0 */
  volume: number;
}

/** 阈值配置 */
export interface Thresholds {
  thresholdActive: number;
  thresholdQuiet: number;
  thresholdStallLong: number;
}

/** 默认音频配置 */
export const DEFAULT_AUDIO: AudioConfig = {
  pathL1: '',
  pathL3: '',
  volume: 1.0,
};
