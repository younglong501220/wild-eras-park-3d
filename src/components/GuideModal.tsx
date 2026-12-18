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
        點一下：放置或選取。單指拖曳：旋轉。雙指：縮放和平移。手機上方的按鈕收在「選單」裡，下方的建造列可以按「收合選單」收起來。直放或橫放都可以玩。
      </Item>
      <Item title="我當遊客（第一人稱）">
        按上方「遊客視角」後，你就是一位遊客：用 WASD 或方向鍵走路，左鍵拖曳環顧四周，按 Esc 回到空中視角。手機上用畫面左下的箭頭走路，按住就會一直走。左邊有「今天的遊園任務」：看動物、看大恐龍、看恐龍寶寶、在商店買東西、看小丑表演、拍照、跟遊客打招呼。走近這些東西，畫面下方會出現粉紅色按鈕，按它或按 E 就能互動；走到小丑旁邊還可以請他表演。其他遊客也會跟你說話。全部完成，園區會收到好評獎勵，第二天可以再逛一次。
      </Item>
      <Item title="畫質">
        上方的「畫質」按鈕可以選自動、高、中、低（省電）。選自動時，如果畫面一直很卡，遊戲會自己把畫質調低一級，並跳出提示。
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
        在恐龍區空地放蛋，預設大約 2 天孵化（育嬰室可以改成 2 到 20 天），比直接買恐龍便宜。兩隻吃飽的同種成年恐龍也會自己下蛋。
      </Item>
      <Item title="經營天數和每日故事">
        上方時間按鈕會顯示經營第幾天。每天發生的事（恐龍下蛋、小恐龍破殼、寶寶長大、動物寶寶出生、慶祝活動）都會記下來，一天結束時再寫一則回顧：來了幾位遊客、賺了多少。打開「園長手冊」的「每日故事」，就能一天一天回頭看。
      </Item>
      <Item title="孵化和長大要幾天">
        預設恐龍蛋 2 天孵化、小恐龍 6 天長成大恐龍。在「育嬰室」可以自己調：孵蛋 2 到 20 天、長大 6 到 60 天。遊戲裡 1 天有多長，可以在上方時間按鈕調整。餵小恐龍一次，會快大約半天。
      </Item>
      <Item title="育嬰室：看孵化和長大">
        上方「育嬰室」可以看每顆蛋孵到哪裡（新蛋、寶寶成形、蛋在動、快破殼），和每隻寶寶長到哪個階段（剛破殼、寶寶、小少年、快成年、成年）。每個階段長得不一樣：剛破殼頭上頂著蛋殼，寶寶頭大尾巴短、顏色淡，長大後顏色變深。每隻恐龍的顏色也有一點不同。小恐龍頭上有粉紅色名牌，寫著是哪一種恐龍的寶寶和長到哪個階段，成年後名牌就拿掉。餵寶寶會長得快一點。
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
      <Item title="親子團">
        有些遊客是大人帶小朋友一起來。小朋友比較矮、有的拿著氣球，跟著大人一起走。小朋友半票，買東西每個人都買一份，所以賺得比較多；但小朋友比較容易餓、比較容易累，記得多蓋冰淇淋和噴泉。
      </Item>
      <Item title="遊客聊天和拍照">
        遊客在動物前面會多站一會兒，頭上冒出對話：有好笑的（😂），有驚訝的（😮），小朋友還會問問題、大人回答。看動物、恐龍或小丑表演時，偶爾會拿出手機拍照，看得到閃光。
      </Item>
      <Item title="摩天輪和噴泉">
        摩天輪每位遊客付一次錢，坐完很開心。噴泉讓走累的遊客坐下休息、拍照，附近有噴泉滿意度也會提高。
      </Item>
      <Item title="員工">
        清掃人員撿垃圾；飼養員餵動物和恐龍；保全讓遊客安心；小丑表演員會走到遊客多的地方表演，附近遊客會走過來圍成一圈拍手、打賞。
      </Item>
      <Item title="小丑表演">
        小丑有三種節目：🤹 拋球、🎈 氣球狗（做好送給小朋友）、🤸 翻跟斗。在「經營管理」的小丑表演員那一列，可以選「隨機」，也可以固定只演其中一種。
      </Item>
    </>
  ),
  events: (
    <>
      <Item title="白天和晚上">
        上方可以選自動循環或固定在早上、下午、黃昏、夜晚。晚上園區會亮燈，天上有慢慢閃爍的星星和銀河，偶爾還有流星。白天天氣好時，偶爾會有鳥群和飛機飛過。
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
