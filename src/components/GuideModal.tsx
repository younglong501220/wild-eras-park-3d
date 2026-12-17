import React, { useState } from 'react';
import { HelpCircle, X } from 'lucide-react';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

type GuideTab = 'start' | 'controls' | 'animals' | 'dinos' | 'visitors' | 'events';

const TABS: { key: GuideTab; label: string }[] = [
  { key: 'start', label: '怎麼開始' },
  { key: 'controls', label: '操作' },
  { key: 'animals', label: '動物區' },
  { key: 'dinos', label: '恐龍區' },
  { key: 'visitors', label: '遊客與員工' },
  { key: 'events', label: '天氣、季節、慶祝' },
];

const Item: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
    <div className="text-xs font-extrabold text-amber-200 mb-1">{title}</div>
    <div className="text-[12px] leading-relaxed text-slate-200">{children}</div>
  </div>
);

const CONTENT: Record<GuideTab, React.ReactNode> = {
  start: (
    <>
      <Item title="目標">
        蓋一座有動物區（左邊）和恐龍區（右邊）的樂園，中間是主街和大門。吸引遊客、讓他們開心，賺錢買地、研究、升等級。
      </Item>
      <Item title="第一步：圍出獸欄">
        底部選單選「高壓柵欄」，在空地上點出一圈圍起來。動物和恐龍都要放在圍好的欄裡。
      </Item>
      <Item title="第二步：放動物或恐龍">
        動物放左邊，先用「動物區地形」鋪上牠喜歡的地形（草原、樹林、冰原、水池）。恐龍放右邊，也可以買恐龍蛋自己孵。
      </Item>
      <Item title="第三步：蓋商店和公共設施">
        飲料、熱狗、冰淇淋、紀念品店、摩天輪能賺錢；廁所、飲水機、垃圾桶、噴泉、護理站讓遊客舒服。遊客需要什麼，管理畫面的「遊客在想」會告訴你。
      </Item>
      <Item title="第四步：調門票、請員工">
        點大門名稱可以改名和調門票。太貴遊客會變少，太便宜賺得少。上方「經營管理」可以請清掃人員、飼養員、保全和表演員。
      </Item>
    </>
  ),
  controls: (
    <>
      <Item title="電腦">
        左鍵：放置或選取。左鍵拖曳：旋轉視角。右鍵拖曳：平移。滾輪：拉近拉遠。
      </Item>
      <Item title="手機、平板">
        點一下：放置或選取。單指拖曳：旋轉。雙指：縮放和平移。
      </Item>
      <Item title="遊客視角（第一人稱）">
        按上方「遊客視角」後，用 WASD 或方向鍵在步道上走，左鍵拖曳環顧四周，按 Esc 回到空中視角。
      </Item>
      <Item title="音樂和音效">
        上方的音樂按鈕可以選自動換歌（依你看的區域和夜晚）、輪播、固定一首、不放音樂，或全部靜音。
      </Item>
    </>
  ),
  animals: (
    <>
      <Item title="地形和空間">
        每種動物有喜歡的地形，獸欄裡喜歡的地形越多，「棲地合適度」越高。欄太小或太擠，動物會不開心。
      </Item>
      <Item title="餵食和表演">
        點動物可以看狀態、餵食和叫牠表演。表演時附近遊客會打賞，表演完要休息一下才能再演。
      </Item>
      <Item title="寶寶">
        同一欄裡有成年的一公一母、吃得飽又開心，就有機會生寶寶。寶寶多吃會長得比較快。
      </Item>
      <Item title="研究：動物照顧與表演">
        研究室有動物分支：營養飼料（餓得慢）、豐富化玩具（更開心）、表演訓練（打賞變多、休息變短）、動物醫院（寶寶長得快、天氣影響減半）。
      </Item>
    </>
  ),
  dinos: (
    <>
      <Item title="圍欄和安全">
        肉食恐龍要有夠多的柵欄，不然安全度會掉。研究可以把柵欄升級成鈦合金和等離子力場。
      </Item>
      <Item title="飼料">
        恐龍吃飼料，飼養員會自動餵。管理畫面可以買飼料或打開自動補貨。
      </Item>
      <Item title="恐龍蛋">
        在恐龍區空地放蛋，大約 75 秒孵化，比直接買恐龍便宜。成年恐龍偶爾也會自己下蛋。
      </Item>
      <Item title="競技場">
        蓋好恐龍競技場後，可以讓兩隻成年恐龍對決，贏了有獎金和人氣。
      </Item>
    </>
  ),
  visitors: (
    <>
      <Item title="遊客的喜好">
        有些遊客是動物迷，有些是恐龍迷，也有兩種都愛的。他們多半去看自己最愛的，看到會特別開心、多給錢。
      </Item>
      <Item title="遊客的心情">
        又渴又餓又想上廁所又累，心情就會變差，太差會提早回家。管理畫面看得到開心、普通、不開心各有幾位。
      </Item>
      <Item title="摩天輪和噴泉">
        摩天輪每位遊客付一次錢，坐完很開心。噴泉讓走累的遊客坐下休息、拍照，附近有噴泉滿意度也會提高。
      </Item>
      <Item title="員工">
        清掃人員撿垃圾；飼養員餵動物和恐龍；保全讓遊客安心；表演員會走到遊客多的地方表演拋球雜耍，遊客圍觀打賞。
      </Item>
    </>
  ),
  events: (
    <>
      <Item title="白天和晚上">
        上方可以選自動循環或固定在早上、下午、黃昏、夜晚。晚上園區會亮燈。
      </Item>
      <Item title="天氣影響動物">
        下雨時愛水的動物（企鵝、海獅、鱷魚等）很開心，愛乾燥草原的不喜歡淋雨。冬天下雪，怕冷的動物會不開心。夏天大熱天，北極熊和企鵝會不舒服。點動物看得到天氣對牠的影響。
      </Item>
      <Item title="四季">
        每一季遊客人數和動物心情都不一樣，季節會自己輪替，記在園長手冊裡。
      </Item>
      <Item title="煙火和氣球彩帶">
        園裡遊客到 12 位，底部「收合選單」上方的按鈕就能按：白天放氣球和彩帶，黃昏和晚上放煙火。要花錢，但遊客會打賞，滿意度也會提高一陣子。
      </Item>
    </>
  ),
};

/** 說明視窗：玩法、操作、各系統的說明 */
export const GuideModal: React.FC<GuideModalProps> = ({ open, onClose }) => {
  const [tab, setTab] = useState<GuideTab>('start');
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3" onClick={onClose}>
      <div
        className="w-[min(760px,96vw)] max-h-[88dvh] rounded-2xl bg-slate-900 border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-slate-950/60">
          <div className="flex items-center gap-2 text-amber-300">
            <HelpCircle className="w-5 h-5" />
            <h2 className="text-base font-extrabold">遊戲說明</h2>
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
        <div className="flex gap-1.5 px-4 pt-3 overflow-x-auto custom-scroll shrink-0">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap border cursor-pointer ${
                tab === t.key
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="p-4 overflow-y-auto custom-scroll flex flex-col gap-2">{CONTENT[tab]}</div>
      </div>
    </div>
  );
};
