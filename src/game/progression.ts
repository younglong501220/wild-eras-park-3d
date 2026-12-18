// 第三階段：園區等級、成就、四季、日記的設定資料
import type { AnimalKind } from './animals/animalSpecies';

export type SeasonKey = 'spring' | 'summer' | 'autumn' | 'winter';

export const SEASON_ORDER: SeasonKey[] = ['spring', 'summer', 'autumn', 'winter'];

/** 每一季的長度（秒）：一年約 24 分鐘 */
export const SEASON_SECONDS = 360;

export interface SeasonConfig {
  key: SeasonKey;
  name: string;
  icon: string;
  /** 遊客入園速度倍數（越大越快） */
  visitorMult: number;
  /** 動物繁殖速度倍數 */
  breedMult: number;
  /** 恐龍蛋孵化速度倍數 */
  hatchMult: number;
  /** 滿意度加減 */
  satDelta: number;
  /** 草地顏色往這個顏色靠 */
  grassTint: number;
  grassTintStrength: number;
  hint: string;
  toast: string;
}

export const SEASONS: Record<SeasonKey, SeasonConfig> = {
  spring: {
    key: 'spring',
    name: '春天',
    icon: '🌸',
    visitorMult: 1.1,
    breedMult: 1.6,
    hatchMult: 1,
    satDelta: 2,
    grassTint: 0x7ccf4a,
    grassTintStrength: 0.25,
    hint: '動物最容易生寶寶 · 遊客 +10%',
    toast: '🌸 春天來了！花瓣飄落，動物們最容易在這季生寶寶。',
  },
  summer: {
    key: 'summer',
    name: '夏天',
    icon: '🌻',
    visitorMult: 1.25,
    breedMult: 1,
    hatchMult: 1.3,
    satDelta: 1,
    grassTint: 0x3f9a2a,
    grassTintStrength: 0.2,
    hint: '暑假人潮 · 遊客 +25% · 恐龍蛋孵得快',
    toast: '🌻 夏天到了！暑假遊客變多，天氣熱恐龍蛋也孵得比較快。',
  },
  autumn: {
    key: 'autumn',
    name: '秋天',
    icon: '🍁',
    visitorMult: 1,
    breedMult: 0.9,
    hatchMult: 1,
    satDelta: 1,
    grassTint: 0xc9a24a,
    grassTintStrength: 0.42,
    hint: '落葉季節 · 景色變金黃',
    toast: '🍁 秋天了！草地慢慢變金黃，落葉在園區裡飄。',
  },
  winter: {
    key: 'winter',
    name: '冬天',
    icon: '❄️',
    visitorMult: 0.8,
    breedMult: 0.4,
    hatchMult: 0.7,
    satDelta: -2,
    grassTint: 0xdfe8ee,
    grassTintStrength: 0.45,
    hint: '下雪 · 遊客 -20% · 怕冷的動物不開心',
    toast: '❄️ 冬天到了！園區飄雪，企鵝和北極熊最開心，怕冷的動物要多照顧。',
  },
};

/** 冬天特別開心的動物 */
export const COLD_LOVERS: AnimalKind[] = ['penguin', 'polar_bear', 'wolf', 'sea_lion'];
/** 冬天會不開心的動物 */
export const COLD_HATERS: AnimalKind[] = ['lemur', 'flamingo', 'crocodile', 'giraffe', 'camel', 'koala', 'peacock'];

export interface ParkLevelConfig {
  level: number;
  name: string;
  icon: string;
  /** 升到這一級需要的條件（第 1 級沒有） */
  served: number;
  satisfaction: number;
  creatures: number;
  species: number;
  reward: number;
  unlockText: string;
  /** 遊客入園速度加成 */
  visitorBonus: number;
}

export const PARK_LEVELS: ParkLevelConfig[] = [
  {
    level: 1,
    name: '新手樂園',
    icon: '🌱',
    served: 0,
    satisfaction: 0,
    creatures: 0,
    species: 0,
    reward: 0,
    unlockText: '可以引進 14 種動物和基礎恐龍',
    visitorBonus: 0,
  },
  {
    level: 2,
    name: '人氣樂園',
    icon: '⭐',
    served: 40,
    satisfaction: 60,
    creatures: 6,
    species: 4,
    reward: 3000,
    unlockText: '解鎖大貓熊 · 遊客入園 +10%',
    visitorBonus: 0.1,
  },
  {
    level: 3,
    name: '夢幻王國',
    icon: '🌟',
    served: 150,
    satisfaction: 70,
    creatures: 14,
    species: 8,
    reward: 8000,
    unlockText: '解鎖北極熊、亞洲象 · 遊客入園 +20%',
    visitorBonus: 0.2,
  },
  {
    level: 4,
    name: '傳奇殿堂',
    icon: '👑',
    served: 400,
    satisfaction: 80,
    creatures: 24,
    species: 14,
    reward: 20000,
    unlockText: '動物表演收入 +20% · 遊客入園 +30%',
    visitorBonus: 0.3,
  },
];

export const MAX_PARK_LEVEL = PARK_LEVELS.length;

/** 要到某個等級才能引進的動物 */
export const ANIMAL_LEVEL_REQ: Partial<Record<AnimalKind, number>> = {
  panda: 2,
  polar_bear: 3,
  elephant: 3,
};

export type AchievementStat =
  | 'animals'
  | 'dinos'
  | 'animalSpecies'
  | 'dinoSpecies'
  | 'biomeKinds'
  | 'babies'
  | 'hatched'
  | 'served'
  | 'satisfaction'
  | 'money'
  | 'seasons'
  | 'level'
  | 'shows';

export interface AchievementConfig {
  id: string;
  name: string;
  icon: string;
  desc: string;
  stat: AchievementStat;
  need: number;
  reward: number;
}

export const ACHIEVEMENTS: AchievementConfig[] = [
  { id: 'first_animal', name: '第一位居民', icon: '🐾', desc: '引進第一隻動物', stat: 'animals', need: 1, reward: 300 },
  { id: 'first_dino', name: '恐龍來了', icon: '🦖', desc: '園區有第一隻恐龍', stat: 'dinos', need: 1, reward: 300 },
  { id: 'animal_species_8', name: '動物大觀園', icon: '🦒', desc: '同時養 8 種動物', stat: 'animalSpecies', need: 8, reward: 1500 },
  { id: 'animal_species_17', name: '萬獸齊聚', icon: '🌍', desc: '17 種動物全部到齊', stat: 'animalSpecies', need: 17, reward: 6000 },
  { id: 'dino_species_5', name: '恐龍收藏家', icon: '🦕', desc: '同時養 5 種恐龍', stat: 'dinoSpecies', need: 5, reward: 2000 },
  { id: 'biomes_4', name: '大地調色盤', icon: '🎨', desc: '鋪過草原、樹林、冰原、水池四種地形', stat: 'biomeKinds', need: 4, reward: 1000 },
  { id: 'first_baby', name: '新生命', icon: '🍼', desc: '第一隻動物寶寶出生', stat: 'babies', need: 1, reward: 800 },
  { id: 'babies_5', name: '嬰兒潮', icon: '👶', desc: '累計 5 隻動物寶寶出生', stat: 'babies', need: 5, reward: 2500 },
  { id: 'first_hatch', name: '破殼而出', icon: '🐣', desc: '第一顆恐龍蛋孵化', stat: 'hatched', need: 1, reward: 800 },
  { id: 'hatch_5', name: '恐龍育嬰室', icon: '🥚', desc: '累計孵出 5 隻小恐龍', stat: 'hatched', need: 5, reward: 3000 },
  { id: 'visitors_100', name: '百人入園', icon: '🎟️', desc: '累計接待 100 位遊客', stat: 'served', need: 100, reward: 1000 },
  { id: 'visitors_500', name: '千客萬來', icon: '🎉', desc: '累計接待 500 位遊客', stat: 'served', need: 500, reward: 4000 },
  { id: 'sat_85', name: '口碑爆棚', icon: '😍', desc: '遊客滿意度達到 85%', stat: 'satisfaction', need: 85, reward: 2000 },
  { id: 'wealth_50k', name: '富甲一方', icon: '💰', desc: '園區資金達到 $50,000', stat: 'money', need: 50000, reward: 3000 },
  { id: 'shows_10', name: '表演明星', icon: '🎪', desc: '動物表演 10 次', stat: 'shows', need: 10, reward: 1000 },
  { id: 'full_year', name: '四季輪轉', icon: '🗓️', desc: '經歷春夏秋冬四個季節', stat: 'seasons', need: 4, reward: 2000 },
  { id: 'level_4', name: '傳奇園長', icon: '👑', desc: '園區升到第 4 級「傳奇殿堂」', stat: 'level', need: 4, reward: 5000 },
];

export type DiaryTag = 'birth' | 'hatch' | 'egg' | 'grow' | 'season' | 'level' | 'achieve' | 'arrive' | 'party' | 'day' | 'visit';

export const DIARY_TAGS: Record<DiaryTag, { label: string; icon: string }> = {
  birth: { label: '誕生', icon: '🍼' },
  hatch: { label: '孵化', icon: '🐣' },
  egg: { label: '下蛋', icon: '🥚' },
  grow: { label: '長大', icon: '🌱' },
  season: { label: '季節', icon: '🍂' },
  level: { label: '升級', icon: '⭐' },
  achieve: { label: '成就', icon: '🏆' },
  arrive: { label: '入住', icon: '🏠' },
  party: { label: '慶祝', icon: '🎉' },
  day: { label: '一天回顧', icon: '📅' },
  visit: { label: '我當遊客', icon: '🎟️' },
};

export const MAX_DIARY_ENTRIES = 300;

/** 恐龍蛋：買蛋價格是成年恐龍的幾成 */
export const EGG_PRICE_RATIO = 0.45;
/** 恐龍蛋孵化要幾天（遊戲裡的天，玩家可以在育嬰室調整） */
export const EGG_HATCH_DAYS_DEFAULT = 2;
export const EGG_HATCH_DAYS_MIN = 2;
export const EGG_HATCH_DAYS_MAX = 20;
/** 場上最多幾顆蛋 */
export const MAX_EGGS = 4;
/** 同種成年恐龍兩隻以上、吃飽時，多久下一顆蛋（遊戲裡的天） */
export const DINO_LAY_DAYS = 1.5;
/** 動物同欄一公一母，多久生一隻寶寶（秒） */
export const ANIMAL_BREED_SECONDS = 120;
/** 同一欄同種最多幾隻（含寶寶） */
export const MAX_SAME_KIND_PER_PEN = 6;
/** 動物寶寶長大要多久（秒） */
export const ANIMAL_GROW_SECONDS = 240;
/** 動物和恐龍總數上限（繁殖不會超過） */
export const MAX_CREATURES_FOR_BREEDING = 60;
