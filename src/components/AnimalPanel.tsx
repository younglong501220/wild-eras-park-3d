import React from 'react';
import { Coins, HandCoins, Sparkles, Utensils, X } from 'lucide-react';
import { ANIMAL_SPECIES, BIOME_CONFIGS } from '../game/animals/animalSpecies';
import { GameSnapshot } from '../game/types';
import { useLayoutKind } from '../hooks/useCompactLayout';

interface AnimalPanelProps {
  animalId: number | null;
  snapshot: GameSnapshot;
  onClose: () => void;
  onFeed: (animalId: number) => void;
  onPerform: (animalId: number) => void;
  onSell: (animalId: number) => void;
}

function barColor(v: number): string {
  if (v >= 70) return 'bg-emerald-400';
  if (v >= 40) return 'bg-amber-400';
  return 'bg-rose-500';
}

const StatBar: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div>
    <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
      <span>{label}</span>
      <span className="font-mono-num">{Math.round(value)}</span>
    </div>
    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
      <div className={`h-full ${barColor(value)}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  </div>
);

/** 點動物後出現的小卡：看狀態、餵食、表演、出售 */
export const AnimalPanel: React.FC<AnimalPanelProps> = ({
  animalId,
  snapshot,
  onClose,
  onFeed,
  onPerform,
  onSell,
}) => {
  // 手機直放：從下面滑出來蓋住建設選單；橫放：放右邊；電腦：左上
  const layout = useLayoutKind();
  if (animalId === null) return null;
  const animal = snapshot.animals.find((a) => a.id === animalId);
  if (!animal) return null;
  const cfg = ANIMAL_SPECIES[animal.kind];
  const biomeText = cfg.favoriteBiomes.map((b) => `${BIOME_CONFIGS[b].icon}${BIOME_CONFIGS[b].name}`).join('、');
  const crowded = animal.penTiles < animal.penNeed;
  const isBaby = animal.growth < 100;
  const canShow = !isBaby && animal.showCooldown <= 0 && animal.hunger >= 30;

  return (
    <div
      className={`fixed z-40 rounded-2xl bg-slate-950/95 border border-white/15 shadow-2xl p-3 text-slate-100 overflow-y-auto custom-scroll ${
        layout === 'portrait'
          ? 'left-2 right-2 bottom-2 max-h-[62dvh]'
          : layout === 'landscape'
            ? 'right-2 top-[3.2rem] bottom-2 w-[min(330px,46vw)]'
            : 'top-36 left-3 w-[min(330px,92vw)] max-h-[calc(100dvh-10rem)]'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <div className="text-3xl leading-none" aria-hidden>
          {cfg.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-extrabold text-sm truncate">
            {animal.name} <span className="text-slate-400 font-bold">{animal.gender}</span>
            {isBaby && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-pink-500/25 border border-pink-400/50 text-[10px] text-pink-100 align-middle">
                寶寶
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 truncate">
            {cfg.name} · {cfg.en}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
          aria-label="關閉"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-2.5 grid gap-1.5">
        <StatBar label="飽足" value={animal.hunger} />
        <StatBar label="快樂" value={animal.happiness} />
        <StatBar label="棲地合適度" value={animal.habitatScore} />
        {isBaby && (
          <div>
            <div className="flex justify-between text-[11px] text-pink-200 mb-0.5">
              <span>長大進度（餵牠長得更快）</span>
              <span className="font-mono-num">{Math.round(animal.growth)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-pink-400" style={{ width: `${animal.growth}%` }} />
            </div>
          </div>
        )}
      </div>

      {!isBaby && (animal.breedProgress > 0 || animal.breedHint) && (
        <div className="mt-2 rounded-xl bg-pink-500/10 border border-pink-400/25 px-2.5 py-1.5">
          {animal.breedProgress > 0 ? (
            <>
              <div className="flex justify-between text-[11px] text-pink-100 mb-0.5">
                <span>💕 快要有寶寶了</span>
                <span className="font-mono-num">{Math.round(animal.breedProgress)}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-pink-400" style={{ width: `${animal.breedProgress}%` }} />
              </div>
            </>
          ) : (
            <div className="text-[11px] text-pink-100">💕 {animal.breedHint}</div>
          )}
        </div>
      )}

      <div className="mt-2.5 text-[11px] text-slate-300 leading-relaxed space-y-1">
        <div>
          <span className="text-slate-400">喜歡的地形：</span>
          {biomeText}
        </div>
        <div className={crowded ? 'text-amber-300' : ''}>
          <span className="text-slate-400">活動空間：</span>
          {animal.penTiles} 格
          {animal.penMates > 1
            ? `，和其他 ${animal.penMates - 1} 隻共用，一共要 ${animal.penNeed} 格`
            : `，牠至少要 ${animal.penNeed} 格`}
          {crowded ? '（太擠了）' : ''}
        </div>
        {animal.habitatScore < 50 && (
          <div className="text-amber-300">
            棲地合適度＝圍欄裡有多少是牠喜歡的地形。用柵欄圍出一塊，再鋪上牠喜歡的地形就會變高。
          </div>
        )}
        {animal.climateNote && (
          <div className={animal.climateDelta < 0 ? 'text-amber-300' : 'text-emerald-300'}>
            <span className="text-slate-400">季節和天氣：</span>
            {animal.climateNote}（快樂 {animal.climateDelta > 0 ? '+' : ''}
            {animal.climateDelta}）
          </div>
        )}
        <div>
          <span className="text-slate-400">習性：</span>
          {cfg.habit}
        </div>
        <div className="flex items-center gap-1">
          <Coins className="w-3 h-3 text-yellow-300" />
          <span>
            已被觀賞 {animal.totalViews} 次，賺了 ${animal.totalRevenue.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onFeed(animal.id)}
          className="flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/50 text-xs font-bold cursor-pointer"
        >
          <Utensils className="w-3.5 h-3.5" />
          <span className="truncate">
            餵{cfg.diet.icon} ${cfg.diet.cost}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onPerform(animal.id)}
          disabled={!canShow}
          title={cfg.show.desc}
          className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl border text-xs font-bold ${
            canShow
              ? 'bg-fuchsia-500/25 hover:bg-fuchsia-500/40 border-fuchsia-400/50 cursor-pointer'
              : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="truncate">
            {isBaby
              ? '寶寶還不會演'
              : animal.showCooldown > 0
              ? `休息 ${animal.showCooldown} 秒`
              : animal.hunger < 30
                ? '太餓不想演'
                : `${cfg.show.icon} ${cfg.show.name}`}
          </span>
        </button>
      </div>
      <button
        type="button"
        onClick={() => {
          onSell(animal.id);
          onClose();
        }}
        className="mt-1.5 w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl bg-white/5 hover:bg-rose-500/25 border border-white/10 hover:border-rose-400/50 text-[11px] font-bold text-slate-300 cursor-pointer"
      >
        <HandCoins className="w-3.5 h-3.5" />
        送到別的動物園（退 ${Math.round(cfg.cost * 0.5)}）
      </button>
    </div>
  );
};
