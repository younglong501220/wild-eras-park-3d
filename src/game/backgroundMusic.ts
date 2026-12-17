// 背景音樂：四首原創曲目（主題、動物區、恐龍區、夜晚）。
// 播放方式：
//   自動（預設）：看大門和主街播主題曲，看動物區、恐龍區播各自的曲子，天黑後播夜晚的曲子
//   輪播：四首依序輪流播
//   固定一首：主題、動物區、恐龍區、夜晚任選一首一直播
//   無音樂：不播背景音樂（音效照常）
// 另外「全部靜音」由畫面上的音樂選單同時關掉音樂和音效。
// 設定（方式、開關、音量）會記在瀏覽器裡，下次開啟沿用。
// 瀏覽器不允許網頁自動播放聲音，所以要等玩家第一次點擊或按鍵後才開始播放。
// 音樂不跟著遊戲變速。

export type MusicTrackId = 'theme' | 'animal' | 'dino' | 'night';
/** auto＝依區域、cycle＝輪播、off＝無音樂；其他是固定播那一首 */
export type MusicMode = 'auto' | 'cycle' | 'off' | MusicTrackId;
/** 遊戲畫面目前在哪裡，由遊戲引擎每秒告訴音樂 */
export type MusicScene = 'gate' | 'animal' | 'dino';

export const MUSIC_TRACKS: Record<MusicTrackId, { label: string; title: string; src: string }> = {
  theme: { label: '主題', title: 'Where the Giants Roam', src: './music/theme-where-the-giants-roam.mp3' },
  animal: { label: '動物區', title: 'Sunlit Enclosure', src: './music/animal-sunlit-enclosure.mp3' },
  dino: { label: '恐龍區', title: 'Footsteps of the Colossus', src: './music/dino-footsteps-of-the-colossus.mp3' },
  night: { label: '夜晚', title: 'Midnight at the Primeval Gate', src: './music/night-midnight-at-the-primeval-gate.mp3' },
};
export const TRACK_ORDER: MusicTrackId[] = ['theme', 'animal', 'dino', 'night'];

export const MUSIC_MODES: Record<MusicMode, { label: string; hint: string }> = {
  auto: { label: '自動換歌', hint: '大門和主街播主題曲，動物區、恐龍區各一首，天黑播夜晚曲' },
  cycle: { label: '四首輪播', hint: '一首播完換下一首' },
  theme: { label: '只播主題', hint: MUSIC_TRACKS.theme.title },
  animal: { label: '只播動物區', hint: MUSIC_TRACKS.animal.title },
  dino: { label: '只播恐龍區', hint: MUSIC_TRACKS.dino.title },
  night: { label: '只播夜晚', hint: MUSIC_TRACKS.night.title },
  off: { label: '無音樂', hint: '不播背景音樂，音效照常' },
};
export const MODE_ORDER: MusicMode[] = ['auto', 'cycle', 'theme', 'animal', 'dino', 'night', 'off'];

function isFixedMode(mode: MusicMode): mode is MusicTrackId {
  return (TRACK_ORDER as string[]).includes(mode);
}

export interface MusicState {
  mode: MusicMode;
  /** 目前在播（或準備要播）的曲子 */
  track: MusicTrackId;
  muted: boolean;
  volume: number; // 0..100
  playing: boolean;
}

// 手機（特別是 iPhone／iPad 的 Safari）只有在手指「放開」時才算玩家同意出聲，
// 只聽 pointerdown（手指剛按下）會一直被拒絕，所以改成同時聽放開、點擊和按鍵。
const GESTURE_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'] as const;
function onNextGesture(fn: () => void) {
  const handler = () => {
    GESTURE_EVENTS.forEach((ev) => window.removeEventListener(ev, handler, true));
    fn();
  };
  GESTURE_EVENTS.forEach((ev) => window.addEventListener(ev, handler, true));
}
// iPhone 側邊的靜音開關會讓 Web Audio 沒有聲音；宣告這是「播放音樂」，靜音開關打開時也照常播放（Safari 16.4 起支援）
function preferPlaybackSession() {
  try {
    const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (s) s.type = 'playback';
  } catch {
    /* 不支援就略過 */
  }
}

const STORAGE_KEY = 'wild-eras-park-3d:bgm';
const DEFAULT_STATE: MusicState = { mode: 'auto', track: 'theme', muted: false, volume: 45, playing: false };
const FADE_MS = 600;
/** 換區域的曲子用比較慢的淡出淡入，聽起來才自然 */
const SCENE_FADE_MS = 1400;
/** 畫面停在新區域這麼多秒才換歌，避免拖動鏡頭時一直切換 */
const SCENE_SETTLE_SECONDS = 3;

function loadSettings(): MusicState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const s = JSON.parse(raw);
    // 舊版存的是西式／中式曲目，一律改成自動
    const mode: MusicMode = MODE_ORDER.includes(s.mode) ? s.mode : 'auto';
    const track: MusicTrackId = TRACK_ORDER.includes(s.track) ? s.track : 'theme';
    return {
      mode,
      track: isFixedMode(mode) ? mode : track,
      muted: !!s.muted,
      volume: typeof s.volume === 'number' ? Math.max(0, Math.min(100, s.volume)) : DEFAULT_STATE.volume,
      playing: false,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

class BackgroundMusic {
  private state: MusicState = loadSettings();
  private audio: HTMLAudioElement | null = null;
  private listeners = new Set<() => void>();
  private unlocked = false;
  private fadeTimer: number | null = null;
  private hiddenPause = false;
  // iPhone／iPad 的 Safari 不能用 audio.volume 調音量，所以把音樂接到 Web Audio 的音量節點上
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  /** 自動模式：畫面在哪、是不是晚上 */
  private scene: MusicScene = 'gate';
  private night = false;
  private pendingTrack: MusicTrackId | null = null;
  private pendingSince = 0;
  /** 每首曲子上次播到哪裡，回到那一區時接著播 */
  private resumeAt: Partial<Record<MusicTrackId, number>> = {};
  /** 正在淡出舊曲；淡出完換成 wantTrack */
  private switching = false;
  private wantTrack: MusicTrackId | null = null;
  private wantFromStart = false;
  private wantFadeMs = FADE_MS;

  constructor() {
    if (typeof window === 'undefined') return;
    preferPlaybackSession();
    onNextGesture(() => {
      if (this.unlocked) return;
      this.unlocked = true;
      this.sync();
    });
    // 切到別的分頁或把 App 縮到背景時暫停，回來再繼續
    document.addEventListener('visibilitychange', () => {
      if (!this.audio) return;
      if (document.hidden) {
        if (!this.audio.paused) {
          this.hiddenPause = true;
          this.audio.pause();
        }
      } else if (this.hiddenPause) {
        this.hiddenPause = false;
        this.sync();
      }
    });
  }

  // ---- 給 React 用的訂閱介面 ----
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getState = () => this.state;

  private set(patch: Partial<MusicState>) {
    this.state = { ...this.state, ...patch };
    try {
      const { mode, track, muted, volume } = this.state;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode, track, muted, volume }));
    } catch {
      // 無痕模式等情況存不了就算了
    }
    this.listeners.forEach((fn) => fn());
  }

  // ---- 操作 ----
  setMode(mode: MusicMode) {
    if (mode === this.state.mode) return;
    this.set({ mode });
    this.pendingTrack = null;
    if (this.audio) this.audio.loop = mode !== 'cycle';
    if (mode === 'off') {
      this.sync();
      return;
    }
    if (isFixedMode(mode)) this.switchTo(mode, FADE_MS);
    else if (mode === 'auto') this.switchTo(this.sceneTrack(), FADE_MS);
    else this.sync();
  }

  /** 全部靜音時用：直接設定音樂開或關 */
  setMuted(muted: boolean) {
    if (muted === this.state.muted) return;
    this.set({ muted });
    this.sync();
  }

  /** 跳到下一首（輪播模式用） */
  nextTrack() {
    const i = TRACK_ORDER.indexOf(this.state.track);
    this.switchTo(TRACK_ORDER[(i + 1) % TRACK_ORDER.length], FADE_MS, true);
  }

  toggleMuted() {
    this.set({ muted: !this.state.muted });
    this.sync();
  }

  setVolume(volume: number) {
    const v = Math.max(0, Math.min(100, Math.round(volume)));
    this.set({ volume: v, muted: v === 0 ? this.state.muted : false });
    if (this.audio && this.fadeTimer === null) this.setVol(this.targetVolume());
    this.sync();
  }

  /** 遊戲引擎每秒呼叫一次：畫面在哪一區、現在是不是晚上 */
  setScene(scene: MusicScene, night: boolean) {
    const nightChanged = night !== this.night;
    this.scene = scene;
    this.night = night;
    if (this.state.mode !== 'auto') return;
    const want = this.sceneTrack();
    if (want === this.state.track) {
      this.pendingTrack = null;
      return;
    }
    // 天黑、天亮馬上換；換區域要畫面停一下才換
    if (nightChanged || !this.state.playing) {
      this.pendingTrack = null;
      this.switchTo(want, SCENE_FADE_MS);
      return;
    }
    const now = performance.now() / 1000;
    if (this.pendingTrack !== want) {
      this.pendingTrack = want;
      this.pendingSince = now;
      return;
    }
    if (now - this.pendingSince >= SCENE_SETTLE_SECONDS) {
      this.pendingTrack = null;
      this.switchTo(want, SCENE_FADE_MS);
    }
  }

  // ---- 內部 ----
  private sceneTrack(): MusicTrackId {
    if (this.night) return 'night';
    if (this.scene === 'animal') return 'animal';
    if (this.scene === 'dino') return 'dino';
    return 'theme';
  }

  /** 換成另一首：舊曲淡出、記住播到哪，新曲淡入 */
  private switchTo(track: MusicTrackId, fadeMs: number, fromStart = false) {
    this.wantTrack = track;
    this.wantFromStart = fromStart;
    this.wantFadeMs = fadeMs;
    if (this.switching) return;
    if (track === this.state.track && !fromStart) {
      this.wantTrack = null;
      return;
    }
    const a = this.audio;
    if (a && !a.paused) {
      this.switching = true;
      this.fadeTo(0, fadeMs, () => {
        this.switching = false;
        this.applyWanted();
      });
    } else {
      this.applyWanted();
    }
  }

  private applyWanted() {
    const track = this.wantTrack;
    if (!track) return;
    this.wantTrack = null;
    this.rememberPosition();
    const sameTrack = track === this.state.track;
    this.set({ track });
    if (this.audio) {
      if (sameTrack && this.wantFromStart) this.audio.currentTime = 0;
      else this.loadTrack(this.wantFromStart);
    }
    this.sync(this.wantFadeMs);
  }

  private rememberPosition() {
    const a = this.audio;
    if (!a || !a.src) return;
    // 快播完就從頭開始
    const t = a.currentTime;
    const d = a.duration || 0;
    this.resumeAt[this.state.track] = d > 0 && t > d - 8 ? 0 : t;
  }

  private targetVolume() {
    return this.state.muted ? 0 : (this.state.volume / 100) * 0.9;
  }

  private getVol() {
    return this.gain ? this.gain.gain.value : this.audio?.volume ?? 0;
  }

  private setVol(v: number) {
    if (this.gain) this.gain.gain.value = v;
    else if (this.audio) this.audio.volume = v;
  }

  private connectWebAudio() {
    if (this.gain || !this.audio) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0;
      this.ctx.createMediaElementSource(this.audio).connect(this.gain);
      this.gain.connect(this.ctx.destination);
      this.audio.volume = 1;
    } catch {
      this.ctx = null;
      this.gain = null;
    }
  }

  private loadTrack(fromStart = false) {
    const src = MUSIC_TRACKS[this.state.track].src;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = 'auto';
      this.audio.addEventListener('play', () => this.set({ playing: true }));
      this.audio.addEventListener('pause', () => this.set({ playing: false }));
      // 輪播模式播完換下一首
      this.audio.addEventListener('ended', () => {
        if (this.state.mode === 'cycle') this.nextTrack();
      });
      if (this.unlocked) this.connectWebAudio();
    }
    this.audio.loop = this.state.mode !== 'cycle';
    if (!this.audio.src.endsWith(src.replace('./', '/'))) {
      this.audio.src = src;
      const at = fromStart ? 0 : this.resumeAt[this.state.track] ?? 0;
      if (at > 0) {
        const a = this.audio;
        const seek = () => {
          try {
            a.currentTime = at;
          } catch {
            /* 還不能跳就從頭播 */
          }
        };
        if (a.readyState >= 1) seek();
        else a.addEventListener('loadedmetadata', seek, { once: true });
      }
    }
  }

  /** 依目前設定決定要播放或暫停 */
  private sync(fadeMs = FADE_MS) {
    if (!this.unlocked || (typeof document !== 'undefined' && document.hidden)) return;
    if (this.switching) return;
    const shouldPlay = !this.state.muted && this.state.mode !== 'off' && this.state.volume > 0;
    if (!shouldPlay) {
      if (this.audio && !this.audio.paused) this.fadeTo(0, FADE_MS, () => this.audio?.pause());
      return;
    }
    this.loadTrack();
    this.connectWebAudio();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const a = this.audio!;
    if (a.paused) {
      this.setVol(0);
      a.play().then(
        () => this.fadeTo(this.targetVolume(), fadeMs),
        () => {
          // 播放失敗（例如瀏覽器仍未允許），等下一次點擊再試
          this.unlocked = false;
          onNextGesture(() => {
            this.unlocked = true;
            this.sync();
          });
        },
      );
    } else {
      this.fadeTo(this.targetVolume(), fadeMs);
    }
  }

  private fadeTo(target: number, ms: number, done?: () => void) {
    const a = this.audio;
    if (!a) {
      done?.();
      return;
    }
    if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
    const start = this.getVol();
    const t0 = performance.now();
    this.fadeTimer = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      this.setVol(Math.max(0, Math.min(1, start + (target - start) * k)));
      if (k >= 1) {
        window.clearInterval(this.fadeTimer!);
        this.fadeTimer = null;
        done?.();
      }
    }, 30);
  }
}

export const backgroundMusic = new BackgroundMusic();

// 網址加 ?debug 時掛到 window，方便測試
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug')) {
  (window as unknown as { __bgm?: BackgroundMusic }).__bgm = backgroundMusic;
}
