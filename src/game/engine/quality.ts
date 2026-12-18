import type { ParkEngine } from '../ParkEngine';
import type { QualityLevel, QualityMode } from '../types';

const QUALITY_KEY = 'wild-eras-park-3d:quality';
const LEVEL_ORDER: QualityLevel[] = ['high', 'medium', 'low'];
/** 每量一次畫面順不順的時間（秒） */
const FPS_WINDOW = 3;
/** 每秒畫面少於這個數字算卡 */
const LOW_FPS = 28;

export const QUALITY_LABELS: Record<QualityLevel, string> = { high: '高', medium: '中', low: '低' };

export function loadQualityMode(): QualityMode {
  try {
    const v = localStorage.getItem(QUALITY_KEY);
    if (v === 'auto' || v === 'high' || v === 'medium' || v === 'low') return v;
  } catch {
    // 讀不到就用自動
  }
  return 'auto';
}

/** 自動模式一開始用的畫質：手機和平板先用中，電腦用高。 */
export function startingAutoLevel(): QualityLevel {
  if (typeof window === 'undefined') return 'high';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  return coarse || small ? 'medium' : 'high';
}

export interface QualityState {
  mode: QualityMode;
  level: QualityLevel;
  fpsTime: number;
  fpsFrames: number;
  lowStreak: number;
}

export function createQualityState(): QualityState {
  const mode = loadQualityMode();
  return { mode, level: mode === 'auto' ? startingAutoLevel() : mode, fpsTime: 0, fpsFrames: 0, lowStreak: 0 };
}

export const qualityMethods = {
  /** 依畫質設定解析度和影子。 */
  applyQualityLevel(this: ParkEngine): void {
    const level = this.quality.level;
    const dpr = window.devicePixelRatio || 1;
    let ratio: number;
    let shadows: boolean;
    let shadowSize: number;
    if (this.isSoftwareGl) {
      ratio = 1;
      shadows = false;
      shadowSize = 1024;
    } else if (level === 'high') {
      ratio = Math.min(dpr, 2);
      shadows = true;
      shadowSize = 2048;
    } else if (level === 'medium') {
      ratio = Math.min(dpr, 1.5);
      shadows = true;
      shadowSize = 1024;
    } else {
      ratio = 1;
      shadows = false;
      shadowSize = 1024;
    }
    this.renderer.setPixelRatio(ratio);
    this.onResize();
    this.renderer.shadowMap.enabled = shadows;
    this.sunLight.castShadow = shadows;
    if (this.sunLight.shadow.mapSize.width !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.weatherSystem?.setDensity?.(level === 'low' ? 0.5 : 1);
  },

  setQualityMode(this: ParkEngine, mode: QualityMode): void {
    this.quality.mode = mode;
    this.quality.level = mode === 'auto' ? startingAutoLevel() : mode;
    this.quality.lowStreak = 0;
    this.quality.fpsFrames = 0;
    this.quality.fpsTime = 0;
    try {
      localStorage.setItem(QUALITY_KEY, mode);
    } catch {
      // 存不了就只用這一次
    }
    this.applyQualityLevel();
    this.emitSnapshot();
  },

  /** 自動模式：連續兩次量到畫面太卡，就把畫質調低一級。 */
  updateAutoQuality(this: ParkEngine, realDt: number): void {
    const q = this.quality;
    if (q.mode !== 'auto' || this.isSoftwareGl) return;
    if (typeof document !== 'undefined' && document.hidden) {
      q.fpsTime = 0;
      q.fpsFrames = 0;
      return;
    }
    // 切回分頁之類的長停頓不算
    if (realDt > 0.5) return;
    q.fpsTime += realDt;
    q.fpsFrames += 1;
    if (q.fpsTime < FPS_WINDOW) return;
    const fps = q.fpsFrames / q.fpsTime;
    q.fpsTime = 0;
    q.fpsFrames = 0;
    if (fps >= LOW_FPS) {
      q.lowStreak = 0;
      return;
    }
    q.lowStreak += 1;
    if (q.lowStreak < 2) return;
    q.lowStreak = 0;
    const idx = LEVEL_ORDER.indexOf(q.level);
    if (idx >= LEVEL_ORDER.length - 1) return;
    q.level = LEVEL_ORDER[idx + 1];
    this.applyQualityLevel();
    this.callbacks.onToast(`畫面有點卡，已自動把畫質調成「${QUALITY_LABELS[q.level]}」`, 'info');
    this.emitSnapshot();
  },
};

export type QualityMethods = typeof qualityMethods;
