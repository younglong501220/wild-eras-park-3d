import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Download,
  Eye,
  Images,
  LogOut,
  Trash2,
} from 'lucide-react';
import { GameSnapshot } from '../game/types';
import { getLayoutKind, useLayoutKind } from '../hooks/useCompactLayout';

export interface CapturedPhoto {
  id: number;
  dataUrl: string;
  clockLabel: string;
  weatherLabel: string;
}

interface FirstPersonOverlayProps {
  snapshot: GameSnapshot;
  photos: CapturedPhoto[];
  onExitFirstPerson: () => void;
  onCapturePhoto: () => void;
  onMoveStep: (forward: number, strafe: number) => void;
  /** 按住方向鍵一直走（手機用） */
  onMoveHold: (key: 'w' | 'a' | 's' | 'd', on: boolean) => void;
  onInteract: () => void;
  onDeletePhoto: (id: number) => void;
}

type MoveKey = 'w' | 'a' | 's' | 'd';
const MOVE_STEP: Record<MoveKey, [number, number]> = { w: [1, 0], s: [-1, 0], a: [0, -1], d: [0, 1] };

/** 方向鍵：點一下走一步，按住就一直走。 */
const MoveButton: React.FC<{
  moveKey: MoveKey;
  title: string;
  big: boolean;
  onMoveStep: (forward: number, strafe: number) => void;
  onMoveHold: (key: MoveKey, on: boolean) => void;
  children: React.ReactNode;
}> = ({ moveKey, title, big, onMoveStep, onMoveHold, children }) => {
  const downAt = React.useRef(0);
  const release = () => {
    if (!downAt.current) return;
    const quick = performance.now() - downAt.current < 220;
    downAt.current = 0;
    onMoveHold(moveKey, false);
    if (quick) onMoveStep(...MOVE_STEP[moveKey]);
  };
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
        downAt.current = performance.now();
        onMoveHold(moveKey, true);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // 鍵盤（Enter、空白鍵）按的時候走一步
        if (e.detail === 0) onMoveStep(...MOVE_STEP[moveKey]);
      }}
      className={`${big ? 'p-2.5' : 'p-1.5'} rounded-lg bg-white/10 hover:bg-white/20 active:bg-white/30 border border-white/15 text-slate-100 cursor-pointer touch-none select-none`}
    >
      {children}
    </button>
  );
};

export const FirstPersonOverlay: React.FC<FirstPersonOverlayProps> = ({
  snapshot,
  photos,
  onExitFirstPerson,
  onCapturePhoto,
  onMoveStep,
  onMoveHold,
  onInteract,
  onDeletePhoto,
}) => {
  const [flashActive, setFlashActive] = useState(false);
  // 手機直放、橫放：任務和相簿先收起來，按鈕靠兩邊
  const layout = useLayoutKind();
  const compact = layout !== 'wide';
  const [galleryOpen, setGalleryOpen] = useState(() => getLayoutKind() === 'wide');
  const [tasksOpen, setTasksOpen] = useState(() => getLayoutKind() === 'wide');
  const pv = snapshot.playerVisit;
  const moodIcon = pv.happy >= 85 ? '😆' : pv.happy >= 65 ? '😊' : pv.happy >= 45 ? '🙂' : '😐';

  const handleShutter = () => {
    setFlashActive(true);
    onCapturePhoto();
    window.setTimeout(() => setFlashActive(false), 180);
  };

  return (
    <>
      {/* Subtle Camera Flash Effect */}
      {flashActive && (
        <div className="fixed inset-0 z-40 bg-white/70 pointer-events-none transition-opacity duration-150" />
      )}

      {/* Minimalist Viewfinder Crosshair */}
      <div className="fixed inset-0 z-10 pointer-events-none flex items-center justify-center">
        <div className="w-6 h-6 border border-white/40 rounded-full flex items-center justify-center">
          <div className="w-1 h-1 bg-white/70 rounded-full" />
        </div>
      </div>

      {/* Top Visitor Mode Bar */}
      <header
        className={`fixed left-1/2 -translate-x-1/2 z-20 flex items-center rounded-2xl bg-slate-950/90 border border-white/15 shadow-2xl ${
          compact
            ? 'top-1.5 w-[calc(100vw-12px)] justify-between gap-2 px-2.5 py-1.5'
            : 'top-3 w-max max-w-[96vw] flex-wrap justify-center gap-x-4 gap-y-2 px-5 py-2.5'
        }`}
      >
        <div className={`flex items-center gap-2 min-w-0 ${compact ? '' : 'pr-3 border-r border-white/15'}`}>
          <Eye className={`w-4 h-4 text-sky-300 shrink-0 ${compact ? 'hidden' : ''}`} />
          <div className="flex flex-col">
            <span className="text-xs font-extrabold text-white whitespace-nowrap">
              🎟️ 我是遊客
            </span>
            <span className="text-[11px] text-slate-400 whitespace-nowrap">
              {compact ? '' : `${snapshot.parkName} · `}第 {snapshot.progress.parkDay} 天 {snapshot.clockLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5" title="你逛得開不開心">
            <span className={`text-slate-400 ${compact ? 'hidden' : ''}`}>我的心情</span>
            <span aria-hidden>{moodIcon}</span>
            <div className="w-12 h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div className="h-full rounded-full bg-pink-400 transition-all duration-300" style={{ width: `${pv.happy}%` }} />
            </div>
          </div>
          <div className={compact ? 'hidden' : 'block'}>
            <span className="text-slate-400 mr-1.5">在園遊客</span>
            <span className="font-bold font-mono-num text-slate-100">{snapshot.visitorCount} 人</span>
          </div>
          <div className={compact ? 'hidden' : 'block'}>
            <span className="text-slate-400 mr-1.5">滿意度</span>
            <span className="font-bold font-mono-num text-sky-300">{snapshot.satisfaction}%</span>
          </div>
        </div>

        <button
          onClick={onExitFirstPerson}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{compact ? '返回' : '返回俯瞰視角 (ESC)'}</span>
        </button>
      </header>

      {/* 遊園任務 */}
      {pv.active && (
        <aside
          className={`fixed z-20 w-60 max-w-[70vw] rounded-2xl bg-slate-950/90 border border-white/15 shadow-2xl text-slate-100 overflow-y-auto custom-scroll ${
            compact ? 'left-1.5 top-[6.4rem] max-h-[calc(100dvh-12rem)]' : 'left-3 top-24 max-h-[calc(100dvh-14rem)]'
          }`}
        >
          <button
            type="button"
            onClick={() => setTasksOpen((v) => !v)}
            className="w-full flex items-center gap-2 px-3 py-2 cursor-pointer"
            aria-expanded={tasksOpen}
          >
            <span className="text-xs font-extrabold flex-1 text-left">🎟️ 今天的遊園任務</span>
            <span className={`text-[11px] font-bold font-mono-num ${pv.done ? 'text-emerald-300' : 'text-amber-200'}`}>
              {pv.doneCount}/{pv.totalCount}
            </span>
            <span className="text-[10px] text-slate-400">{tasksOpen ? '收起' : '打開'}</span>
          </button>
          {tasksOpen && (
            <div className="px-3 pb-2.5 space-y-1">
              {pv.tasks.map((t) => {
                const ok = t.available && t.cur >= t.need;
                return (
                  <div
                    key={t.key}
                    className={`flex items-center gap-1.5 text-[11px] ${
                      !t.available ? 'text-slate-500' : ok ? 'text-emerald-200' : 'text-slate-200'
                    }`}
                  >
                    <span aria-hidden>{ok ? '✅' : t.icon}</span>
                    <span className={`flex-1 ${ok ? 'line-through decoration-emerald-400/60' : ''}`}>
                      {t.label}
                      {!t.available && <span className="text-[10px]">（{t.hint}）</span>}
                    </span>
                    {t.available && (
                      <span className="font-mono-num text-slate-400">
                        {t.cur}/{t.need}
                      </span>
                    )}
                  </div>
                );
              })}
              <p className="text-[10px] text-slate-400 leading-relaxed pt-1 border-t border-white/10">
                {pv.done
                  ? `🎉 全部完成！園區收到 $${pv.reward} 好評獎勵。明天可以再逛一次。`
                  : `走近動物、恐龍、商店、小丑或其他遊客，按 E 或下面的按鈕互動。全部完成，園區會收到 $${pv.reward} 好評獎勵。`}
              </p>
            </div>
          )}
        </aside>
      )}

      {/* 身邊可以互動的東西 */}
      {pv.nearby && (
        <div className={`fixed left-1/2 -translate-x-1/2 z-20 ${compact ? 'bottom-[5.5rem]' : 'bottom-32'}`}>
          <button
            type="button"
            onClick={onInteract}
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-pink-500 hover:bg-pink-400 border border-pink-200/70 text-white font-extrabold text-sm shadow-2xl cursor-pointer whitespace-nowrap"
          >
            <span aria-hidden>{pv.nearby.icon}</span>
            <span>{pv.nearby.label}</span>
            {!compact && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/25">E</span>}
          </button>
        </div>
      )}

      {/* Bottom Controls: Movement Pad + Camera Shutter */}
      <div
        className={`fixed z-20 flex items-end ${
          compact
            ? 'bottom-2 left-2 right-2 justify-between gap-2'
            : 'bottom-5 left-1/2 -translate-x-1/2 flex-wrap justify-center gap-4 max-w-[96vw]'
        }`}
      >
        {/* Walk Controls & Key Hint */}
        <div className={`flex items-center gap-3 rounded-2xl bg-slate-950/90 border border-white/15 shadow-2xl ${compact ? 'p-2' : 'px-4 py-2.5'}`}>
          <div className="grid grid-cols-3 gap-1">
            <div />
            <MoveButton moveKey="w" title="往前走 (W)" big={compact} onMoveStep={onMoveStep} onMoveHold={onMoveHold}>
              <ArrowUp className={compact ? 'w-5 h-5' : 'w-3.5 h-3.5'} />
            </MoveButton>
            <div />
            <MoveButton moveKey="a" title="向左走 (A)" big={compact} onMoveStep={onMoveStep} onMoveHold={onMoveHold}>
              <ArrowLeft className={compact ? 'w-5 h-5' : 'w-3.5 h-3.5'} />
            </MoveButton>
            <MoveButton moveKey="s" title="往後退 (S)" big={compact} onMoveStep={onMoveStep} onMoveHold={onMoveHold}>
              <ArrowDown className={compact ? 'w-5 h-5' : 'w-3.5 h-3.5'} />
            </MoveButton>
            <MoveButton moveKey="d" title="向右走 (D)" big={compact} onMoveStep={onMoveStep} onMoveHold={onMoveHold}>
              <ArrowRight className={compact ? 'w-5 h-5' : 'w-3.5 h-3.5'} />
            </MoveButton>
          </div>
          <div className={`text-[11px] text-slate-300 leading-relaxed ${compact ? 'hidden' : ''}`}>
            <div className="font-bold text-white">WASD / 方向鍵：穿梭步道（按住方向鍵一直走）</div>
            <div className="text-slate-400">左鍵拖曳畫面：自由環顧四周</div>
            <div className="text-slate-400">E：跟身邊的東西互動</div>
          </div>
        </div>

        {/* Prominent Camera Shutter Button */}
        <button
          onClick={handleShutter}
          className={`flex items-center gap-2 rounded-2xl bg-sky-500 hover:bg-sky-400 border border-sky-200/60 text-slate-950 font-extrabold text-sm shadow-2xl transition-colors cursor-pointer whitespace-nowrap ${
            compact ? 'px-4 py-3' : 'gap-2.5 px-5 py-3.5'
          }`}
        >
          <Camera className="w-5 h-5" />
          <span>{compact ? '拍照' : '拍照紀錄景色'}</span>
        </button>

        {/* Gallery Toggle Badge */}
        {photos.length > 0 && (
          <button
            onClick={() => setGalleryOpen((v) => !v)}
            className={`flex items-center gap-1.5 rounded-2xl bg-slate-950/90 hover:bg-slate-900 border border-white/15 text-slate-200 text-xs font-bold shadow-2xl cursor-pointer whitespace-nowrap ${
              compact ? 'px-3 py-3' : 'px-3.5 py-3.5'
            }`}
          >
            <Images className="w-4 h-4 text-amber-300" />
            <span className="font-mono-num">{compact ? photos.length : `相簿 (${photos.length})`}</span>
          </button>
        )}
      </div>

      {/* Captured Photos Strip */}
      {photos.length > 0 && galleryOpen && (
        <aside className={`fixed z-30 rounded-2xl ${compact ? 'right-2 bottom-[4.5rem] w-48 max-h-[calc(100dvh-9rem)]' : 'right-4 bottom-24 w-64 max-h-[55vh]'} bg-slate-950/95 border border-white/15 shadow-2xl p-3 flex flex-col gap-2.5 overflow-y-auto custom-scroll`}>
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-xs font-extrabold text-white">園區攝影相簿</span>
            <span className="text-[11px] font-mono-num text-slate-400">{photos.length} 張</span>
          </div>
          {photos.map((photo) => (
            <div
              key={photo.id}
              className="rounded-xl overflow-hidden border border-white/15 bg-slate-900 flex flex-col"
            >
              <img
                src={photo.dataUrl}
                alt={`園區照片 ${photo.clockLabel}`}
                className="w-full h-28 object-cover"
              />
              <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px]">
                <span className="text-slate-300 font-mono-num">
                  {photo.clockLabel} · {photo.weatherLabel}
                </span>
                <div className="flex items-center gap-1">
                  <a
                    href={photo.dataUrl}
                    download={`dino-park-${photo.id}.png`}
                    title="下載 PNG 照片"
                    className="p-1 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                  <button
                    onClick={() => onDeletePhoto(photo.id)}
                    title="刪除照片"
                    className="p-1 rounded bg-red-500/20 hover:bg-red-500/35 text-red-200 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </aside>
      )}
    </>
  );
};
