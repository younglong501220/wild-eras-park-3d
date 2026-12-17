// 園區慶祝活動：遊客多的時候，白天可以放彩色氣球和彩帶，黃昏和晚上可以放煙火。

export type CelebrationKind = 'fireworks' | 'balloons';

/** 園內遊客至少要這麼多人，才會出現慶祝按鈕 */
export const CELEBRATION_MIN_VISITORS = 12;
/** 放完一次之後，要等這麼多秒才能再放 */
export const CELEBRATION_COOLDOWN_SECONDS = 120;
/** 放完之後，遊客滿意度加多少、維持幾秒 */
export const CELEBRATION_SAT_BONUS = 6;
export const CELEBRATION_BOOST_SECONDS = 90;

export const CELEBRATION_CONFIGS: Record<
  CelebrationKind,
  { name: string; icon: string; button: string; cost: number; duration: number; cheers: string[]; tipMin: number; tipMax: number }
> = {
  fireworks: {
    name: '煙火秀',
    icon: '🎆',
    button: '放煙火',
    cost: 2400,
    duration: 16,
    cheers: ['🎆 哇！好美！', '🎇 好漂亮！', '✨ 再來一發！', '🎆 太壯觀了！'],
    tipMin: 15,
    tipMax: 40,
  },
  balloons: {
    name: '氣球彩帶',
    icon: '🎈',
    button: '放氣球和彩帶',
    cost: 1200,
    duration: 16,
    cheers: ['🎈 好多氣球！', '🎉 好熱鬧！', '🎊 彩帶耶！', '🎈 拍照拍照！'],
    tipMin: 8,
    tipMax: 22,
  },
};

export interface CelebrationSnapshot {
  /** 現在這個時段可以放哪一種（白天氣球、黃昏和晚上煙火） */
  kind: CelebrationKind;
  /** 遊客夠多，按鈕可以按 */
  crowdReady: boolean;
  /** 目前園內遊客人數 */
  visitors: number;
  /** 正在放 */
  active: boolean;
  /** 還要等幾秒才能再放 */
  cooldownLeft: number;
  cost: number;
  /** 滿意度加成還剩幾秒 */
  boostLeft: number;
}

export const INITIAL_CELEBRATION: CelebrationSnapshot = {
  kind: 'balloons',
  crowdReady: false,
  visitors: 0,
  active: false,
  cooldownLeft: 0,
  cost: CELEBRATION_CONFIGS.balloons.cost,
  boostLeft: 0,
};
