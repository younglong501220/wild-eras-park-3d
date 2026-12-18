import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Gauge } from 'lucide-react';
import type { QualityMode, QualitySnapshot } from '../game/types';

interface QualityControlProps {
  quality: QualitySnapshot;
  onSetQuality: (mode: QualityMode) => void;
  /** 手機版面：選單貼著上方面板左右兩邊展開 */
  compact?: boolean;
}

const LEVEL_LABEL = { high: '高', medium: '中', low: '低' } as const;

const OPTIONS: { mode: QualityMode; label: string; hint: string }[] = [
  { mode: 'auto', label: '自動', hint: '先用適合這台裝置的畫質，太卡會自己調低' },
  { mode: 'high', label: '高', hint: '最清楚、有影子，適合電腦' },
  { mode: 'medium', label: '中', hint: '清楚度和順暢度平衡，適合多數手機' },
  { mode: 'low', label: '低（省電）', hint: '沒有影子、雨和霧少一點，最順也最省電' },
];

/** 畫質設定：自動、高、中、低。 */
export const QualityControl: React.FC<QualityControlProps> = ({ quality, onSetQuality, compact }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handle = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', handle);
    return () => window.removeEventListener('pointerdown', handle);
  }, [open]);

  const label = quality.mode === 'auto' ? `自動・${LEVEL_LABEL[quality.level]}` : LEVEL_LABEL[quality.level];

  return (
    <div className={compact ? '' : 'relative'} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="畫質設定"
        aria-label="畫質設定"
        aria-expanded={open}
        className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-slate-100 text-xs font-bold whitespace-nowrap cursor-pointer"
      >
        <Gauge className="w-3.5 h-3.5 text-lime-300" />
        <span>
          <span className={compact ? '' : 'hidden xl:inline'}>畫質 </span>
          {label}
        </span>
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 rounded-xl bg-slate-950 border border-white/20 shadow-2xl p-3 z-50 flex flex-col gap-1.5 max-h-[calc(100dvh-7rem)] overflow-y-auto custom-scroll ${
            compact ? 'left-2 right-2' : 'right-0 w-64'
          }`}
        >
          <div className="text-xs font-extrabold text-white">畫質</div>
          {OPTIONS.map((opt) => {
            const active = quality.mode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => {
                  onSetQuality(opt.mode);
                  setOpen(false);
                }}
                className={`flex items-start gap-2 px-2 py-1.5 rounded-lg border text-left cursor-pointer ${
                  active ? 'bg-lime-500/20 border-lime-400/60' : 'bg-white/5 border-white/10 hover:bg-white/10'
                }`}
              >
                <span className="w-3.5 pt-0.5 shrink-0">{active && <Check className="w-3.5 h-3.5 text-lime-300" />}</span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-100">{opt.label}</span>
                  <span className="block text-[10px] text-slate-400">{opt.hint}</span>
                </span>
              </button>
            );
          })}
          <p className="text-[10px] text-slate-400 pt-1 border-t border-white/10">
            現在用的是「{LEVEL_LABEL[quality.level]}」。手機發燙或很卡時，可以選「低」。
          </p>
        </div>
      )}
    </div>
  );
};
