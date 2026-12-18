import type { AnimalKind } from './animals/animalSpecies';

/** 遊客在動物前面聊天的話：好笑的、驚訝的、小朋友的問題和大人的回答 */
interface ChatterSet {
  laugh: string[];
  wow: string[];
  kid: Array<[string, string]>;
}

const CHATTER: Partial<Record<AnimalKind, ChatterSet>> = {
  lion: {
    laugh: ['😂 一直打哈欠，好像剛下班', '🤣 獅子也會翻肚睡覺耶'],
    wow: ['😮 原來獅子一天要睡快 20 個小時', '😲 吼聲好大，好遠都聽得到'],
    kid: [['獅子是森林之王嗎？', '其實牠們住在草原喔']],
  },
  penguin: {
    laugh: ['😂 走路搖來搖去好可愛', '🤣 牠滑倒了啦！'],
    wow: ['😮 企鵝不會飛，可是超會游泳', '😲 國王企鵝會把蛋放在腳上孵'],
    kid: [['企鵝會冷嗎？', '牠們羽毛很厚，不怕冷']],
  },
  panda: {
    laugh: ['😂 抱著竹子睡著了', '🤣 滾來滾去像一顆球'],
    wow: ['😮 一天要吃十幾公斤的竹子', '😲 手上多一根像指頭的骨頭，幫忙抓竹子'],
    kid: [['貓熊為什麼是黑白的？', '可能是為了躲起來和保暖喔']],
  },
  lemur: {
    laugh: ['😂 尾巴舉得高高的像旗子', '🤣 排排坐曬太陽！'],
    wow: ['😮 尾巴的黑白圈圈數不完', '😲 環尾狐猴只住在馬達加斯加'],
    kid: [['牠是猴子嗎？', '很像，但牠叫狐猴喔']],
  },
  elephant: {
    laugh: ['😂 用鼻子噴水幫自己洗澡', '🤣 耳朵一直搧，好像扇子'],
    wow: ['😮 象鼻可以撿起很小的東西', '😲 一天要喝好多桶水'],
    kid: [['大象的鼻子是手嗎？', '差不多，可以拿東西也可以喝水']],
  },
  giraffe: {
    laugh: ['😂 舌頭好長，捲起來吃葉子', '🤣 低頭喝水好辛苦的樣子'],
    wow: ['😮 脖子這麼長，骨頭跟我們一樣只有 7 節', '😲 牠的舌頭是深紫色的'],
    kid: [['長頸鹿怎麼睡覺？', '常常站著睡，一次只睡一下下']],
  },
  flamingo: {
    laugh: ['😂 單腳站不會累嗎？', '🤣 一起轉頭好整齊'],
    wow: ['😮 粉紅色是吃東西吃出來的', '😲 剛出生的小紅鶴是灰白色的'],
    kid: [['牠為什麼只用一隻腳站？', '聽說這樣比較省力、比較暖']],
  },
  koala: {
    laugh: ['😂 抱著樹一動也不動', '🤣 牠又睡著了啦'],
    wow: ['😮 一天睡快 20 個小時', '😲 牠只吃尤加利葉耶'],
    kid: [['無尾熊是熊嗎？', '不是喔，牠跟袋鼠一樣有育兒袋']],
  },
  tiger: {
    laugh: ['😂 在水裡泡澡好舒服', '🤣 像一隻超大的貓在伸懶腰'],
    wow: ['😮 老虎很喜歡游泳', '😲 每隻老虎的條紋都不一樣'],
    kid: [['老虎跟貓是親戚嗎？', '對，牠們都是貓科動物']],
  },
  polar_bear: {
    laugh: ['😂 在雪地上滑來滑去', '🤣 推雪球推得好認真'],
    wow: ['😮 北極熊的皮膚其實是黑色的', '😲 牠的毛是透明的，看起來才是白的'],
    kid: [['北極熊會冷嗎？', '牠有厚厚的脂肪，很保暖']],
  },
  kangaroo: {
    laugh: ['😂 跳起來好像彈簧', '🤣 用尾巴撐著坐好像椅子'],
    wow: ['😮 一跳就好幾公尺遠', '😲 袋鼠寶寶剛出生只有一顆豆子大'],
    kid: [['袋子裡有寶寶嗎？', '說不定有喔，仔細看看']],
  },
  crocodile: {
    laugh: ['😂 張著嘴不動，在曬牙齒嗎', '🤣 只露出眼睛好像潛水艇'],
    wow: ['😮 張嘴是在散熱，不是要咬人', '😲 鱷魚的祖先跟恐龍同一個時代'],
    kid: [['鱷魚會哭嗎？', '會流眼淚，但不是因為難過']],
  },
  sea_lion: {
    laugh: ['😂 牠在拍手耶！', '🤣 叫聲好像在說話'],
    wow: ['😮 海獅可以用前鰭走路', '😲 海獅有小耳朵，海豹沒有'],
    kid: [['海獅跟海豹哪裡不一樣？', '海獅有小耳朵，也會用鰭走路']],
  },
  peacock: {
    laugh: ['😂 開屏轉圈圈好像在炫耀', '🤣 叫聲好大聲！'],
    wow: ['😮 會開屏的是公孔雀', '😲 尾巴上好多眼睛的圖案'],
    kid: [['孔雀為什麼要開屏？', '公孔雀想吸引母孔雀']],
  },
  zebra: {
    laugh: ['😂 擠在一起，條紋看得眼睛都花了', '🤣 甩尾巴趕蒼蠅好忙'],
    wow: ['😮 每隻斑馬的條紋都不一樣', '😲 聽說條紋會讓蚊蟲不想靠近'],
    kid: [['斑馬是白底黑條還是黑底白條？', '牠的皮膚是黑色的喔']],
  },
  wolf: {
    laugh: ['😂 互相聞來聞去在打招呼', '🤣 小跑步的樣子好像狗狗'],
    wow: ['😮 狼會一起嚎叫互相聯絡', '😲 狼群通常是一家人一起生活'],
    kid: [['狼是狗的祖先嗎？', '對，狗是從狼慢慢變來的']],
  },
  camel: {
    laugh: ['😂 嚼東西好像在嚼口香糖', '🤣 睫毛好長好漂亮'],
    wow: ['😮 駝峰裡裝的是脂肪，不是水', '😲 牠可以很久不喝水'],
    kid: [['駝峰裡面是水嗎？', '是脂肪，餓的時候可以用']],
  },
};

const GENERIC: ChatterSet = {
  laugh: ['😆 好可愛喔！', '🤣 牠在看我們耶'],
  wow: ['😮 比想像中還大！', '😲 第一次這麼近看到'],
  kid: [['牠在做什麼？', '牠在休息，我們小聲一點']],
};

const REPLIES = ['💬 對啊對啊！', '💬 真的耶！', '💬 我也想拍一張', '💬 好想帶回家', '💬 你看那邊那隻！'];

export interface ChatLine {
  delay: number;
  text: string;
  /** 由親子團的小朋友說 */
  fromKid: boolean;
}

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** 遊客走到動物前面時，排好接下來要說的話 */
export function planAnimalChatter(kind: AnimalKind, hasKid: boolean, happy: boolean): ChatLine[] {
  const set = CHATTER[kind] ?? GENERIC;
  const lines: ChatLine[] = [];
  if (hasKid && Math.random() < 0.6) {
    const [q, a] = pick(set.kid);
    lines.push({ delay: 0.6 + Math.random() * 0.6, text: `🧒 ${q}`, fromKid: true });
    lines.push({ delay: 1.5, text: `💬 ${a}`, fromKid: false });
    if (Math.random() < 0.5) lines.push({ delay: 1.6, text: pick(set.laugh), fromKid: true });
    return lines;
  }
  const first = happy && Math.random() < 0.55 ? pick(set.laugh) : pick(set.wow);
  lines.push({ delay: 0.5 + Math.random() * 0.8, text: first, fromKid: false });
  if (Math.random() < 0.45) {
    const second = first.startsWith('😂') || first.startsWith('🤣') ? pick(set.wow) : pick(set.laugh);
    lines.push({ delay: 1.8 + Math.random() * 0.8, text: second, fromKid: false });
  }
  return lines;
}

/** 旁邊另一位遊客接話 */
export function pickChatReply(): string {
  return pick(REPLIES);
}
