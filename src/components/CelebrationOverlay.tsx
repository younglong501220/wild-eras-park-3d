import React, { useMemo } from 'react';
import { Celebration } from '../game/types';

interface CelebrationOverlayProps {
  celebration: (Celebration & { id: number }) | null;
  onDone: () => void;
}

const CONFETTI_COLORS = ['#fbbf24', '#f472b6', '#34d399', '#60a5fa', '#f87171', '#a78bfa'];

/** 升級、拿到成就、寶寶出生時的慶祝畫面（點一下就關） */
export const CelebrationOverlay: React.FC<CelebrationOverlayProps> = ({ celebration, onDone }) => {
  const pieces = useMemo(() => {
    if (!celebration) return [];
    const count = celebration.tone === 'level' ? 46 : celebration.tone === 'achievement' ? 30 : 18;
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 0.6,
      dur: 1.8 + Math.random() * 1.4,
      rot: Math.random() * 360,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: 6 + Math.random() * 6,
    }));
  }, [celebration]);

  if (!celebration) return null;
  const toneClass =
    celebration.tone === 'level'
      ? 'from-amber-500/30 to-fuchsia-500/20 border-amber-300/60'
      : celebration.tone === 'achievement'
        ? 'from-sky-500/25 to-emerald-500/20 border-sky-300/50'
        : 'from-pink-500/25 to-rose-400/15 border-pink-300/50';
  const label =
    celebration.tone === 'level' ? '園區升級' : celebration.tone === 'achievement' ? '達成成就' : '新生命';

  return (
    <div
      className={`fixed inset-0 z-[45] ${celebration.tone === 'birth' ? 'pointer-events-none' : 'pointer-events-auto'}`}
      onClick={onDone}
      role="dialog"
      aria-label={celebration.title}
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {pieces.map((p) => (
          <span
            key={p.id}
            className="celebrate-confetti"
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 0.6,
              background: p.color,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.dur}s`,
              transform: `rotate(${p.rot}deg)`,
            }}
          />
        ))}
      </div>
      <div className="absolute left-1/2 top-[22%] -translate-x-1/2 celebrate-pop">
        <div
          className={`min-w-[min(320px,88vw)] max-w-[92vw] rounded-3xl border bg-gradient-to-br ${toneClass} bg-slate-950/90 px-6 py-4 text-center shadow-2xl`}
        >
          <div className="text-[11px] font-bold tracking-widest text-slate-300">{label}</div>
          <div className="text-5xl leading-tight my-1" aria-hidden>
            {celebration.icon}
          </div>
          <div className="text-lg font-extrabold text-white">{celebration.title}</div>
          <div className="text-xs text-slate-200 mt-1 leading-relaxed">{celebration.subtitle}</div>
          {celebration.tone !== 'birth' && <div className="text-[10px] text-slate-400 mt-2">點一下繼續</div>}
        </div>
      </div>
    </div>
  );
};
