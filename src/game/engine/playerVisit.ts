import * as THREE from 'three';

import { FACILITY_CONFIGS, GRID_SIZE } from '../config';
import { planAnimalChatter } from '../animalChatter';
import type { FacilityKey, PlayerNearby, PlayerVisitSnapshot, VisitTaskKey, VisitTaskSnapshot } from '../types';
import { gridToWorld } from '../worldBuilder';

import type { ParkEngine } from '../ParkEngine';

/** 玩家自己當遊客時，身邊可以互動的東西 */
interface PlayerTarget extends PlayerNearby {
  key: string;
  pos: THREE.Vector3;
  id: number;
  name: string;
  facilityKey?: FacilityKey;
  animalKind?: string;
}

export interface PlayerVisitState {
  /** 這一趟是第幾天開始的（換天就是新的一趟） */
  day: number;
  happy: number;
  seenAnimals: Set<string>;
  seenDinos: Set<number>;
  babySeen: boolean;
  shopBought: number;
  showSeconds: number;
  showDone: boolean;
  photos: number;
  greeted: Set<number>;
  done: boolean;
  target: PlayerTarget | null;
  scanTimer: number;
  ambientTimer: number;
  lastTalkAt: Map<string, number>;
}

export function createPlayerVisitState(): PlayerVisitState {
  return {
    day: -1,
    happy: 60,
    seenAnimals: new Set(),
    seenDinos: new Set(),
    babySeen: false,
    shopBought: 0,
    showSeconds: 0,
    showDone: false,
    photos: 0,
    greeted: new Set(),
    done: false,
    target: null,
    scanTimer: 0,
    ambientTimer: 5,
    lastTalkAt: new Map(),
  };
}

const VISIT_REWARD = 300;

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

const SHOP_ITEMS: Partial<Record<FacilityKey, { icon: string; item: string; line: string }>> = {
  drink: { icon: '🥤', item: '一杯冰飲料', line: '🥤 好涼喔，走累了喝這個剛好！' },
  icecream: { icon: '🍦', item: '一支冰淇淋', line: '🍦 草莓口味的冰淇淋，好甜！' },
  hotdog: { icon: '🌭', item: '一份熱狗', line: '🌭 熱狗剛烤好，香噴噴！' },
  gift: { icon: '🧸', item: '一隻恐龍玩偶', line: '🧸 買了一隻恐龍玩偶當紀念！' },
};

/** 遊客看到你時會說的話 */
const VISITOR_TO_PLAYER = [
  '💬 你好～你也來玩嗎？',
  '💬 這裡好好玩喔！',
  '💬 你看過恐龍寶寶了嗎？',
  '💬 那邊的冰淇淋很好吃！',
  '💬 等一下小丑會表演喔',
  '💬 我剛剛拍到好可愛的照片！',
  '💬 今天天氣真好～',
];
const KID_TO_PLAYER = ['💬 你看！那邊有恐龍！', '💬 我最喜歡暴龍了！', '💬 我想要那個氣球！', '💬 嗨嗨～'];
const GREET_REPLIES = [
  '👋 你好！祝你玩得開心！',
  '👋 嗨～今天人好多喔',
  '👋 你好你好！一起逛吧',
  '👋 哈囉！動物區那邊很好看喔',
  '👋 你好！你最喜歡哪一隻？',
];

export const playerVisitMethods = {
  /** 進入第一人稱：你就是一位遊客。同一天裡出去再回來，任務會接著算 */
  startPlayerVisit(this: ParkEngine): void {
    const pv = this.playerVisit;
    if (pv.day !== this.parkDay || pv.done) {
      this.playerVisit = createPlayerVisitState();
      this.playerVisit.day = this.parkDay;
      this.callbacks.onToast('🎟️ 你現在是遊客了！走走逛逛，完成左邊的遊園任務。靠近動物、商店、小丑或其他遊客，按 E 或畫面上的按鈕互動', 'info');
    } else {
      this.callbacks.onToast('🎟️ 歡迎回來！遊園任務接著算', 'info');
    }
    this.playerVisit.target = null;
  },

  updatePlayerVisit(this: ParkEngine, dt: number): void {
    const pv = this.playerVisit;
    if (pv.day < 0) return;
    const cam = this.camera.position;

    // 心情慢慢回到平常
    if (pv.happy > 55) pv.happy = Math.max(55, pv.happy - dt * 0.08);

    // 站在正在表演的小丑旁邊看幾秒，就算看過表演
    let nearShow = false;
    for (const s of this.staff) {
      if (s.role !== 'performer' || (s.performTimer ?? 0) <= 0) continue;
      const dx = s.mesh.position.x - cam.x;
      const dz = s.mesh.position.z - cam.z;
      if (dx * dx + dz * dz < 100) nearShow = true;
    }
    if (nearShow && !pv.showDone) {
      pv.showSeconds += dt;
      if (pv.showSeconds >= 4) {
        pv.showDone = true;
        pv.happy = Math.min(100, pv.happy + 12);
        this.callbacks.onToast('🤡 你看了小丑表演！好好笑', 'success');
        this.checkPlayerVisitDone();
        this.emitSnapshot();
      }
    }

    // 找身邊可以互動的東西
    pv.scanTimer -= dt;
    if (pv.scanTimer <= 0) {
      pv.scanTimer = 0.25;
      const t = this.findPlayerTarget();
      const key = t?.key ?? '';
      if (key !== (pv.target?.key ?? '')) {
        pv.target = t;
        this.emitSnapshot();
      } else {
        pv.target = t;
      }
    }

    // 旁邊的遊客偶爾會跟你說話
    pv.ambientTimer -= dt;
    if (pv.ambientTimer <= 0) {
      pv.ambientTimer = 6 + Math.random() * 6;
      let best: (typeof this.visitors)[number] | null = null;
      let bd = 4.5 * 4.5;
      for (const v of this.visitors) {
        const dx = v.mesh.position.x - cam.x;
        const dz = v.mesh.position.z - cam.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bd) {
          bd = d2;
          best = v;
        }
      }
      if (best) {
        const kidTalks = best.kidCount > 0 && Math.random() < 0.5;
        best.mesh.rotation.y = Math.atan2(cam.x - best.mesh.position.x, cam.z - best.mesh.position.z);
        this.spawnPopup(best.mesh.position, kidTalks ? pick(KID_TO_PLAYER) : pick(VISITOR_TO_PLAYER), 'chat');
      }
    }
  },

  /** 玩家（當遊客時）有沒有站在旁邊看 */
  isPlayerWatching(this: ParkEngine, pos: THREE.Vector3): boolean {
    if (this.cameraMode !== 'first_person') return false;
    const dx = pos.x - this.camera.position.x;
    const dz = pos.z - this.camera.position.z;
    return dx * dx + dz * dz < 100;
  },

  findPlayerTarget(this: ParkEngine): PlayerTarget | null {
    const cam = this.camera.position;
    const fx = -Math.sin(this.fpYaw);
    const fz = -Math.cos(this.fpYaw);
    let best: PlayerTarget | null = null;
    let bestScore = Infinity;

    const consider = (t: PlayerTarget, range: number, needFacing: boolean, weight = 1) => {
      const dx = t.pos.x - cam.x;
      const dz = t.pos.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range) return;
      const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
      if (needFacing && dot < 0.35) return;
      const score = dist * weight * (dot > 0.75 ? 1 : dot > 0.35 ? 1.6 : 3);
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    };

    // 其他遊客（很近才打招呼）
    for (const v of this.visitors) {
      if (this.playerVisit.greeted.has(v.id)) continue;
      consider(
        { key: `v${v.id}`, kind: 'visitor', icon: '👋', label: v.groupSize > 1 ? '跟這一家人打招呼' : '跟這位遊客打招呼', pos: v.mesh.position, id: v.id, name: '' },
        2.6,
        false,
        0.8
      );
    }
    // 小丑
    for (const s of this.staff) {
      if (s.role !== 'performer') continue;
      const showing = (s.performTimer ?? 0) > 0;
      consider(
        showing
          ? { key: `show${s.id}`, kind: 'show', icon: '👏', label: '幫小丑拍手', pos: s.mesh.position, id: s.id, name: '小丑' }
          : { key: `clown${s.id}`, kind: 'clown', icon: '🤡', label: '請小丑表演給你看', pos: s.mesh.position, id: s.id, name: '小丑' },
        showing ? 9 : 4.5,
        !showing,
        0.7
      );
    }
    // 商店
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const c = this.grid[gx]?.[gz];
        if (!c || c.type !== 'facility' || !c.facilityKey) continue;
        const item = SHOP_ITEMS[c.facilityKey];
        if (!item || FACILITY_CONFIGS[c.facilityKey]?.category !== 'shop') continue;
        consider(
          {
            key: `shop${gx},${gz}`,
            kind: 'shop',
            icon: item.icon,
            label: `在${FACILITY_CONFIGS[c.facilityKey].name}買${item.item}`,
            pos: gridToWorld(gx, gz),
            id: gx * 1000 + gz,
            name: FACILITY_CONFIGS[c.facilityKey].name,
            facilityKey: c.facilityKey,
          },
          4.2,
          true
        );
      }
    }
    // 恐龍
    for (const d of this.dinosaurs) {
      const baby = d.growth < 100;
      consider(
        {
          key: `d${d.id}`,
          kind: baby ? 'baby' : 'dino',
          icon: baby ? '🍼' : '🦖',
          label: baby ? `看${d.config.name}寶寶` : `看${d.config.name}`,
          pos: d.mesh.position,
          id: d.id,
          name: d.config.name,
        },
        15,
        true,
        1.1
      );
    }
    // 動物
    for (const a of this.animals) {
      consider(
        {
          key: `a${a.id}`,
          kind: 'animal',
          icon: '👀',
          label: `看${a.config.name}`,
          pos: a.mesh.position,
          id: a.id,
          name: a.config.name,
          animalKind: a.kind,
        },
        9,
        true
      );
    }
    return best;
  },

  /** 按 E 或畫面上的按鈕：跟身邊的東西互動 */
  playerInteract(this: ParkEngine): void {
    if (this.cameraMode !== 'first_person') return;
    const pv = this.playerVisit;
    const t = pv.target ?? this.findPlayerTarget();
    if (!t) {
      this.callbacks.onToast('附近沒有可以互動的東西，走近動物、恐龍、商店、小丑或其他遊客試試', 'info');
      return;
    }
    const cam = this.camera.position;
    switch (t.kind) {
      case 'animal': {
        const a = this.animals.find((x) => x.id === t.id);
        if (!a) break;
        const lines = planAnimalChatter(a.kind, false, true);
        this.spawnPopup(a.mesh.position, lines[0]?.text ?? `😮 ${a.config.name}好可愛！`, 'chat');
        if (!pv.seenAnimals.has(a.kind)) {
          pv.seenAnimals.add(a.kind);
          pv.happy = Math.min(100, pv.happy + 6);
          this.callbacks.onToast(`👀 你看了${a.config.name}（已經看了 ${pv.seenAnimals.size} 種動物）`, 'success');
        } else {
          pv.happy = Math.min(100, pv.happy + 1);
        }
        break;
      }
      case 'dino':
      case 'baby': {
        const d = this.dinosaurs.find((x) => x.id === t.id);
        if (!d) break;
        const baby = d.growth < 100;
        const line = baby
          ? pick([`🍼 ${d.config.name}寶寶好可愛！`, `🥰 好小一隻的${d.config.name}！`, `🍼 ${d.config.name}寶寶在看我耶！`])
          : pick([`🦖 哇！${d.config.name}好大！`, `😮 ${d.config.name}比我想的還要大！`, `📢 ${d.config.name}在叫耶！`]);
        this.spawnPopup(d.mesh.position, line, 'chat');
        this.soundEffects.playDinoFeed(d.type, d.mesh.position, d.mesh);
        if (baby && !pv.babySeen) {
          pv.babySeen = true;
          pv.happy = Math.min(100, pv.happy + 10);
          this.callbacks.onToast(`🍼 你看到了${d.config.name}寶寶！`, 'success');
        } else if (!baby && !pv.seenDinos.has(d.type)) {
          pv.seenDinos.add(d.type);
          pv.happy = Math.min(100, pv.happy + 8);
          this.callbacks.onToast(`🦖 你看了${d.config.name}！`, 'success');
        }
        break;
      }
      case 'shop': {
        const item = t.facilityKey ? SHOP_ITEMS[t.facilityKey] : undefined;
        if (!item) break;
        this.spawnPopup(t.pos, item.line, 'chat');
        pv.shopBought++;
        pv.happy = Math.min(100, pv.happy + 8);
        this.callbacks.onToast(`${item.icon} 你在${t.name}買了${item.item}（園長自己的店，不用付錢）`, 'success');
        break;
      }
      case 'show': {
        const s = this.staff.find((x) => x.id === t.id);
        if (s) this.spawnPopup(s.mesh.position, '👏 好棒！再來一個！', 'chat');
        pv.happy = Math.min(100, pv.happy + 2);
        break;
      }
      case 'clown': {
        const s = this.staff.find((x) => x.id === t.id);
        if (!s) break;
        if ((s.performTimer ?? 0) > 0) break;
        s.path = [];
        s.performNext = true;
        s.workTimer = 0;
        this.spawnPopup(s.mesh.position, '🤡 好啊！馬上表演給你看！', 'chat');
        break;
      }
      case 'visitor': {
        const v = this.visitors.find((x) => x.id === t.id);
        if (!v) break;
        v.mesh.rotation.y = Math.atan2(cam.x - v.mesh.position.x, cam.z - v.mesh.position.z);
        this.spawnPopup(v.mesh.position, pick(GREET_REPLIES), 'chat');
        pv.greeted.add(v.id);
        pv.happy = Math.min(100, pv.happy + 3);
        break;
      }
    }
    pv.target = null;
    pv.scanTimer = 0;
    this.checkPlayerVisitDone();
    this.emitSnapshot();
  },

  playerTookPhoto(this: ParkEngine): void {
    const pv = this.playerVisit;
    if (pv.day < 0) return;
    pv.photos++;
    pv.happy = Math.min(100, pv.happy + 2);
    this.checkPlayerVisitDone();
    this.emitSnapshot();
  },

  getPlayerVisitTasks(this: ParkEngine): VisitTaskSnapshot[] {
    const pv = this.playerVisit;
    const animalKinds = new Set(this.animals.map((a) => a.kind)).size;
    const hasAdultDino = this.dinosaurs.some((d) => d.growth >= 100);
    const hasBaby = this.dinosaurs.some((d) => d.growth < 100);
    let hasShop = false;
    for (let gx = 0; gx < GRID_SIZE && !hasShop; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const c = this.grid[gx]?.[gz];
        if (c?.type === 'facility' && c.facilityKey && SHOP_ITEMS[c.facilityKey]) {
          hasShop = true;
          break;
        }
      }
    }
    const hasClown = this.staff.some((s) => s.role === 'performer');
    const task = (key: VisitTaskKey, icon: string, label: string, cur: number, need: number, available: boolean, hint: string) => ({
      key,
      icon,
      label,
      cur: Math.min(cur, need),
      need,
      available,
      hint: available ? '' : hint,
    });
    return [
      task('animals', '👀', '看不同的動物', pv.seenAnimals.size, Math.max(1, Math.min(3, animalKinds)), animalKinds > 0, '園裡還沒有動物'),
      task('dino', '🦖', '看大恐龍', pv.seenDinos.size, 1, hasAdultDino || pv.seenDinos.size > 0, '園裡還沒有大恐龍'),
      task('baby', '🍼', '看恐龍寶寶', pv.babySeen ? 1 : 0, 1, hasBaby || pv.babySeen, '現在沒有恐龍寶寶'),
      task('shop', '🍦', '在商店買點心或紀念品', pv.shopBought, 1, hasShop || pv.shopBought > 0, '園裡還沒有商店'),
      task('show', '🤡', '看小丑表演', pv.showDone ? 1 : 0, 1, hasClown || pv.showDone, '還沒有請小丑表演員'),
      task('photo', '📸', '拍照', pv.photos, 3, true, ''),
      task('greet', '👋', '跟遊客打招呼', pv.greeted.size, 2, true, ''),
    ];
  },

  checkPlayerVisitDone(this: ParkEngine): void {
    const pv = this.playerVisit;
    if (pv.done || pv.day < 0) return;
    const tasks = this.getPlayerVisitTasks().filter((t) => t.available);
    if (tasks.length === 0 || tasks.some((t) => t.cur < t.need)) return;
    pv.done = true;
    pv.happy = 100;
    this.money += VISIT_REWARD;
    this.addDiary('visit', `園長親自當遊客逛了一圈，完成全部 ${tasks.length} 項遊園任務，遊客口耳相傳，園區收到 $${VISIT_REWARD} 好評獎勵`);
    this.callbacks.onToast(`🎉 遊園任務全部完成！你逛得很開心，園區口碑變好，收到 $${VISIT_REWARD} 獎勵`, 'success');
    this.spawnPopup(this.camera.position.clone().add(new THREE.Vector3(-Math.sin(this.fpYaw) * 3, -1.2, -Math.cos(this.fpYaw) * 3)), `🎉 遊園任務完成！+$${VISIT_REWARD}`, 'ticket');
  },

  getPlayerVisitSnapshot(this: ParkEngine): PlayerVisitSnapshot {
    const pv = this.playerVisit;
    const tasks = pv.day < 0 ? [] : this.getPlayerVisitTasks();
    const t = pv.target;
    return {
      active: pv.day >= 0,
      happy: Math.round(pv.happy),
      tasks,
      nearby: t ? { kind: t.kind, icon: t.icon, label: t.label } : null,
      done: pv.done,
      doneCount: tasks.filter((x) => x.available && x.cur >= x.need).length,
      totalCount: tasks.filter((x) => x.available).length,
      reward: VISIT_REWARD,
    };
  },
};

export type PlayerVisitMethods = typeof playerVisitMethods;
