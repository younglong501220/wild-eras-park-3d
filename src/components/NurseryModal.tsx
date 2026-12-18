import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Crosshair, Egg, Utensils, X } from 'lucide-react';
import { DINO_SPECIES } from '../game/config';
import { createDinosaur } from '../game/dinosaurFactory';
import {
  DINO_GROW_DAYS_MAX,
  DINO_GROW_DAYS_MIN,
  DINO_STAGES,
  EGG_STAGES,
  dinoSizeScale,
  formatGameTime,
  getDinoStageIndex,
  getEggStageIndex,
  secondsToGrowth,
  setPreviewLook,
} from '../game/dinoLook';
import { DIARY_TAGS, EGG_HATCH_DAYS_MAX, EGG_HATCH_DAYS_MIN, SEASONS } from '../game/progression';
import { EggSnapshot, GameSnapshot } from '../game/types';

interface NurseryModalProps {
  open: boolean;
  snapshot: GameSnapshot;
  onClose: () => void;
  onFocus: (gx: number, gz: number) => void;
  onFeedDino: (dinoId: number) => void;
  onSetHatchDays: (days: number) => void;
  onSetGrowDays: (days: number) => void;
}

interface PreviewTarget {
  type: number;
  growth: number;
  seed: number;
  /** 正在看的是哪一隻寶寶（沒有就是看品種） */
  dinoId: number | null;
}

function formatDayLength(sec: number): string {
  if (sec < 60) return `${Math.round(sec)} 秒`;
  const m = Math.round(sec / 60);
  return m >= 60 && m % 60 === 0 ? `${m / 60} 小時` : `${m} 分鐘`;
}

const Bar: React.FC<{ pct: number; tone: string }> = ({ pct, tone }) => (
  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
    <div className={`h-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </div>
);

/** 小小的步驟條：已經過的、現在的、還沒到的 */
const Stepper: React.FC<{ steps: { icon: string; name: string }[]; current: number; tone: string }> = ({
  steps,
  current,
  tone,
}) => (
  <div className="flex items-center gap-0.5 flex-wrap">
    {steps.map((st, i) => (
      <React.Fragment key={st.name}>
        {i > 0 && <span className={`text-[10px] ${i <= current ? 'text-slate-300' : 'text-slate-600'}`}>›</span>}
        <span
          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap border ${
            i === current
              ? tone
              : i < current
                ? 'bg-white/10 border-white/15 text-slate-200'
                : 'bg-transparent border-white/5 text-slate-500'
          }`}
        >
          {st.icon} {st.name}
        </span>
      </React.Fragment>
    ))}
  </div>
);

/** 蛋的小圖：越接近破殼，裂縫越多、蛋越會搖 */
const EggPicture: React.FC<{ egg: EggSnapshot; stage: number }> = ({ egg, stage }) => {
  const anim =
    stage >= 3 ? 'nursery-egg-wobble 0.45s ease-in-out infinite' : stage >= 2 ? 'nursery-egg-wobble 1.1s ease-in-out infinite' : 'none';
  return (
    <svg viewBox="0 0 60 70" className="w-12 h-14 shrink-0" style={{ animation: anim, transformOrigin: '50% 90%' }}>
      <ellipse cx="30" cy="64" rx="22" ry="5" fill="#8b6b3d" opacity="0.8" />
      <ellipse cx="30" cy="38" rx="19" ry="25" fill="#fff4e0" />
      <ellipse cx="30" cy="38" rx="19" ry="25" fill={egg.hex} opacity="0.35" />
      <circle cx="22" cy="30" r="3.2" fill={egg.hex} opacity="0.8" />
      <circle cx="36" cy="45" r="4" fill={egg.hex} opacity="0.8" />
      <circle cx="35" cy="24" r="2.4" fill={egg.hex} opacity="0.8" />
      {stage >= 1 && (
        <g opacity={0.5 + 0.2 * Math.sin(Date.now() / 300)}>
          <path d="M30 41 l-3 -3 a2 2 0 0 1 3 -2.5 a2 2 0 0 1 3 2.5 z" fill="#f43f5e" />
        </g>
      )}
      {stage >= 2 && <path d="M14 36 l5 -3 l3 4 l4 -4" stroke="#3b2a1a" strokeWidth="1.6" fill="none" />}
      {stage >= 3 && (
        <>
          <path d="M33 22 l4 4 l3 -3 l5 4" stroke="#3b2a1a" strokeWidth="1.6" fill="none" />
          <path d="M20 50 l4 -3 l3 3 l4 -2" stroke="#3b2a1a" strokeWidth="1.6" fill="none" />
        </>
      )}
    </svg>
  );
};

/** 恐龍育嬰室：看蛋孵化的過程、恐龍寶寶長大的過程，以及每個階段長什麼樣子 */
export const NurseryModal: React.FC<NurseryModalProps> = ({
  open,
  snapshot,
  onClose,
  onFocus,
  onFeedDino,
  onSetHatchDays,
  onSetGrowDays,
}) => {
  const dayLen = snapshot.dayCycleDuration;
  const hatchDays = snapshot.progress.hatchDays ?? 2;
  const growDays = snapshot.progress.growDays ?? 6;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<THREE.Group | null>(null);
  const [preview, setPreview] = useState<PreviewTarget | null>(null);

  const eggs = snapshot.progress.eggs;
  const babies = useMemo(
    () => snapshot.dinosaurs.filter((d) => d.growth < 100).sort((a, b) => b.growth - a.growth),
    [snapshot.dinosaurs]
  );
  const hatchMult = SEASONS[snapshot.progress.season]?.hatchMult ?? 1;
  const seasonName = SEASONS[snapshot.progress.season]?.name ?? '';
  const records = snapshot.progress.diary
    .filter((d) => d.tag === 'egg' || d.tag === 'hatch' || (d.tag === 'grow' && d.text.includes('龍')))
    .slice(0, 12);

  // 預設看哪一隻：第一隻寶寶 → 第一顆蛋的品種 → 暴龍
  const fallback: PreviewTarget = babies[0]
    ? { type: babies[0].type, growth: babies[0].growth, seed: babies[0].id, dinoId: babies[0].id }
    : { type: eggs[0]?.type ?? 1, growth: DINO_STAGES[0].preview, seed: 7, dinoId: null };
  const target = preview ?? fallback;
  // 看的是某一隻寶寶時，成長度跟著遊戲更新
  const liveBaby = target.dinoId !== null ? snapshot.dinosaurs.find((d) => d.id === target.dinoId) : undefined;
  const shownGrowth = liveBaby && target.growth === -1 ? liveBaby.growth : target.growth;
  const previewGrowth = target.dinoId !== null && target.growth === -1 ? (liveBaby?.growth ?? 100) : shownGrowth;

  useEffect(() => {
    if (!open) setPreview(null);
  }, [open]);

  // 3D 預覽（換品種或換一隻時重建）
  useEffect(() => {
    if (!open || !stageRef.current) return;
    const container = stageRef.current;
    const w = Math.max(container.clientWidth, 260);
    const h = Math.max(container.clientHeight, 220);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 50);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const key = new THREE.DirectionalLight(0xfffbeb, 1.2);
    key.position.set(4, 6, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xf9a8d4, 0.5);
    rim.position.set(-4, 3, -4);
    scene.add(rim);
    const nest = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.5, 0.2, 28),
      new THREE.MeshStandardMaterial({ color: 0xc9a25a, roughness: 1 })
    );
    nest.position.y = -0.1;
    scene.add(nest);

    const root = createDinosaur(target.type);
    rootRef.current = root;
    scene.add(root);

    let rotY = 0.6;
    let dragging = false;
    let prevX = 0;
    const dom = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      prevX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      rotY += (e.clientX - prevX) * 0.012;
      prevX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let frame = 0;
    let last = performance.now();
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!dragging) rotY += dt * 0.5;
      root.rotation.y = rotY;
      const mixer = root.userData.mixer as THREE.AnimationMixer | undefined;
      mixer?.update(dt);
      // 寶寶比較小，鏡頭跟著靠近一點，但還是看得出大小差別
      const s = root.scale.x;
      const dist = 0.55 + 0.45 * s;
      camera.position.set(2.7 * dist, 0.6 + 1.5 * dist, 3.5 * dist);
      camera.lookAt(0, 0.85 * s, 0);
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(frame);
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      rootRef.current = null;
      renderer.dispose();
    };
  }, [open, target.type, target.seed]);

  // 成長度改變時只換外型和大小
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.scale.setScalar(dinoSizeScale(previewGrowth));
    setPreviewLook(root, previewGrowth, target.seed);
  }, [previewGrowth, target.seed, target.type, open]);

  if (!open) return null;

  const cfg = DINO_SPECIES[target.type] ?? DINO_SPECIES[1];
  const stageIdx = getDinoStageIndex(previewGrowth);
  const stage = DINO_STAGES[stageIdx];
  const species = Object.values(DINO_SPECIES);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3" onClick={onClose}>
      <style>{`@keyframes nursery-egg-wobble { 0%,100% { transform: rotate(-6deg); } 50% { transform: rotate(6deg); } }`}</style>
      <div
        className="w-[min(960px,96vw)] max-h-[90vh] flex flex-col rounded-2xl bg-slate-950/97 border border-white/15 shadow-2xl text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 pt-3 pb-2 border-b border-white/10">
          <Egg className="w-5 h-5 text-amber-300" />
          <div className="flex-1">
            <div className="font-extrabold text-base">恐龍育嬰室</div>
            <div className="text-[11px] text-slate-400">看恐龍蛋怎麼孵化、恐龍寶寶怎麼長大，還有每個階段長什麼樣子</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          {/* 左邊：3D 外型 */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="font-bold text-sm flex-1">
                {target.dinoId !== null ? `${cfg.name}寶寶 #${target.dinoId}` : `${cfg.name}的成長過程`}
              </div>
              <select
                value={target.type}
                onChange={(e) =>
                  setPreview({ type: Number(e.target.value), growth: DINO_STAGES[0].preview, seed: 7, dinoId: null })
                }
                className="bg-slate-900 border border-white/15 rounded-lg text-xs px-2 py-1 cursor-pointer"
                aria-label="選恐龍品種"
              >
                {species.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div ref={stageRef} className="h-[240px] sm:h-[280px] rounded-lg bg-gradient-to-b from-sky-900/40 to-amber-900/30 cursor-grab" />
            <div className="text-xs">
              <span className="font-bold text-amber-200">
                {stage.icon} {stage.name}
              </span>
              <span className="text-slate-400">　身高大約是成年的 {Math.round(dinoSizeScale(previewGrowth) * 100)}%</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed min-h-[2.5em]">{stage.desc}</p>
            <div className="text-[11px] text-slate-400">點下面的階段，看看那時候長什麼樣子：</div>
            <div className="flex flex-wrap gap-1">
              {target.dinoId !== null && liveBaby && (
                <button
                  type="button"
                  onClick={() => setPreview({ ...target, growth: -1 })}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    target.growth === -1
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  ⭐ 現在的樣子
                </button>
              )}
              {DINO_STAGES.map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setPreview({ ...target, growth: st.preview })}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    target.growth !== -1 && getDinoStageIndex(target.growth) === DINO_STAGES.indexOf(st)
                      ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {st.icon} {st.name}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-500">可以左右拖曳轉動。每一隻恐龍的顏色都有一點不一樣。</p>
          </div>

          {/* 右邊：蛋、寶寶、紀錄 */}
          <div className="flex flex-col gap-3 min-w-0">
            <section className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
              <div className="font-bold text-sm">⏳ 要幾天（遊戲裡的天）</div>
              <label className="block text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span>🥚 恐龍蛋孵化</span>
                  <span className="font-bold text-amber-200">{hatchDays} 天</span>
                </div>
                <input
                  type="range"
                  min={EGG_HATCH_DAYS_MIN}
                  max={EGG_HATCH_DAYS_MAX}
                  step={1}
                  value={hatchDays}
                  onChange={(e) => onSetHatchDays(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                  aria-label="恐龍蛋孵化要幾天"
                />
              </label>
              <label className="block text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span>🦕 小恐龍長成大恐龍</span>
                  <span className="font-bold text-emerald-200">{growDays} 天</span>
                </div>
                <input
                  type="range"
                  min={DINO_GROW_DAYS_MIN}
                  max={DINO_GROW_DAYS_MAX}
                  step={1}
                  value={growDays}
                  onChange={(e) => onSetGrowDays(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                  aria-label="小恐龍長大要幾天"
                />
              </label>
              <p className="text-[10px] text-slate-400 leading-relaxed">
                遊戲裡的 1 天現在是真實的 {formatDayLength(dayLen)}（上方時間按鈕可以調整）。改了天數，正在孵的蛋和正在長大的寶寶也會照新的天數算，已經孵到幾成、長到幾成不變。
              </p>
            </section>
            <section className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
              <div className="font-bold text-sm">🥚 孵蛋中（{eggs.length} 顆）</div>
              {eggs.length === 0 && (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  現在沒有蛋。可以在下方「恐龍培育」選「恐龍蛋」買一顆放進恐龍區，或讓兩隻吃飽的同種成年恐龍自己生蛋。
                </p>
              )}
              {eggs.map((egg) => {
                const p = egg.total > 0 ? egg.elapsed / egg.total : 0;
                const idx = getEggStageIndex(p);
                const left = Math.max(0, egg.total - egg.elapsed) / hatchMult;
                return (
                  <div key={egg.id} className="flex gap-2.5 items-start rounded-lg bg-black/20 border border-white/5 p-2">
                    <EggPicture egg={egg} stage={idx} />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="text-xs font-bold">
                        {egg.name}蛋{egg.laid ? '（恐龍自己生的）' : ''}
                      </div>
                      <Stepper steps={EGG_STAGES} current={idx} tone="bg-sky-500/25 border-sky-400 text-sky-100" />
                      <div className="text-[11px] text-slate-300">{EGG_STAGES[idx].desc}</div>
                      <Bar pct={p * 100} tone="bg-sky-400" />
                      <div className="text-[10px] text-slate-400">
                        孵化 {Math.floor(p * 100)}%，大約還要 {formatGameTime(left, dayLen)}
                        {hatchMult !== 1 && `（${seasonName}孵得比較${hatchMult > 1 ? '快' : '慢'}）`}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPreview({ type: egg.type, growth: DINO_STAGES[0].preview, seed: egg.id, dinoId: null })
                        }
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        看寶寶樣子
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onFocus(egg.gx, egg.gz);
                          onClose();
                        }}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[10px] font-bold cursor-pointer flex items-center gap-1 justify-center"
                      >
                        <Crosshair className="w-3 h-3" /> 去看
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
              <div className="font-bold text-sm">🍼 恐龍寶寶（{babies.length} 隻）</div>
              {babies.length === 0 && (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  還沒有恐龍寶寶。蛋孵出來以後，寶寶會出現在這裡，可以看牠一步一步長大。
                </p>
              )}
              {babies.map((d) => {
                const idx = getDinoStageIndex(d.growth);
                const next = DINO_STAGES[idx + 1];
                const fromPct = DINO_STAGES[idx].from;
                const toPct = next ? next.from : 100;
                const stagePct = ((d.growth - fromPct) / Math.max(1, toPct - fromPct)) * 100;
                const selected = target.dinoId === d.id;
                return (
                  <div
                    key={d.id}
                    className={`rounded-lg border p-2 space-y-1 ${
                      selected ? 'bg-emerald-500/10 border-emerald-400/40' : 'bg-black/20 border-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded-full" style={{ background: d.hex }} />
                      <div className="text-xs font-bold flex-1 min-w-0 truncate">
                        {d.name}寶寶 #{d.id}
                        <span className="text-slate-400 font-normal">
                          {d.bornDay ? `　第 ${d.bornDay} 天破殼` : ''}　成長 {d.growth}%
                        </span>
                      </div>
                    </div>
                    <Stepper steps={DINO_STAGES} current={idx} tone="bg-emerald-500/25 border-emerald-400 text-emerald-100" />
                    <Bar pct={stagePct} tone="bg-emerald-400" />
                    <div className="text-[10px] text-slate-400">
                      {next
                        ? `大約再 ${formatGameTime(secondsToGrowth(d.growth, next.from, growDays, dayLen), dayLen)}進入「${next.name}」，餵一次會快大約半天`
                        : '已經成年'}
                      ・飽足 {d.satiety}%
                    </div>
                    <div className="flex gap-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setPreview({ type: d.type, growth: -1, seed: d.id, dinoId: d.id })}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[10px] font-bold cursor-pointer"
                      >
                        看外型
                      </button>
                      <button
                        type="button"
                        onClick={() => onFeedDino(d.id)}
                        className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Utensils className="w-3 h-3" /> 餵食
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onFocus(d.gx, d.gz);
                          onClose();
                        }}
                        className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[10px] font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Crosshair className="w-3 h-3" /> 去看
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>

            <section className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1.5">
              <div className="font-bold text-sm">📖 成長紀錄</div>
              {records.length === 0 && <p className="text-[11px] text-slate-400">還沒有紀錄。</p>}
              {records.map((r) => (
                <div key={r.id} className="text-[11px] text-slate-300 flex gap-2">
                  <span className="text-slate-500 whitespace-nowrap">
                    第 {r.day} 天 {r.clock}
                  </span>
                  <span className="min-w-0">
                    {DIARY_TAGS[r.tag].icon} {r.text}
                  </span>
                </div>
              ))}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
