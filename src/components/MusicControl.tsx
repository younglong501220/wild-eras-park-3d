import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, ChevronDown, Music, Music2, VolumeX } from 'lucide-react';
import { backgroundMusic, MODE_ORDER, MUSIC_MODES, MUSIC_TRACKS } from '../game/backgroundMusic';

interface MusicControlProps {
  /** 音效是不是關著（全部靜音要一起看） */
  soundMuted: boolean;
  /** 手機版面：選單貼著上方面板左右兩邊展開 */
  compact?: boolean;
  /** 全部靜音：音樂和音效一起開或關 */
  onSetAllMuted: (muted: boolean) => void;
}

/** 頂部列的背景音樂選單：自動換歌、輪播、固定一首、無音樂、全部靜音、音量 */
export const MusicControl: React.FC<MusicControlProps> = ({ soundMuted, onSetAllMuted, compact }) => {
  const state = useSyncExternalStore(backgroundMusic.subscribe, backgroundMusic.getState);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const allMuted = state.muted && soundMuted;
  const off = state.muted || state.mode === 'off' || state.volume === 0;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('touchstart', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('touchstart', close);
    };
  }, [open]);

  const buttonLabel = allMuted ? '靜音' : state.mode === 'off' ? '無音樂' : MUSIC_TRACKS[state.track].label;

  return (
    <div className={`shrink-0 ${compact ? '' : 'relative'}`} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="背景音樂"
        aria-label="背景音樂選單"
        aria-expanded={open}
        className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
          off ? 'bg-white/5 border-white/15 text-slate-400' : 'bg-white/10 border-white/20 text-slate-100 hover:bg-white/20'
        }`}
      >
        {allMuted ? (
          <VolumeX className="w-3.5 h-3.5 text-rose-300" />
        ) : off ? (
          <Music className="w-3.5 h-3.5" />
        ) : (
          <Music2 className="w-3.5 h-3.5 text-amber-300" />
        )}
        <span>{buttonLabel}</span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <div className={`absolute top-full mt-2 ${compact ? 'left-2 right-2' : 'right-0 w-64'} max-h-[calc(100dvh-7rem)] overflow-y-auto custom-scroll rounded-xl bg-slate-950 border border-white/20 shadow-2xl p-3 z-50 flex flex-col gap-2`}>
          <div className="text-xs font-extrabold text-white">背景音樂</div>
          <div className="flex flex-col gap-1">
            {MODE_ORDER.map((mode) => {
              const active = state.mode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    backgroundMusic.setMode(mode);
                    if (mode !== 'off' && state.muted) onSetAllMuted(false);
                  }}
                  className={`flex items-start gap-2 px-2 py-1.5 rounded-lg border text-left cursor-pointer ${
                    active ? 'bg-amber-500/20 border-amber-400/60' : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span className="w-3.5 pt-0.5 shrink-0">
                    {active && <Check className="w-3.5 h-3.5 text-amber-300" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-100">{MUSIC_MODES[mode].label}</span>
                    <span className="block text-[10px] text-slate-400 truncate">{MUSIC_MODES[mode].hint}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-white/10">
            <span className="text-[11px] text-slate-300 shrink-0">音量</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              aria-label="調整背景音樂音量"
              value={state.muted ? 0 : state.volume}
              onChange={(e) => backgroundMusic.setVolume(Number(e.target.value))}
              className="flex-1 accent-amber-400 cursor-pointer"
            />
            <span className="w-8 text-right text-[11px] font-mono-num text-slate-200">{state.muted ? 0 : state.volume}%</span>
          </div>

          <button
            type="button"
            onClick={() => onSetAllMuted(!allMuted)}
            className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
              allMuted
                ? 'bg-rose-500/25 border-rose-400/60 text-rose-100'
                : 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
            }`}
          >
            <VolumeX className="w-3.5 h-3.5" />
            {allMuted ? '取消全部靜音' : '全部靜音（音樂和音效都關）'}
          </button>

          {!off && (
            <div className="text-[10px] text-slate-400">
              正在播：{MUSIC_TRACKS[state.track].label}・{MUSIC_TRACKS[state.track].title}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
