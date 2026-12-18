import * as THREE from 'three';

import type { AnimalKind, BiomeKey, AnimalSpeciesConfig } from './animals/animalSpecies';
import type { AnimalModel } from './animals/animalModels';
import type { DiaryTag, SeasonKey } from './progression';
import type { CelebrationSnapshot } from './celebration';

export type DietType = '肉食' | '草食' | '飛行';

export interface DinoSpeciesConfig {
  id: number;
  name: string;
  en: string;
  cost: number;
  income: number;
  upkeep: number;
  diet: DietType;
  era: string;
  length: string;
  weight: string;
  basePopularity: number;
  color: number;
  accentColor: number;
  hex: string;
  intro: string;
  coexistTip: string;
}

export type FacilityCategory = 'shop' | 'utility';

export type FacilityKey =
  | 'drink'
  | 'icecream'
  | 'hotdog'
  | 'gift'
  | 'restroom'
  | 'water'
  | 'trashbin'
  | 'nursing'
  | 'service'
  | 'waveexhibit'
  | 'arena'
  | 'ferriswheel'
  | 'fountain';

export interface FacilityConfig {
  key: FacilityKey;
  category: FacilityCategory;
  name: string;
  cost: number;
  upkeep: number;
  revenue: number;
  needType: 'thirst' | 'hunger' | 'souvenir' | 'toilet' | 'cleanliness' | 'medical' | 'service' | 'exhibit' | 'ride' | 'relax';
  colorHex: string;
  desc: string;
}

export type StaffRole = 'cleaner' | 'keeper' | 'security' | 'performer';

export interface StaffRoleConfig {
  role: StaffRole;
  name: string;
  hireCost: number;
  wagePerCycle: number;
  colorHex: string;
  shirtColor: number;
  desc: string;
}

export type ToolMode = 'inspect' | 'fence' | 'demolish' | 'dino' | 'egg' | 'facility' | 'land' | 'animal' | 'biome';

export interface GridCellObject {
  type: 'fence' | 'facility';
  facilityKey?: FacilityKey;
  mesh: THREE.Group;
  gx: number;
  gz: number;
}

export interface GridCellSave {
  type: 'fence' | 'facility';
  facilityKey?: FacilityKey;
  gx: number;
  gz: number;
}

export type DinoAnimState = 'idle' | 'walking' | 'eating';

export type DinoAnimActions = Record<DinoAnimState, THREE.AnimationAction | null>;

export interface DinoEntity {
  id: number;
  type: number;
  config: DinoSpeciesConfig;
  mesh: THREE.Group;
  gx: number;
  gz: number;
  targetGx: number;
  targetGz: number;
  targetWorld: THREE.Vector3;
  isMoving: boolean;
  idleTimer: number;
  animState: DinoAnimState;
  eatingTimer: number;
  grazeCooldown: number;
  animPhase: number;
  speed: number;
  satiety: number; // 0-100
  popularity: number; // 0-100
  performanceScore: number; // 0-100
  performanceStatus: string;
  totalViews: number;
  totalRevenue: number;
  growth: number; // 0-100 (100 = 已成長可出戰競技場)
  arenaWins: number;
  /** 在園區第幾天破殼（買來的成年恐龍沒有） */
  bornDay?: number;
  mixer?: THREE.AnimationMixer;
  animActions?: DinoAnimActions;
  activeAction?: THREE.AnimationAction | null;
  stepPhase?: number;
  vocalCooldown?: number;
}

export interface AnimalEntity {
  id: number;
  kind: AnimalKind;
  config: AnimalSpeciesConfig;
  model: AnimalModel;
  mesh: THREE.Group;
  gx: number;
  gz: number;
  targetGx: number;
  targetGz: number;
  targetWorld: THREE.Vector3;
  isMoving: boolean;
  idleTimer: number;
  animPhase: number;
  /** 0-100，越高越飽 */
  hunger: number;
  /** 0-100 */
  happiness: number;
  /** 0-100：所在獸欄有多少比例是牠喜歡的地形 */
  habitatScore: number;
  /** 所在獸欄的格數 */
  penTiles: number;
  showCooldown: number;
  /** 正在表演的剩餘秒數 */
  showTimer: number;
  eatTimer: number;
  totalViews: number;
  totalRevenue: number;
  vocalCooldown: number;
  name: string;
  gender: '♂' | '♀';
  prop?: THREE.Object3D | null;
  /** 0-100：寶寶長大的進度，100 是成年 */
  growth: number;
}

export interface AnimalSnapshot {
  id: number;
  kind: AnimalKind;
  name: string;
  speciesName: string;
  icon: string;
  gender: '♂' | '♀';
  hunger: number;
  happiness: number;
  habitatScore: number;
  penTiles: number;
  /** 同一個圍欄裡所有動物加起來需要的格數 */
  penNeed: number;
  /** 同一個圍欄裡有幾隻動物（含自己） */
  penMates: number;
  showCooldown: number;
  totalViews: number;
  totalRevenue: number;
  gx: number;
  gz: number;
  /** 0-100：100 是成年 */
  growth: number;
  /** 0-100：這一對的繁殖進度（沒有在繁殖就是 0） */
  breedProgress: number;
  /** 季節和天氣對牠心情的影響（正的是開心） */
  climateDelta: number;
  /** 季節和天氣對牠心情的說明（空字串代表沒影響） */
  climateNote: string;
  /** 為什麼還不能生寶寶（空字串代表條件都符合） */
  breedHint: string;
}

/** 小丑表演節目 */
export type ClownAct = 'juggle' | 'balloon' | 'tumble';
export type ClownActSetting = 'random' | ClownAct;

export interface VisitorEntity {
  id: number;
  mesh: THREE.Group;
  state: 'entering' | 'walking' | 'viewing' | 'seeking_facility' | 'using_facility' | 'watching_show' | 'leaving';
  /** 正在圍觀哪一位小丑表演員 */
  watchingStaffId?: number | null;
  path: THREE.Vector3[];
  targetDinoId: number | null;
  targetAnimalId: number | null;
  targetFacility: { gx: number; gz: number; key: FacilityKey } | null;
  waitTimer: number;
  viewsLeft: number;
  speed: number;
  animPhase: number;
  thirst: number;
  hunger: number;
  toilet: number;
  fatigue: number;
  guided: boolean;
  desireGift: boolean;
  excitement?: number;
  /** 最想看什麼：動物迷、恐龍迷、兩種都愛 */
  fan?: VisitorFan;
}

export type VisitorFan = 'animal' | 'dino' | 'both';

/** 遊客心情和喜好統計 */
export interface VisitorMoodSnapshot {
  happy: number;
  ok: number;
  unhappy: number;
  animalFans: number;
  dinoFans: number;
  bothFans: number;
  /** 最近遊客最常抱怨或稱讚的一件事 */
  topThought: string;
  /** 親子團：幾組、幾位小朋友 */
  families: number;
  kids: number;
}

export interface StaffEntity {
  id: number;
  role: StaffRole;
  mesh: THREE.Group;
  gx: number;
  gz: number;
  path: THREE.Vector3[];
  workTimer: number;
  targetLitterId: number | null;
  targetDinoId: number | null;
  /** 飼養員正要去餵的動物 */
  targetAnimalId?: number | null;
  /** 表演員：正在表演的剩餘秒數 */
  performTimer?: number;
  /** 表演員：走到目的地後要開始表演 */
  performNext?: boolean;
  /** 表演員：下一次收打賞的倒數 */
  tipTimer?: number;
  /** 小丑這一場演什麼 */
  act?: ClownAct;
  /** 這一場表演總長（秒） */
  actDuration?: number;
  /** 氣球狗已經送出去了 */
  actGiftDone?: boolean;
  speed: number;
  animPhase: number;
}

export interface LitterEntity {
  id: number;
  gx: number;
  gz: number;
  mesh: THREE.Group;
}

export interface FinancialSummary {
  gateRevenue: number;
  ticketRevenue: number;
  shopRevenue: number;
  staffWages: number;
  facilityUpkeep: number;
  dinoUpkeep: number;
  feedCost: number;
  /** 慶祝活動（煙火、氣球彩帶）的花費 */
  eventCost: number;
}

export interface DinoSnapshot {
  id: number;
  type: number;
  name: string;
  en: string;
  diet: DietType;
  hex: string;
  satiety: number;
  popularity: number;
  performanceScore: number;
  performanceStatus: string;
  totalViews: number;
  totalRevenue: number;
  growth: number;
  arenaWins: number;
  gx: number;
  gz: number;
  /** 在園區第幾天破殼（買來的成年恐龍沒有） */
  bornDay?: number;
}

export type TimeMode = 'auto' | 'morning' | 'afternoon' | 'dusk' | 'night';

export type DayPhase = 'morning' | 'afternoon' | 'dusk' | 'night';

export type WeatherType = 'sunny' | 'rainy' | 'foggy';

export type WeatherMode = 'auto' | WeatherType;

export type CameraMode = 'overview' | 'first_person';

export type TechBranch = 'species' | 'fence' | 'operations' | 'animals';

export type TechId =
  | 'species_fukuiraptor'
  | 'species_spinosaurus'
  | 'species_mosasaurus'
  | 'fence_titanium'
  | 'fence_plasma'
  | 'staff_cleaner_boost'
  | 'staff_keeper_boost'
  | 'staff_security_boost'
  | 'gene_attraction_boost'
  | 'animal_premium_feed'
  | 'animal_enrichment'
  | 'animal_show_training'
  | 'animal_vet_clinic';

export interface TechNodeConfig {
  id: TechId;
  branch: TechBranch;
  name: string;
  cost: number;
  prerequisite?: TechId;
  unlockSpeciesId?: number;
  desc: string;
  effectLabel: string;
}

export interface AnalyticsPoint {
  index: number;
  timeLabel: string;
  visitorCount: number;
  totalRevenue: number;
  periodRevenue: number;
  satisfaction: number;
  weather: WeatherType;
}

/** 畫質：自動（太卡會自己調低）或固定高、中、低 */
export type QualityMode = 'auto' | 'high' | 'medium' | 'low';
export type QualityLevel = 'high' | 'medium' | 'low';

export interface QualitySnapshot {
  mode: QualityMode;
  level: QualityLevel;
}

export interface GameSnapshot {
  money: number;
  dinoCount: number;
  uniqueSpeciesCount: number;
  visitorCount: number;
  satisfaction: number;
  safetyRating: number;
  cleanlinessRating: number;
  feedStock: number;
  autoBuyFeed: boolean;
  /** 小丑表演節目：隨機或固定一種 */
  clownAct: ClownActSetting;
  litterCount: number;
  fenceCount: number;
  facilityCounts: Record<FacilityKey, number>;
  staffCounts: Record<StaffRole, number>;
  cycleTimeLeft: number;
  currentCycleFinance: FinancialSummary;
  lastCycleFinance: FinancialSummary;
  dinosaurs: DinoSnapshot[];
  activeTool: ToolMode;
  selectedDinoType: number;
  selectedFacilityKey: FacilityKey;
  timeMode: TimeMode;
  dayCycleDuration: number;
  dayProgress: number;
  dayPhase: DayPhase;
  clockLabel: string;
  parkName: string;
  ticketPrice: number;
  fairTicketPrice: number;
  ticketFeedback: 'cheap' | 'fair' | 'expensive';
  soundMuted: boolean;
  soundVolume: number;
  quality: QualitySnapshot;
  weatherMode: WeatherMode;
  currentWeather: WeatherType;
  weatherTimeLeft: number;
  cumulativeRevenue: number;
  analyticsHistory: AnalyticsPoint[];
  unlockedTechs: TechId[];
  unlockedSpeciesIds: number[];
  fenceTier: 1 | 2 | 3;
  cameraMode: CameraMode;
  arenaPopularityBonus: number;
  /** 已擁有的地塊代號（見 land.ts） */
  ownedPlots: string[];
  /** 下一塊地的價格 */
  nextLandPrice: number;
  animals: AnimalSnapshot[];
  selectedAnimalKind: AnimalKind;
  selectedBiome: BiomeKey;
  /** 每個格子的地形（只記不是草地的），key 是 "gx,gz" */
  biomes: Record<string, BiomeKey>;
  /** 第三階段：等級、成就、四季、日記、恐龍蛋（也會一起存檔） */
  progress: ProgressSnapshot;
  /** 慶祝活動：能不能放、正在放、冷卻 */
  celebration: CelebrationSnapshot;
  /** 遊客心情和喜好 */
  visitorMood: VisitorMoodSnapshot;
  /** 玩家自己當遊客（第一人稱）時的心情、任務、身邊可以互動的東西 */
  playerVisit: PlayerVisitSnapshot;
}

export type VisitTaskKey = 'animals' | 'dino' | 'baby' | 'shop' | 'show' | 'photo' | 'greet';

export interface VisitTaskSnapshot {
  key: VisitTaskKey;
  icon: string;
  label: string;
  cur: number;
  need: number;
  /** 園裡有沒有這個東西可以做（沒有就不算進任務） */
  available: boolean;
  hint: string;
}

export type PlayerNearbyKind = 'animal' | 'dino' | 'baby' | 'shop' | 'show' | 'clown' | 'visitor';

export interface PlayerNearby {
  kind: PlayerNearbyKind;
  icon: string;
  label: string;
}

export interface PlayerVisitSnapshot {
  active: boolean;
  happy: number;
  tasks: VisitTaskSnapshot[];
  nearby: PlayerNearby | null;
  done: boolean;
  doneCount: number;
  totalCount: number;
  reward: number;
}

export interface DiaryEntry {
  id: number;
  day: number;
  clock: string;
  tag: DiaryTag;
  text: string;
  gx?: number;
  gz?: number;
}

export interface EggEntity {
  id: number;
  type: number;
  gx: number;
  gz: number;
  mesh: THREE.Group;
  egg: THREE.Object3D;
  elapsed: number;
  total: number;
  /** 是恐龍自己生的（不是買的） */
  laid: boolean;
}

export interface EggSnapshot {
  id: number;
  type: number;
  name: string;
  hex: string;
  gx: number;
  gz: number;
  elapsed: number;
  total: number;
  laid: boolean;
}

export interface AchievementSnapshot {
  id: string;
  name: string;
  icon: string;
  desc: string;
  reward: number;
  done: boolean;
  cur: number;
  need: number;
}

export interface ProgressSnapshot {
  level: number;
  /** 升下一級的條件；已經最高級時是空陣列 */
  levelReqs: { label: string; cur: number; need: number }[];
  served: number;
  babiesBorn: number;
  eggsHatched: number;
  showsPerformed: number;
  achievements: AchievementSnapshot[];
  achievementsDone: number;
  season: SeasonKey;
  seasonElapsed: number;
  seasonsSeen: SeasonKey[];
  parkDay: number;
  /** 孵蛋要幾天 */
  hatchDays: number;
  /** 小恐龍長大要幾天 */
  growDays: number;
  todayVisitors: number;
  dayStartMoney: number;
  diary: DiaryEntry[];
  eggs: EggSnapshot[];
  paintedBiomes: string[];
}

export interface Celebration {
  icon: string;
  title: string;
  subtitle: string;
  tone: 'level' | 'achievement' | 'birth';
}
