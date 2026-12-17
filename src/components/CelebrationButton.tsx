import React from 'react';
import { CELEBRATION_CONFIGS, CELEBRATION_MIN_VISITORS, CELEBRATION_SAT_BONUS, type CelebrationSnapshot } from '../game/celebration';

interface CelebrationButtonProps {
  celebration: CelebrationSnapshot;
  money: number;
  onStart: () => void;
}

function fmtSeconds(s: number) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}:${String(r).padStart(2, '0')}` : `${r} 秒`;
}

/** 遊客多的時候出現：白天放氣球和彩帶，黃昏和晚上放煙火 */
export const CelebrationButton: React.FC<CelebrationButtonProps> = ({ celebration, money, onStart }) => {
  const cfg = CELEBRATION_CONFIGS[celebration.kind];
  const boost =
    celebration.boostLeft > 0 && !celebration.active ? (
      <span className="px-2 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-[11px] font-bold text-emerald-200 whitespace-nowrap">
        🎉 滿意度 +{CELEBRATION_SAT_BONUS} · {fmtSeconds(celebration.boostLeft)}
      </span>
    ) : null;

  if (celebration.active) {
    return (
      <div className="pointer-events-auto flex items-center gap-2">
        <span className="px-3 py-1.5 rounded-full bg-fuchsia-500/25 border border-fuchsia-300/60 text-xs font-extrabold text-fuchsia-100 shadow-lg animate-pulse whitespace-nowrap">
          {cfg.icon} {cfg.name}進行中
        </span>
      </div>
    );
  }

  if (!celebration.crowdReady) {
    // 遊客還不夠多：一樣顯示，讓玩家知道還差幾位
    return (
      <div className="pointer-events-auto flex items-center gap-2">
        <span
          title={`園內遊客到 ${CELEBRATION_MIN_VISITORS} 位就能${cfg.button}（白天放氣球和彩帶，黃昏和晚上放煙火）`}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/85 border border-white/15 text-xs font-bold text-slate-300 shadow-lg whitespace-nowrap"
        >
          <span className="text-sm leading-none opacity-70">{cfg.icon}</span>
          {cfg.button}：遊客 {celebration.visitors}／{CELEBRATION_MIN_VISITORS} 位
        </span>
        {boost}
      </div>
    );
  }

  const waiting = celebration.cooldownLeft > 0;
  const poor = money < celebration.cost;
  return (
    <div className="pointer-events-auto flex items-center gap-2">
      <button
        type="button"
        onClick={onStart}
        disabled={waiting}
        title={
          waiting
            ? `${cfg.name}還在準備`
            : poor
              ? `資金不足，${cfg.name}要 $${celebration.cost.toLocaleString()}`
              : `花 $${celebration.cost.toLocaleString()} ${cfg.button}，遊客會更開心`
        }
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold shadow-lg whitespace-nowrap transition-colors ${
          waiting
            ? 'bg-slate-900/90 border-white/15 text-slate-400 cursor-default'
            : celebration.kind === 'fireworks'
              ? 'bg-indigo-600/90 hover:bg-indigo-500 border-indigo-300/70 text-white cursor-pointer'
              : 'bg-pink-500/90 hover:bg-pink-400 border-pink-200/70 text-white cursor-pointer'
        }`}
      >
        <span className="text-sm leading-none">{cfg.icon}</span>
        {waiting ? (
          <span>
            {cfg.name}準備中 · {fmtSeconds(celebration.cooldownLeft)}
          </span>
        ) : (
          <span>
            遊客好多！{cfg.button}
            <span className={`ml-1.5 font-mono-num ${poor ? 'text-rose-200' : 'text-yellow-200'}`}>
              ${celebration.cost.toLocaleString()}
            </span>
          </span>
        )}
      </button>
      {boost}
    </div>
  );
};
