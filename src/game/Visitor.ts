import * as THREE from 'three';
import type { ChatLine } from './animalChatter';
import { VisitorExclaimKind } from './soundEffects';
import { AnimalEntity, DinoEntity, FacilityConfig, FacilityKey, VisitorEntity, VisitorFan } from './types';

export interface VisitorInit {
  id: number;
  mesh: THREE.Group;
  entryWorld: THREE.Vector3;
  /** 親子團的其他成員（大人帶的小朋友、另一位大人） */
  family?: FamilyMember[];
}

/** 親子團的成員：跟在帶隊大人旁邊走 */
export interface FamilyMember {
  mesh: THREE.Group;
  kid: boolean;
  /** 站在帶隊大人旁邊的位置（右邊、後面） */
  side: number;
  back: number;
  phase: number;
}

const _famTarget = new THREE.Vector3();
const _famDir = new THREE.Vector3();

export interface FacilityInteractionOutcome {
  revenue: number;
  isShopPurchase: boolean;
  popups: Array<{ text: string; variant: 'ticket' | 'shop' }>;
}

export interface DinoViewingOutcome {
  earned: number;
  reaction: VisitorExclaimKind;
  isHighPopularity: boolean;
  exclaimPopup: string | null;
}

export class Visitor implements VisitorEntity {
  public id: number;
  public mesh: THREE.Group;
  public state: VisitorEntity['state'];
  public path: THREE.Vector3[];
  public targetDinoId: number | null = null;
  public targetAnimalId: number | null = null;
  public targetFacility: { gx: number; gz: number; key: FacilityKey } | null = null;
  public waitTimer = 0;
  public viewsLeft: number;
  public speed: number;
  public animPhase: number;
  public thirst: number;
  public hunger: number;
  public toilet: number;
  public fatigue: number;
  public guided = false;
  public desireGift: boolean;
  public excitement = 60;
  /** 最想看什麼：動物迷、恐龍迷、兩種都愛 */
  public fan: VisitorFan;
  /** 已經坐過摩天輪 */
  public rodeWheel = false;
  /** 親子團的其他成員；一般遊客是空的 */
  public family: FamilyMember[];
  /** 正在圍觀哪一位小丑表演員 */
  public watchingStaffId: number | null = null;
  /** 拍照：剩下的秒數（0 = 沒在拍） */
  public photoTime = 0;
  /** 這一站已經拍過照 */
  public photoTaken = false;
  /** 在動物前面接下來要說的話 */
  public chatQueue: ChatLine[] = [];

  constructor(init: VisitorInit) {
    this.id = init.id;
    this.mesh = init.mesh;
    this.state = 'entering';
    this.path = [init.entryWorld.clone()];
    this.family = init.family ?? [];
    this.viewsLeft = 2 + Math.floor(Math.random() * 2);
    this.speed = 2.35 + Math.random() * 0.55;
    this.animPhase = Math.random() * Math.PI * 2;
    this.thirst = 25 + Math.random() * 35;
    this.hunger = 20 + Math.random() * 35;
    this.toilet = 15 + Math.random() * 35;
    this.fatigue = 10 + Math.random() * 25;
    this.desireGift = Math.random() < 0.55;
    const r = Math.random();
    this.fan = r < 0.4 ? 'animal' : r < 0.7 ? 'dino' : 'both';
  }

  /** 這一團有幾個人（一般遊客是 1） */
  public get groupSize(): number {
    return 1 + this.family.length;
  }

  public get kidCount(): number {
    return this.family.filter((m) => m.kid).length;
  }

  /** 一起買東西、一起看：每多一個人收入多一些 */
  public get spendFactor(): number {
    let f = 1;
    for (const m of this.family) f += m.kid ? 0.6 : 0.85;
    return f;
  }

  /** 小朋友看到動物或恐龍時會叫出來 */
  private kidExclaim(kind: 'animal' | 'dino', icon: string): string | null {
    if (this.kidCount === 0 || Math.random() > 0.4) return null;
    const lines =
      kind === 'animal'
        ? [`🧒 ${icon} 哇！好可愛！`, `👧 ${icon} 爸爸你看！`, `🧒 ${icon} 我想摸摸看！`]
        : [`🧒 ${icon} 好大的恐龍！`, `👧 ${icon} 媽媽牠在動！`, `🧒 ${icon} 我長大要養恐龍！`];
    return lines[Math.floor(Math.random() * lines.length)];
  }

  /** 每一幀讓親子團成員跟著帶隊大人走 */
  public updateFamily(dt: number): void {
    if (this.family.length === 0) return;
    const lead = this.mesh;
    const yaw = lead.rotation.y;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const watching = this.state === 'viewing' || (this.state === 'watching_show' && this.path.length === 0);
    const leaderStill = watching || this.state === 'using_facility';
    for (const m of this.family) {
      // 帶隊大人面向 +z，右邊 = (cos, -sin)，後面 = (-sin, -cos)
      _famTarget.set(
        lead.position.x + cos * m.side - sin * m.back,
        0,
        lead.position.z - sin * m.side - cos * m.back
      );
      _famDir.subVectors(_famTarget, m.mesh.position);
      _famDir.y = 0;
      const dist = _famDir.length();
      const moving = dist > 0.06;
      if (dist > 4) {
        m.mesh.position.x = _famTarget.x;
        m.mesh.position.z = _famTarget.z;
      } else if (moving) {
        const step = Math.min(dist, (this.speed * 1.25 + dist * 1.5) * dt);
        _famDir.normalize();
        m.mesh.position.addScaledVector(_famDir, step);
        if (dist > 0.25) m.mesh.rotation.y = Math.atan2(_famDir.x, _famDir.z);
      }
      if (!moving || dist <= 0.25) {
        // 停下來時跟帶隊大人看同一個方向
        let diff = yaw - m.mesh.rotation.y;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        m.mesh.rotation.y += diff * Math.min(1, dt * 6);
      }
      m.phase += dt * (m.kid ? 13 : 10);
      const swing = moving ? Math.sin(m.phase) * (m.kid ? 0.6 : 0.48) : 0;
      const legs = m.mesh.userData.legs as THREE.Object3D[] | undefined;
      const arms = m.mesh.userData.arms as THREE.Object3D[] | undefined;
      if (legs && legs.length === 2) {
        legs[0].rotation.x = swing;
        legs[1].rotation.x = -swing;
      }
      if (arms && arms.length === 2) {
        arms[0].rotation.x = -swing * 0.68;
        // 拿氣球的手舉高一點
        arms[1].rotation.x = m.mesh.userData.balloon ? -0.5 : swing * 0.68;
      }
      // 小朋友看動物時會開心地跳
      if (m.kid && leaderStill && watching) {
        m.mesh.position.y = Math.abs(Math.sin(m.phase * 0.55)) * 0.18;
      } else if (m.kid && moving) {
        m.mesh.position.y = Math.abs(Math.sin(m.phase)) * 0.04;
      } else {
        m.mesh.position.y = 0;
      }
      const balloon = m.mesh.userData.balloon as THREE.Object3D | undefined;
      if (balloon) balloon.rotation.z = Math.sin(m.phase * 0.25) * 0.12;
    }
  }

  /** 看到自己最想看的種類，會特別開心 */
  public isFavorite(kind: 'animal' | 'dino'): boolean {
    return this.fan === 'both' || this.fan === kind;
  }

  public updateNeeds(dt: number): void {
    this.animPhase += dt * 10;
    this.thirst = Math.min(100, this.thirst + dt * 2.2);
    // 帶小朋友的團比較容易餓、比較容易累
    const kidMult = this.kidCount > 0 ? 1.2 : 1;
    this.hunger = Math.min(100, this.hunger + dt * 1.9 * kidMult);
    this.toilet = Math.min(100, this.toilet + dt * 1.8);
    this.fatigue = Math.min(100, this.fatigue + dt * 1.55 * kidMult);
    // 又渴又餓又累，心情會慢慢變差
    const worst = Math.max(this.thirst, this.hunger, this.toilet, this.fatigue);
    if (worst > 85) this.excitement = Math.max(5, this.excitement - dt * 1.2);
  }

  public updateWalkMotion(): void {
    const legs = this.mesh.userData.legs as THREE.Object3D[] | undefined;
    const arms = this.mesh.userData.arms as THREE.Object3D[] | undefined;
    const isMoving =
      this.state !== 'viewing' &&
      this.state !== 'using_facility' &&
      !(this.state === 'watching_show' && this.path.length === 0);
    const swing = isMoving ? Math.sin(this.animPhase) * 0.48 : 0;

    if (legs && legs.length === 2) {
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
    }
    if (arms && arms.length === 2) {
      arms[0].rotation.x = -swing * 0.68;
      arms[1].rotation.x = swing * 0.68;
    }
  }

  /**
   * 遊客抵達設施或商店時的互動邏輯：滿足需求並回傳消費結果供 ParkEngine 觸發購買事件
   */
  public interactWithFacility(
    fCfg: FacilityConfig,
    facilityWorld: THREE.Vector3
  ): FacilityInteractionOutcome {
    this.state = 'using_facility';
    this.waitTimer = 1.3;
    this.mesh.rotation.y = Math.atan2(
      facilityWorld.x - this.mesh.position.x,
      facilityWorld.z - this.mesh.position.z
    );

    const popups: Array<{ text: string; variant: 'ticket' | 'shop' }> = [];

    if (fCfg.needType === 'thirst') this.thirst = 0;
    if (fCfg.needType === 'hunger') this.hunger = 0;
    if (fCfg.needType === 'toilet') this.toilet = 0;
    if (fCfg.needType === 'souvenir') this.desireGift = false;
    if (fCfg.needType === 'medical') {
      this.fatigue = 0;
      popups.push({ text: '🩺 護理站照護', variant: 'shop' });
    }
    if (fCfg.needType === 'service') {
      this.guided = true;
      this.viewsLeft += 1;
    }
    if (fCfg.needType === 'ride') {
      // 摩天輪：坐比較久，看整座樂園
      this.rodeWheel = true;
      this.waitTimer = 4.5;
      this.fatigue = Math.max(0, this.fatigue - 12);
      this.excitement = Math.min(100, this.excitement + 18);
      popups.push({ text: '🎡 好高！看得到整座樂園', variant: 'shop' });
    }
    if (fCfg.needType === 'relax') {
      // 噴泉：坐下來休息、拍照
      this.waitTimer = 2.6;
      this.fatigue = Math.max(0, this.fatigue - 40);
      this.excitement = Math.min(100, this.excitement + 6);
      popups.push({ text: '⛲ 休息一下、拍張照', variant: 'shop' });
    }

    // 親子團每個人都會買一份
    const revenue = fCfg.revenue > 0 ? Math.round(fCfg.revenue * this.spendFactor) : 0;
    if (revenue > 0) {
      const who = this.groupSize > 1 ? `（${this.groupSize} 人份）` : '';
      popups.push({ text: `+$${revenue} ${fCfg.name}${who}`, variant: 'shop' });
    }

    const isShopPurchase = fCfg.category === 'shop' || fCfg.revenue > 0;
    if (fCfg.category === 'shop') {
      this.excitement = Math.min(100, this.excitement + 10);
    } else if (fCfg.key === 'waveexhibit') {
      this.excitement = Math.min(100, this.excitement + 14);
    }

    this.targetFacility = null;
    return { revenue, isShopPurchase, popups };
  }

  /**
   * 遊客觀賞恐龍時的互動邏輯：計算收益與驚喜／愉悅評價，由 ParkEngine 事件監聽器觸發對應音效
   */
  public interactWithDinosaur(
    dino: DinoEntity,
    parkSatisfaction: number
  ): DinoViewingOutcome {
    const satFactor = 0.72 + (parkSatisfaction / 100) * 0.52;
    const perfFactor = 0.55 + (dino.performanceScore / 100) * 0.65;
    const earned = Math.round(dino.config.income * satFactor * perfFactor * this.spendFactor);

    dino.totalViews += 1;
    dino.totalRevenue += earned;

    let reaction: VisitorExclaimKind = 'delight';
    let exclaimPopup: string | null = null;
    const isHighPopularity = dino.popularity >= 78 && dino.performanceScore >= 65;
    if (this.fan === 'dino') {
      this.excitement = Math.min(100, this.excitement + 6);
      if (Math.random() < 0.25) exclaimPopup = '🦖 我最愛恐龍了！';
    }

    if (dino.performanceScore < 50) {
      reaction = 'mild';
      this.excitement = Math.max(25, this.excitement - 8);
    } else if (dino.popularity >= 84 && dino.performanceScore >= 75) {
      reaction = 'awe';
      this.excitement = Math.min(100, this.excitement + 16);
      if (Math.random() < 0.45) {
        exclaimPopup = dino.config.diet === '肉食' ? '🤩 太震撼了！' : '✨ 好壯觀！';
      }
    } else {
      reaction = 'delight';
      this.excitement = Math.min(100, this.excitement + 8);
      if (isHighPopularity && Math.random() < 0.35) {
        exclaimPopup = '😊 好精采！';
      }
    }
    if (reaction !== 'mild') exclaimPopup = this.kidExclaim('dino', '🦖') ?? exclaimPopup;
    // 恐龍寶寶：遊客認得出來，會特別開心
    if (dino.growth < 100) {
      this.excitement = Math.min(100, this.excitement + 5);
      if (Math.random() < 0.6) {
        const lines = ['🍼 好可愛的恐龍寶寶！', '🐣 是剛出生的小恐龍耶', `🍼 ${dino.config.name}寶寶好小一隻`];
        exclaimPopup = lines[Math.floor(Math.random() * lines.length)];
      }
    }

    return { earned, reaction, isHighPopularity, exclaimPopup };
  }

  /**
   * 遊客觀賞動物：收益看園區滿意度與動物的快樂度，正在表演時加倍
   */
  public interactWithAnimal(animal: AnimalEntity, parkSatisfaction: number): DinoViewingOutcome {
    const satFactor = 0.72 + (parkSatisfaction / 100) * 0.52;
    const moodFactor = 0.55 + (animal.happiness / 100) * 0.65;
    const showBonus = animal.showTimer > 0 ? 1.6 : 1;
    // 動物寶寶特別可愛，遊客看了更願意掏錢
    const babyBonus = animal.growth < 100 ? 1.3 : 1;
    const earned = Math.max(
      1,
      Math.round(animal.config.income * 0.55 * satFactor * moodFactor * showBonus * babyBonus * this.spendFactor)
    );

    animal.totalViews += 1;
    animal.totalRevenue += earned;

    let reaction: VisitorExclaimKind = 'delight';
    let exclaimPopup: string | null = null;
    if (this.fan === 'animal') {
      this.excitement = Math.min(100, this.excitement + 6);
      if (Math.random() < 0.25) exclaimPopup = `${animal.config.icon} 我最愛動物了！`;
    }
    if (animal.showTimer > 0) {
      reaction = 'awe';
      this.excitement = Math.min(100, this.excitement + 14);
      exclaimPopup = `${animal.config.show.icon} 好厲害！`;
    } else if (animal.happiness < 45) {
      reaction = 'mild';
      this.excitement = Math.max(25, this.excitement - 6);
    } else {
      this.excitement = Math.min(100, this.excitement + 7);
      if (animal.happiness >= 80 && Math.random() < 0.3) exclaimPopup = '😊 好可愛！';
    }
    if (reaction !== 'mild' && animal.showTimer <= 0) {
      exclaimPopup = this.kidExclaim('animal', animal.config.icon) ?? exclaimPopup;
    }
    return { earned, reaction, isHighPopularity: animal.happiness >= 80, exclaimPopup };
  }
}
