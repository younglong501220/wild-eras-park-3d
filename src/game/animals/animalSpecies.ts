// 動物區的 17 種動物與 5 種地形。
// 資料來自 Pixel Zoo（動物、食物、表演招式），駱駝是新加的；價格已調整到和恐龍同一個經濟規模。

export type BiomeKey = 'grass' | 'savanna' | 'forest' | 'ice' | 'water';

export interface BiomeConfig {
  key: BiomeKey;
  name: string;
  icon: string;
  cost: number;
  colors: [number, number];
  desc: string;
}

export const BIOME_CONFIGS: Record<BiomeKey, BiomeConfig> = {
  grass: { key: 'grass', name: '草地', icon: '🌱', cost: 0, colors: [0x65a30d, 0x4d7c0f], desc: '一般草地（預設地形）' },
  savanna: { key: 'savanna', name: '稀樹草原', icon: '🏜️', cost: 25, colors: [0xd8b86a, 0xc9a659], desc: '乾燥的沙地與稀疏樹木' },
  forest: { key: 'forest', name: '樹林', icon: '🌳', cost: 40, colors: [0x2f6b2a, 0x285c24], desc: '竹林、松樹與櫻花樹' },
  ice: { key: 'ice', name: '冰原', icon: '❄️', cost: 45, colors: [0xe4f1f7, 0xd2e6f0], desc: '冰雪覆蓋的極地' },
  water: { key: 'water', name: '水池', icon: '💧', cost: 50, colors: [0x2f86c9, 0x2a7bb9], desc: '遊客走不進去，可當天然屏障' },
};

export const BIOME_ORDER: BiomeKey[] = ['grass', 'savanna', 'forest', 'ice', 'water'];

export type AnimalKind =
  | 'lion'
  | 'penguin'
  | 'panda'
  | 'lemur'
  | 'elephant'
  | 'giraffe'
  | 'flamingo'
  | 'koala'
  | 'tiger'
  | 'polar_bear'
  | 'kangaroo'
  | 'crocodile'
  | 'sea_lion'
  | 'peacock'
  | 'zebra'
  | 'wolf'
  | 'camel';

export type AnimalSoundType = 'roar' | 'squeak' | 'trumpet' | 'howl' | 'bird' | 'splash';

/** 表演時模型怎麼動 */
export type ShowStyle = 'roar' | 'roll' | 'hop' | 'spin' | 'fan' | 'trunk' | 'neck' | 'dance' | 'slide' | 'ball' | 'howl';

export interface AnimalSpeciesConfig {
  kind: AnimalKind;
  name: string;
  en: string;
  icon: string;
  cost: number;
  /** 遊客每次觀賞給的基本收入 */
  income: number;
  /** 每個營運週期的照顧費 */
  upkeep: number;
  appeal: number;
  favoriteBiomes: BiomeKey[];
  biomeLabel: string;
  minPenTiles: number;
  habit: string;
  diet: { name: string; icon: string; cost: number };
  show: { name: string; icon: string; desc: string; style: ShowStyle };
  sound: AnimalSoundType;
  /** 模型最長邊（世界單位，一格 = 2） */
  size: number;
  speed: number;
  hex: string;
}

const A = (c: AnimalSpeciesConfig) => c;

export const ANIMAL_SPECIES: Record<AnimalKind, AnimalSpeciesConfig> = {
  lion: A({
    kind: 'lion', name: '非洲獅', en: 'Lion', icon: '🦁', cost: 480, income: 70, upkeep: 20, appeal: 35,
    favoriteBiomes: ['savanna', 'grass'], biomeLabel: '稀樹草原＋草地', minPenTiles: 6,
    habit: '午後喜愛打盹、巡視領地與震撼低吼',
    diet: { name: '頂級厚切鮮肉排', icon: '🥩', cost: 45 },
    show: { name: '王者長嘯', icon: '👑', desc: '震撼咆哮，周圍遊客會投擲額外打賞', style: 'roar' },
    sound: 'roar', size: 1.75, speed: 1.6, hex: '#d99b38',
  }),
  penguin: A({
    kind: 'penguin', name: '國王企鵝', en: 'King Penguin', icon: '🐧', cost: 260, income: 40, upkeep: 10, appeal: 20,
    favoriteBiomes: ['ice', 'water'], biomeLabel: '冰原＋水池', minPenTiles: 4,
    habit: '成群結隊滑冰、跳入水池暢游嬉戲',
    diet: { name: '深海鮮甜磷蝦桶', icon: '🦐', cost: 27 },
    show: { name: '冰上滑行跳水', icon: '❄️', desc: '在冰原上肚皮滑行，濺起逗趣水花', style: 'slide' },
    sound: 'splash', size: 0.95, speed: 1.0, hex: '#1e293b',
  }),
  panda: A({
    kind: 'panda', name: '大貓熊', en: 'Giant Panda', icon: '🐼', cost: 760, income: 96, upkeep: 28, appeal: 48,
    favoriteBiomes: ['forest'], biomeLabel: '樹林（竹林）', minPenTiles: 6,
    habit: '專注啃咬新鮮竹筍、在草地上伸懶腰翻滾',
    diet: { name: '高山現摘鮮脆竹', icon: '🎋', cost: 42 },
    show: { name: '軟萌抱頭翻滾', icon: '🎋', desc: '在地上滾一圈，遊客快樂度瞬間拉滿', style: 'roll' },
    sound: 'squeak', size: 1.35, speed: 0.9, hex: '#1d2126',
  }),
  lemur: A({
    kind: 'lemur', name: '環尾狐猴', en: 'Ring-tailed Lemur', icon: '🐒', cost: 280, income: 44, upkeep: 12, appeal: 22,
    favoriteBiomes: ['forest'], biomeLabel: '樹林', minPenTiles: 4,
    habit: '在樹幹間擺盪、向遊客展示尾巴特技',
    diet: { name: '熱帶香甜熟香蕉', icon: '🍌', cost: 24 },
    show: { name: '鬼臉倒掛盪鞦韆', icon: '🐒', desc: '原地翻跟斗並甩動長尾巴逗樂群眾', style: 'spin' },
    sound: 'squeak', size: 1.0, speed: 1.7, hex: '#8f8b88',
  }),
  elephant: A({
    kind: 'elephant', name: '亞洲象', en: 'Asian Elephant', icon: '🐘', cost: 880, income: 110, upkeep: 34, appeal: 55,
    favoriteBiomes: ['grass', 'water'], biomeLabel: '草地＋水池', minPenTiles: 10,
    habit: '悠閒走動、吸取池水給自己沖澡',
    diet: { name: '甘蔗甜瓜鮮草堆', icon: '🍉', cost: 54 },
    show: { name: '長鼻噴彩虹水霧', icon: '💦', desc: '高舉長鼻噴出水霧，帶來視覺盛宴', style: 'trunk' },
    sound: 'trumpet', size: 2.3, speed: 1.0, hex: '#8d8f92',
  }),
  giraffe: A({
    kind: 'giraffe', name: '網紋長頸鹿', en: 'Reticulated Giraffe', icon: '🦒', cost: 580, income: 76, upkeep: 20, appeal: 38,
    favoriteBiomes: ['savanna', 'forest'], biomeLabel: '稀樹草原＋樹林', minPenTiles: 8,
    habit: '優雅踱步、伸長脖頸啃食高枝綠葉',
    diet: { name: '金合歡鮮嫩高梢葉', icon: '🌿', cost: 36 },
    show: { name: '高空探頭互動', icon: '🦒', desc: '低頭探向圍欄邊的遊客，引爆拍照狂潮', style: 'neck' },
    sound: 'squeak', size: 2.7, speed: 1.3, hex: '#d4a04c',
  }),
  flamingo: A({
    kind: 'flamingo', name: '大紅鶴', en: 'Greater Flamingo', icon: '🦩', cost: 270, income: 48, upkeep: 11, appeal: 24,
    favoriteBiomes: ['water'], biomeLabel: '水池', minPenTiles: 5,
    habit: '涉水漫步、在淺水中濾食與群聚舞蹈',
    diet: { name: '胡蘿蔔素螺旋藻凍', icon: '🦐', cost: 21 },
    show: { name: '仙境雙飛舞姿', icon: '🦩', desc: '展開粉色雙翼優雅起舞', style: 'dance' },
    sound: 'bird', size: 1.45, speed: 1.1, hex: '#f58aa6',
  }),
  koala: A({
    kind: 'koala', name: '澳洲無尾熊', en: 'Koala', icon: '🐨', cost: 510, income: 64, upkeep: 15, appeal: 32,
    favoriteBiomes: ['forest'], biomeLabel: '樹林', minPenTiles: 4,
    habit: '一天有 18 小時都在睡覺',
    diet: { name: '特選尤加利嫩芽', icon: '🍃', cost: 33 },
    show: { name: '無敵治癒呼嚕', icon: '🐨', desc: '揉眼睛打哈欠，瞬間融化全場遊客', style: 'hop' },
    sound: 'squeak', size: 0.95, speed: 0.6, hex: '#9ca3a8',
  }),
  tiger: A({
    kind: 'tiger', name: '孟加拉虎', en: 'Bengal Tiger', icon: '🐯', cost: 610, income: 84, upkeep: 24, appeal: 42,
    favoriteBiomes: ['water', 'forest'], biomeLabel: '水池＋樹林', minPenTiles: 8,
    habit: '在水池中暢游降溫、在樹林陰影中無聲巡邏',
    diet: { name: '整塊厚切鮮牛肉', icon: '🥩', cost: 48 },
    show: { name: '深水潛獵突襲', icon: '🌊', desc: '猛然撲躍露出霸氣眼神，激起全場驚呼', style: 'roar' },
    sound: 'roar', size: 1.85, speed: 1.7, hex: '#e07a1f',
  }),
  polar_bear: A({
    kind: 'polar_bear', name: '北極熊', en: 'Polar Bear', icon: '🐻‍❄️', cost: 820, income: 100, upkeep: 31, appeal: 50,
    favoriteBiomes: ['ice', 'water'], biomeLabel: '冰原＋水池', minPenTiles: 8,
    habit: '在雪地上打滾、跳入冷冽池水潛游',
    diet: { name: '阿拉斯加肥美鮭魚', icon: '🐟', cost: 57 },
    show: { name: '大雪球推推樂', icon: '❄️', desc: '推著雪球滑行，呆萌大身軀引發全場歡笑', style: 'roll' },
    sound: 'roar', size: 1.95, speed: 1.1, hex: '#f1f5f9',
  }),
  kangaroo: A({
    kind: 'kangaroo', name: '紅袋鼠', en: 'Red Kangaroo', icon: '🦘', cost: 410, income: 56, upkeep: 13, appeal: 28,
    favoriteBiomes: ['savanna', 'grass'], biomeLabel: '稀樹草原＋草地', minPenTiles: 6,
    habit: '長距離連續彈跳、站立觀察遊客',
    diet: { name: '甜燕麥與苜蓿草捆', icon: '🌾', cost: 24 },
    show: { name: '特技大跳躍', icon: '🦘', desc: '連續大跳躍，展示驚人的腿力', style: 'hop' },
    sound: 'squeak', size: 1.5, speed: 2.0, hex: '#b45f2b',
  }),
  crocodile: A({
    kind: 'crocodile', name: '尼羅鱷', en: 'Nile Crocodile', icon: '🐊', cost: 530, income: 68, upkeep: 18, appeal: 34,
    favoriteBiomes: ['water', 'savanna'], biomeLabel: '水池＋泥灘', minPenTiles: 6,
    habit: '在岸邊張嘴曬太陽、只露雙眼浮在水面',
    diet: { name: '全禽生肉巨塊', icon: '🍗', cost: 39 },
    show: { name: '死亡翻滾擺尾', icon: '🐊', desc: '原地旋轉翻滾，驚險刺激五顆星', style: 'spin' },
    sound: 'splash', size: 2.1, speed: 0.8, hex: '#4b5a2a',
  }),
  sea_lion: A({
    kind: 'sea_lion', name: '加州海獅', en: 'California Sea Lion', icon: '🦭', cost: 440, income: 60, upkeep: 16, appeal: 30,
    favoriteBiomes: ['water', 'ice'], biomeLabel: '水池＋冰原', minPenTiles: 6,
    habit: '在水面翻騰、爬上岸邊拍鰭大聲叫喚',
    diet: { name: '活跳跳小秋刀魚', icon: '🐟', cost: 30 },
    show: { name: '頂球拍鰭鼓掌', icon: '🎪', desc: '用鼻尖頂球並拍鰭致敬', style: 'ball' },
    sound: 'splash', size: 1.45, speed: 0.9, hex: '#6b4a32',
  }),
  peacock: A({
    kind: 'peacock', name: '綠孔雀', en: 'Green Peafowl', icon: '🦚', cost: 360, income: 54, upkeep: 9, appeal: 27,
    favoriteBiomes: ['forest'], biomeLabel: '樹林（櫻花、竹林）', minPenTiles: 4,
    habit: '昂首闊步散步、向同伴展示屏羽',
    diet: { name: '綜合野莓穀果粒', icon: '🌰', cost: 18 },
    show: { name: '萬紫千紅大開屏', icon: '✨', desc: '展開五彩屏羽，引發全園拍照狂潮', style: 'fan' },
    sound: 'bird', size: 1.5, speed: 1.0, hex: '#1f7a6d',
  }),
  zebra: A({
    kind: 'zebra', name: '平原斑馬', en: 'Plains Zebra', icon: '🦓', cost: 430, income: 58, upkeep: 15, appeal: 29,
    favoriteBiomes: ['savanna', 'grass'], biomeLabel: '稀樹草原＋草地', minPenTiles: 6,
    habit: '成群奔馳小跑、互相梳理鬃毛',
    diet: { name: '香甜野燕麥草塊', icon: '🌾', cost: 24 },
    show: { name: '草原奔馳小合唱', icon: '🦓', desc: '歡快揚蹄並發出叫聲', style: 'hop' },
    sound: 'squeak', size: 1.75, speed: 1.9, hex: '#f8fafc',
  }),
  wolf: A({
    kind: 'wolf', name: '北美灰狼', en: 'Timber Wolf', icon: '🐺', cost: 560, income: 72, upkeep: 21, appeal: 36,
    favoriteBiomes: ['forest', 'grass'], biomeLabel: '樹林＋草地', minPenTiles: 7,
    habit: '並肩巡行、黃昏時昂首長嚎',
    diet: { name: '帶肉大牛骨與鮮鹿排', icon: '🍖', cost: 42 },
    show: { name: '月夜群狼長嚎', icon: '🌕', desc: '朝天空長嚎，夜晚遊客更興奮', style: 'howl' },
    sound: 'howl', size: 1.5, speed: 1.9, hex: '#8a8d91',
  }),
  camel: A({
    kind: 'camel', name: '單峰駱駝', en: 'Dromedary Camel', icon: '🐪', cost: 450, income: 60, upkeep: 14, appeal: 30,
    favoriteBiomes: ['savanna'], biomeLabel: '稀樹草原（沙漠）', minPenTiles: 7,
    habit: '耐熱耐渴、在沙地上悠閒漫步',
    diet: { name: '沙漠乾草與椰棗', icon: '🌴', cost: 27 },
    show: { name: '沙丘駝鈴漫步', icon: '🐪', desc: '搖著駝鈴昂首繞圈，遊客紛紛合照', style: 'neck' },
    sound: 'squeak', size: 2.0, speed: 1.2, hex: '#c89b5b',
  }),
};

export const ANIMAL_ORDER: AnimalKind[] = [
  'penguin', 'flamingo', 'lemur', 'peacock', 'kangaroo', 'zebra', 'camel', 'sea_lion', 'lion',
  'koala', 'crocodile', 'wolf', 'giraffe', 'tiger', 'panda', 'polar_bear', 'elephant',
];

export function isAnimalKind(v: unknown): v is AnimalKind {
  return typeof v === 'string' && v in ANIMAL_SPECIES;
}

export function isBiomeKey(v: unknown): v is BiomeKey {
  return typeof v === 'string' && v in BIOME_CONFIGS;
}

/** 表演後需要冷卻的秒數 */
export const ANIMAL_SHOW_COOLDOWN = 45;
