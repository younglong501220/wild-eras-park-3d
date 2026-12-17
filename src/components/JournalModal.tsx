import React, { useState } from 'react';
import { BookHeart, Crosshair, Trophy, X } from 'lucide-react';
import { DIARY_TAGS, PARK_LEVELS, SEASONS, SEASON_ORDER, SEASON_SECONDS } from '../game/progression';
import { GameSnapshot } from '../game/types';

type JournalTab = 'level' | 'achieve' | 'diary';

interface JournalModalProps {
  open: boolean;
  snapshot: GameSnapshot;
  onClose: () => void;
  onFocus: (gx: number, gz: number) => void;
}

const Bar: React.FC<{ cur: number; need: number; tone?: string }> = ({ cur, need, tone = 'bg-amber-400' }) => {
  const pct = need > 0 ? Math.max(0, Math.min(100, (cur / need) * 100)) : 100;
  return (
    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
      <div className={`h-full ${pct >= 100 ? 'bg-emerald-400' : tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
};

/** 園長手冊：園區等級、成就、動物日記 */
export const JournalModal: React.FC<JournalModalProps> = ({ open, snapshot, onClose, onFocus }) => {
  const [tab, setTab] = useState<JournalTab>('level');
  if (!open) return null;
  const p = snapshot.progress;
  const cur = PARK_LEVELS[p.level - 1];
  const next = PARK_LEVELS[p.level];
  const season = SEASONS[p.season];
  const seasonLeft = Math.max(0, SEASON_SECONDS - p.seasonElapsed);
  const nextSeason = SEASONS[SEASON_ORDER[(SEASON_ORDER.indexOf(p.season) + 1) % 4]];

  const tabs: { key: JournalTab; label: string }[] = [
    { key: 'level', label: '園區等級' },
    { key: 'achieve', label: `成就 ${p.achievementsDone}/${p.achievements.length}` },
    { key: 'diary', label: '動物日記' },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3" onClick={onClose}>
      <div
        className="w-[min(560px,96vw)] max-h-[88vh] flex flex-col rounded-2xl bg-slate-950/97 border border-white/15 shadow-2xl text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 pt-3 pb-2 border-b border-white/10">
          <BookHeart className="w-5 h-5 text-rose-300" />
          <div className="font-extrabold text-base flex-1">園長手冊</div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-1.5 px-3 pt-2.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`flex-1 px-2 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                tab === t.key
                  ? 'bg-amber-500/25 border-amber-400/60 text-amber-100'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 text-sm">
          {tab === 'level' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                <div className="text-[11px] text-slate-400">目前等級</div>
                <div className="text-lg font-extrabold text-amber-200">
                  {cur.icon} 第 {p.level} 級「{cur.name}」
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">{cur.unlockText}</div>
              </div>

              {next ? (
                <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                  <div className="font-bold text-sm">
                    下一級：{next.icon} {next.name}
                    <span className="text-[11px] text-yellow-300 font-bold ml-2">獎勵 ${next.reward.toLocaleString()}</span>
                  </div>
                  <div className="text-[11px] text-slate-300">{next.unlockText}</div>
                  {p.levelReqs.map((r) => (
                    <div key={r.label}>
                      <div className="flex justify-between text-[11px] text-slate-300 mb-0.5">
                        <span>{r.label}</span>
                        <span className="font-mono-num">
                          {Math.min(r.cur, r.need)} / {r.need}
                        </span>
                      </div>
                      <Bar cur={r.cur} need={r.need} />
                    </div>
                  ))}
                  <div className="text-[11px] text-slate-400">四個條件同時做到就會自動升級。</div>
                </div>
              ) : (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-3 text-xs text-emerald-200">
                  已經是最高等級了，恭喜！
                </div>
              )}

              <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-1">
                <div className="font-bold text-sm">
                  {season.icon} 現在是{season.name}，第 {p.parkDay} 天
                </div>
                <div className="text-[11px] text-slate-300">{season.hint}</div>
                <div className="text-[11px] text-slate-400">
                  再過 {Math.floor(seasonLeft / 60)} 分 {seasonLeft % 60} 秒進入{nextSeason.icon}
                  {nextSeason.name}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-white/5 border border-white/10 p-2">
                  <div className="text-[11px] text-slate-400">接待遊客</div>
                  <div className="font-extrabold font-mono-num">{p.served}</div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-2">
                  <div className="text-[11px] text-slate-400">動物寶寶</div>
                  <div className="font-extrabold font-mono-num">{p.babiesBorn}</div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-2">
                  <div className="text-[11px] text-slate-400">孵出恐龍</div>
                  <div className="font-extrabold font-mono-num">{p.eggsHatched}</div>
                </div>
              </div>

              {p.eggs.length > 0 && (
                <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2">
                  <div className="font-bold text-sm">🥚 正在孵的蛋</div>
                  {p.eggs.map((egg) => (
                    <div key={egg.id} className="flex items-center gap-2">
                      <span className="inline-block w-3 h-3 rounded-full" style={{ background: egg.hex }} />
                      <div className="flex-1">
                        <div className="text-[11px] text-slate-300">
                          {egg.name}蛋{egg.laid ? '（恐龍自己生的）' : ''} · 還要 {Math.max(0, egg.total - egg.elapsed)} 秒
                        </div>
                        <Bar cur={egg.elapsed} need={egg.total} tone="bg-sky-400" />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onFocus(egg.gx, egg.gz);
                          onClose();
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 cursor-pointer"
                        aria-label="看這顆蛋"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'achieve' && (
            <div className="grid gap-2">
              {p.achievements.map((a) => (
                <div
                  key={a.id}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 ${
                    a.done ? 'bg-amber-500/12 border-amber-400/40' : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className={`text-2xl leading-none ${a.done ? '' : 'grayscale opacity-50'}`} aria-hidden>
                    {a.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <span className={a.done ? 'text-amber-100' : 'text-slate-200'}>{a.name}</span>
                      {a.done && <Trophy className="w-3.5 h-3.5 text-amber-300" />}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {a.desc} · 獎勵 ${a.reward.toLocaleString()}
                    </div>
                    {!a.done && (
                      <div className="mt-1">
                        <Bar cur={a.cur} need={a.need} tone="bg-sky-400" />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'diary' && (
            <div className="space-y-1.5">
              {p.diary.length === 0 && (
                <div className="text-xs text-slate-400 py-6 text-center">
                  還沒有日記。動物搬進來、寶寶出生、恐龍蛋孵化、換季的時候都會記下來。
                </div>
              )}
              {[...p.diary].reverse().map((d) => (
                <div key={d.id} className="flex items-start gap-2 rounded-xl bg-white/5 border border-white/10 px-2.5 py-2">
                  <div className="text-base leading-none pt-0.5" aria-hidden>
                    {DIARY_TAGS[d.tag]?.icon ?? '📖'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] text-slate-400">
                      第 {d.day} 天 {d.clock} · {DIARY_TAGS[d.tag]?.label ?? ''}
                    </div>
                    <div className="text-xs text-slate-100 leading-relaxed">{d.text}</div>
                  </div>
                  {typeof d.gx === 'number' && typeof d.gz === 'number' && (
                    <button
                      type="button"
                      onClick={() => {
                        onFocus(d.gx!, d.gz!);
                        onClose();
                      }}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 cursor-pointer shrink-0"
                      aria-label="到這個地方看看"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
