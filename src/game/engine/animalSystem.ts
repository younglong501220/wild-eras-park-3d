import * as THREE from 'three';

import { GRID_SIZE } from '../config';
import { zoneOf } from '../land';
import { gridToWorld } from '../worldBuilder';
import { createAnimalModel } from '../animals/animalModels';
import {
  ANIMAL_SHOW_COOLDOWN,
  ANIMAL_SPECIES,
  AnimalKind,
  BIOME_CONFIGS,
  BiomeKey,
  isAnimalKind,
  isBiomeKey,
} from '../animals/animalSpecies';
import { AnimalEntity, AnimalSnapshot } from '../types';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A } from './shared';

const PET_NAMES = [
  '小寶', '阿福', '豆豆', '球球', '米樂', '咕咕', '奇奇', '多多', '皮皮', '圓仔',
  '阿吉', '小滿', '可可', '樂樂', '妞妞', '胖達', '阿布', '團團', '星星', '花生',
  '麻糬', '布丁', '芋圓', '湯圓', '貝果', '饅頭', '黑糖', '雪花', '小虎', '阿金',
];

export interface SavedAnimal {
  kind: AnimalKind;
  gx: number;
  gz: number;
  hunger?: number;
  happiness?: number;
  totalViews?: number;
  totalRevenue?: number;
  name?: string;
  gender?: '♂' | '♀';
  /** 0-100，沒有就當成年 */
  growth?: number;
}

const cellKey = (gx: number, gz: number) => `${gx},${gz}`;

function hash2(gx: number, gz: number): number {
  const h = Math.sin(gx * 127.1 + gz * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

/** 依地形在格子上放一點裝飾（樹、雪堆、水面、石頭） */
function createBiomeDecor(biome: BiomeKey, gx: number, gz: number): THREE.Object3D | null {
  const pos = gridToWorld(gx, gz);
  const g = new THREE.Group();
  g.position.set(pos.x, 0, pos.z);
  const r = hash2(gx, gz);

  if (biome === 'water') {
    const water = new THREE.Mesh(
      new THREE.BoxGeometry(1.96, 0.05, 1.96),
      new THREE.MeshStandardMaterial({ color: 0x5fb4ea, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.82 })
    );
    water.position.y = 0.02;
    water.receiveShadow = true;
    g.add(water);
    if (r > 0.6) {
      const lily = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.02, 10),
        new THREE.MeshStandardMaterial({ color: 0x3f9b3a, roughness: 0.7 })
      );
      lily.position.set((r - 0.8) * 2, 0.06, (0.5 - r) * 1.4);
      g.add(lily);
    }
  } else if (biome === 'forest') {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
    if (r < 0.4) {
      // 竹子
      const bambooMat = new THREE.MeshStandardMaterial({ color: 0x7fb23a, roughness: 0.7 });
      for (let i = 0; i < 4; i++) {
        const h = 1.4 + ((r * 10 + i) % 1) * 0.8;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, h, 6), bambooMat);
        stalk.position.set(-0.6 + i * 0.12, h / 2, -0.6 + (i % 2) * 0.15);
        stalk.castShadow = true;
        g.add(stalk);
      }
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.8, 6), trunkMat);
      trunk.position.set(0.55, 0.4, -0.55);
      trunk.castShadow = true;
      g.add(trunk);
      const leafColor = r > 0.8 ? 0xf9a8d4 : r > 0.6 ? 0x2f7d32 : 0x1f5f28;
      const crown = new THREE.Mesh(
        r > 0.6 && r <= 0.8 ? new THREE.ConeGeometry(0.5, 1.1, 7) : new THREE.IcosahedronGeometry(0.55, 0),
        new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.8, flatShading: true })
      );
      crown.position.set(0.55, 1.25, -0.55);
      crown.castShadow = true;
      g.add(crown);
    }
  } else if (biome === 'ice') {
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowMat);
    mound.position.set((r - 0.5) * 1.2, 0, (0.5 - r) * 1.0);
    mound.scale.set(1, 0.45, 1);
    mound.castShadow = true;
    g.add(mound);
    if (r > 0.55) {
      const ice = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.3, 0.3),
        new THREE.MeshStandardMaterial({ color: 0xbfe6f5, roughness: 0.15, transparent: true, opacity: 0.85 })
      );
      ice.position.set(-0.5, 0.15, 0.5);
      ice.rotation.y = r * 3;
      g.add(ice);
    }
  } else if (biome === 'savanna') {
    if (r > 0.45) {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: 0xa88a5a, roughness: 0.95, flatShading: true })
      );
      rock.position.set((r - 0.7) * 1.4, 0.12, (r - 0.4) * 1.2);
      rock.castShadow = true;
      g.add(rock);
    }
    if (r < 0.3) {
      const bush = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.25, 0),
        new THREE.MeshStandardMaterial({ color: 0x9a8a3a, roughness: 0.9, flatShading: true })
      );
      bush.position.set(0.5, 0.18, 0.4);
      bush.scale.set(1.3, 0.7, 1.1);
      g.add(bush);
    }
  } else {
    return null;
  }
  return g;
}

function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    }
  });
}

export const animalSystemMethods = {
  // ---------------------------------------------------------------------------
  // 地形
  // ---------------------------------------------------------------------------
  getBiome(this: ParkEngine, gx: number, gz: number): BiomeKey {
    return this.biomeMap.get(cellKey(gx, gz)) ?? 'grass';
  },
  isWaterCell(this: ParkEngine, gx: number, gz: number): boolean {
    return this.biomeMap.get(cellKey(gx, gz)) === 'water';
  },
  isAnimalZoneCell(this: ParkEngine, gx: number, gz: number): boolean {
    return zoneOf(gx) === 'animal' && this.isCellOwned(gx, gz);
  },
  getBiomeTileMaterial(this: ParkEngine, biome: BiomeKey, gx: number, gz: number): THREE.Material {
    if (!this.biomeTileMats) {
      const mats = {} as Record<BiomeKey, [THREE.Material, THREE.Material]>;
      for (const key of Object.keys(BIOME_CONFIGS) as BiomeKey[]) {
        const [a, b] = BIOME_CONFIGS[key].colors;
        const rough = key === 'ice' ? 0.5 : key === 'water' ? 0.3 : 0.88;
        mats[key] = [
          new THREE.MeshStandardMaterial({ color: a, roughness: rough }),
          new THREE.MeshStandardMaterial({ color: b, roughness: rough }),
        ];
      }
      this.biomeTileMats = mats;
    }
    return this.biomeTileMats[biome][(gx + gz) % 2];
  },
  /** 重畫一格的地形裝飾 */
  refreshBiomeDecor(this: ParkEngine, gx: number, gz: number): void {
    const key = cellKey(gx, gz);
    const old = this.biomeDecor.get(key);
    if (old) {
      this.scene.remove(old);
      disposeObject(old);
      this.biomeDecor.delete(key);
    }
    const biome = this.getBiome(gx, gz);
    if (biome === 'grass' || !this.isAnimalZoneCell(gx, gz)) return;
    // 有柵欄或設施的格子不放裝飾
    if (this.grid[gx][gz]) return;
    const decor = createBiomeDecor(biome, gx, gz);
    if (decor) {
      this.scene.add(decor);
      this.biomeDecor.set(key, decor);
    }
  },
  refreshAllBiomeDecor(this: ParkEngine): void {
    for (const key of Array.from(this.biomeDecor.keys())) {
      const [gx, gz] = key.split(',').map(Number);
      this.refreshBiomeDecor(gx, gz);
    }
    for (const key of this.biomeMap.keys()) {
      const [gx, gz] = key.split(',').map(Number);
      this.refreshBiomeDecor(gx, gz);
    }
  },
  paintBiomeAt(this: ParkEngine, gx: number, gz: number): void {
    if (zoneOf(gx) !== 'animal') {
      this.callbacks.onToast('地形只能鋪在左邊的動物區', 'warn');
      return;
    }
    if (!this.isCellOwned(gx, gz)) {
      this.callbacks.onToast('這塊地還沒買，請先用「購買土地」買下來', 'warn');
      return;
    }
    if (this.grid[gx][gz]) {
      this.callbacks.onToast('這格有柵欄或設施，請先拆除再鋪地形', 'warn');
      return;
    }
    const biome = this.selectedBiome;
    const cfg = BIOME_CONFIGS[biome];
    if (this.getBiome(gx, gz) === biome) return;
    if (this.money < cfg.cost) {
      this.callbacks.onToast(`資金不足！鋪${cfg.name}需要 $${cfg.cost}`, 'error');
      return;
    }
    this.money -= cfg.cost;
    const key = cellKey(gx, gz);
    if (biome === 'grass') this.biomeMap.delete(key);
    else this.biomeMap.set(key, biome);
    this.notePaintedBiome(biome);
    this.refreshLandVisuals();
    this.refreshBiomeDecor(gx, gz);
    this.refreshAnimalHabitats();
    this.emitSnapshot();
  },
  // ---------------------------------------------------------------------------
  // 動物
  // ---------------------------------------------------------------------------
  findAnimalAtCell(this: ParkEngine, gx: number, gz: number): AnimalEntity | null {
    return (
      this.animals.find(
        (a) => (a.gx === gx && a.gz === gz) || (a.targetGx === gx && a.targetGz === gz)
      ) || null
    );
  },
  isCellBlockedForAnimal(this: ParkEngine, gx: number, gz: number): boolean {
    if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) return true;
    if (!this.isAnimalZoneCell(gx, gz)) return true;
    return this.grid[gx][gz] !== null;
  },
  /** 動物走得到的範圍（被柵欄、設施、主街、未購土地圍起來的區域） */
  getAnimalPenCells(this: ParkEngine, gx: number, gz: number): Set<string> {
    const pen = new Set<string>();
    if (this.isCellBlockedForAnimal(gx, gz)) return pen;
    const queue: [number, number][] = [[gx, gz]];
    pen.add(cellKey(gx, gz));
    while (queue.length > 0) {
      const [cx, cz] = queue.shift()!;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const nz = cz + dz;
        const key = cellKey(nx, nz);
        if (pen.has(key) || this.isCellBlockedForAnimal(nx, nz)) continue;
        pen.add(key);
        queue.push([nx, nz]);
      }
    }
    return pen;
  },
  /** 重新計算每隻動物的獸欄大小、地形喜好與空間是否足夠 */
  refreshAnimalHabitats(this: ParkEngine): void {
    const pens: Set<string>[] = [];
    const penOf = new Map<AnimalEntity, Set<string>>();
    for (const a of this.animals) {
      const key = cellKey(a.gx, a.gz);
      let pen = pens.find((p) => p.has(key));
      if (!pen) {
        pen = this.getAnimalPenCells(a.gx, a.gz);
        pens.push(pen);
      }
      penOf.set(a, pen);
    }
    for (const pen of pens) {
      const members = this.animals.filter((a) => penOf.get(a) === pen);
      // 用欄裡最小的格子當這個欄的代號（繁殖時用來分組）
      let penKey = '';
      let best = Infinity;
      for (const key of pen) {
        const [x, z] = key.split(',').map(Number);
        if (x * 100 + z < best) {
          best = x * 100 + z;
          penKey = key;
        }
      }
      const neededTiles = members.reduce((acc, a) => acc + a.config.minPenTiles, 0);
      for (const a of members) {
        let liked = 0;
        for (const key of pen) {
          const biome = this.biomeMap.get(key) ?? 'grass';
          if (a.config.favoriteBiomes.includes(biome)) liked++;
        }
        a.penTiles = pen.size;
        a.habitatScore = pen.size > 0 ? Math.round((liked / pen.size) * 100) : 0;
        a.mesh.userData.crowded = pen.size < neededTiles;
        a.mesh.userData.penNeed = neededTiles;
        a.mesh.userData.penMates = members.length;
        a.mesh.userData.fenced = pen.size < 60;
        a.mesh.userData.penKey = penKey;
      }
    }
  },
  placeAnimalAt(this: ParkEngine, gx: number, gz: number): void {
    const kind = this.selectedAnimalKind;
    const cfg = ANIMAL_SPECIES[kind];
    if (zoneOf(gx) !== 'animal') {
      this.callbacks.onToast('動物只能放在左邊的動物區', 'warn');
      return;
    }
    if (this.isCellBlockedForAnimal(gx, gz) || this.findAnimalAtCell(gx, gz)) {
      this.callbacks.onToast('這格不能放動物，請選動物區裡的空地', 'warn');
      return;
    }
    const needLevel = this.getAnimalLevelReq(kind);
    if (this.parkLevel < needLevel) {
      this.callbacks.onToast(`${cfg.name}要等園區升到第 ${needLevel} 級才能引進`, 'warn');
      return;
    }
    if (this.money < cfg.cost) {
      this.callbacks.onToast(`資金不足！引進${cfg.name}需要 $${cfg.cost}`, 'error');
      return;
    }
    this.money -= cfg.cost;
    const entity = this.spawnAnimal({ kind, gx, gz });
    this.addDiary('arrive', `${cfg.icon} ${cfg.name}「${entity.name}」搬進動物區`, gx, gz);
    this.refreshAnimalHabitats();
    this.soundEffects.playAnimalCall(cfg.sound, entity.mesh.position, entity.mesh, true);
    const tip =
      entity.habitatScore < 40
        ? `，牠喜歡${cfg.biomeLabel}，記得鋪地形讓牠開心`
        : '';
    this.callbacks.onToast(`歡迎${cfg.name}「${entity.name}」入住${tip}！`, 'success');
    this.recalcMetrics();
    this.emitSnapshot();
  },
  spawnAnimal(this: ParkEngine, saved: SavedAnimal): AnimalEntity {
    const cfg = ANIMAL_SPECIES[saved.kind];
    const model = createAnimalModel(saved.kind);
    const pos = gridToWorld(saved.gx, saved.gz);
    model.root.position.copy(pos);
    model.root.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(model.root);

    const entity: AnimalEntity = {
      id: this.nextId++,
      kind: saved.kind,
      config: cfg,
      model,
      mesh: model.root,
      gx: saved.gx,
      gz: saved.gz,
      targetGx: saved.gx,
      targetGz: saved.gz,
      targetWorld: pos.clone(),
      isMoving: false,
      idleTimer: 0.8 + Math.random() * 2,
      animPhase: Math.random() * Math.PI * 2,
      hunger: saved.hunger ?? 90,
      happiness: saved.happiness ?? 70,
      habitatScore: 0,
      penTiles: 0,
      showCooldown: 6,
      showTimer: 0,
      eatTimer: 0,
      totalViews: saved.totalViews ?? 0,
      totalRevenue: saved.totalRevenue ?? 0,
      vocalCooldown: 8 + Math.random() * 15,
      name: saved.name || PET_NAMES[Math.floor(Math.random() * PET_NAMES.length)],
      gender: saved.gender ?? (Math.random() < 0.5 ? '♂' : '♀'),
      prop: null,
      growth: typeof saved.growth === 'number' ? Math.max(0, Math.min(100, saved.growth)) : 100,
    };
    this.applyAnimalGrowthScale(entity);
    this.animals.push(entity);
    return entity;
  },
  removeAnimal(this: ParkEngine, animal: AnimalEntity): void {
    this.scene.remove(animal.mesh);
    this.animals = this.animals.filter((a) => a.id !== animal.id);
    for (const v of this.visitors) {
      if (v.targetAnimalId === animal.id) v.targetAnimalId = null;
    }
  },
  sellAnimal(this: ParkEngine, animalId: number): void {
    const animal = this.animals.find((a) => a.id === animalId);
    if (!animal) return;
    this.removeAnimal(animal);
    const refund = Math.floor(animal.config.cost * 0.5);
    this.money += refund;
    this.callbacks.onToast(`${animal.config.name}「${animal.name}」已送往合作動物園，退還 $${refund}`, 'info');
    this.refreshAnimalHabitats();
    this.recalcMetrics();
    this.emitSnapshot();
  },
  feedAnimal(this: ParkEngine, animalId: number, byKeeper = false): boolean {
    const animal = this.animals.find((a) => a.id === animalId);
    if (!animal) return false;
    const cost = animal.config.diet.cost;
    if (this.money < cost) {
      if (!byKeeper) this.callbacks.onToast(`資金不足！${animal.config.diet.name}要 $${cost}`, 'error');
      return false;
    }
    this.money -= cost;
    this.currentFinance.feedCost += cost;
    animal.hunger = 100;
    animal.happiness = Math.min(100, animal.happiness + (this.unlockedTechs.has('animal_premium_feed') ? 14 : 8));
    if (animal.growth < 100) animal.growth = Math.min(99, animal.growth + 8);
    animal.eatTimer = 2.6;
    animal.isMoving = false;
    this.spawnPopup(animal.mesh.position, `${animal.config.diet.icon} ${animal.config.diet.name}`, 'shop');
    this.soundEffects.playAnimalCall(animal.config.sound, animal.mesh.position, animal.mesh);
    if (!byKeeper) {
      this.callbacks.onToast(`${animal.name}吃得好開心！（-$${cost}）`, 'success');
      this.emitSnapshot();
    }
    return true;
  },
  performAnimalShow(this: ParkEngine, animalId: number): void {
    const animal = this.animals.find((a) => a.id === animalId);
    if (!animal) return;
    if (animal.showCooldown > 0) {
      this.callbacks.onToast(`${animal.name}還在休息，${Math.ceil(animal.showCooldown)} 秒後才能再表演`, 'warn');
      return;
    }
    if (animal.growth < 100) {
      this.callbacks.onToast(`${animal.name}還是寶寶，長大後才會表演`, 'warn');
      return;
    }
    if (animal.hunger < 30) {
      this.callbacks.onToast(`${animal.name}肚子太餓了，先餵牠再表演吧`, 'warn');
      return;
    }
    this.showsPerformed++;
    animal.showTimer = 4;
    const trained = this.unlockedTechs.has('animal_show_training');
    animal.showCooldown = trained ? Math.round((ANIMAL_SHOW_COOLDOWN * 2) / 3) : ANIMAL_SHOW_COOLDOWN;
    animal.isMoving = false;
    animal.happiness = Math.min(100, animal.happiness + 5);
    animal.hunger = Math.max(0, animal.hunger - 8);
    const show = animal.config.show;

    // 看到表演的遊客會打賞
    const moodFactor = 0.5 + animal.happiness / 100;
    let audience = 0;
    let tips = 0;
    for (const v of this.visitors) {
      if (v.mesh.position.distanceTo(animal.mesh.position) <= 9) {
        audience++;
        const tip = Math.round(animal.config.income * 0.4 * moodFactor);
        tips += tip;
        v.excitement = Math.min(100, (v.excitement ?? 50) + 12);
      }
    }
    const base = Math.round(animal.config.income * 0.6 * moodFactor);
    const total = Math.round((base + tips) * (this.parkLevel >= 4 ? 1.2 : 1) * (trained ? 1.5 : 1));
    this.money += total;
    this.currentFinance.ticketRevenue += total;
    this.recordRevenue(total);
    animal.totalRevenue += total;

    if (show.style === 'ball') {
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 16, 12),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
      );
      ball.userData.isShowProp = true;
      this.scene.add(ball);
      animal.prop = ball;
    }

    this.spawnPopup(animal.mesh.position, `${show.icon} ${show.name}`, 'shop');
    this.spawnPopup(animal.mesh.position.clone().setY(1.2), `+$${total} 打賞`, 'ticket');
    this.soundEffects.playAnimalCall(animal.config.sound, animal.mesh.position, animal.mesh, true);
    this.callbacks.onToast(
      audience > 0
        ? `${animal.name}表演「${show.name}」，${audience} 位遊客打賞共 $${total}！`
        : `${animal.name}表演「${show.name}」（附近沒有遊客，只拿到 $${total}）`,
      'success'
    );
    this.emitSnapshot();
  },
  // ---------------------------------------------------------------------------
  // 每幀更新
  // ---------------------------------------------------------------------------
  updateAnimals(this: ParkEngine, dt: number): void {
    const hungerRate =
      (this.unlockedTechs.has('staff_keeper_boost') ? 0.26 : 0.34) *
      (this.unlockedTechs.has('animal_premium_feed') ? 0.7 : 1);
    const enrichment = this.unlockedTechs.has('animal_enrichment') ? 8 : 0;
    // 季節和天氣的影響每種動物算一次就好
    const climateCache = new Map<string, number>();
    for (const a of this.animals) {
      a.animPhase += dt * (a.isMoving ? a.config.speed * 6 : 2.4);
      a.hunger = Math.max(0, a.hunger - dt * hungerRate);
      if (a.showCooldown > 0) a.showCooldown = Math.max(0, a.showCooldown - dt);
      this.growAnimal(a, dt);

      // 開心度慢慢靠近目標值
      let target = 30 + a.habitatScore * 0.45;
      target += a.mesh.userData.crowded ? -15 : 10;
      if (a.mesh.userData.fenced) target += 5;
      let climate = climateCache.get(a.kind);
      if (climate === undefined) {
        climate = this.getClimateAnimalMood(a.kind).delta;
        climateCache.set(a.kind, climate);
      }
      target += climate + enrichment;
      if (a.hunger > 60) target += 10;
      else if (a.hunger < 25) target -= 25;
      target = THREE.MathUtils.clamp(target, 5, 100);
      a.happiness += (target - a.happiness) * Math.min(1, dt * 0.08);

      a.vocalCooldown -= dt;
      if (a.vocalCooldown <= 0) {
        a.vocalCooldown = 18 + Math.random() * 22;
        this.soundEffects.playAnimalCall(a.config.sound, a.mesh.position, a.mesh);
      }

      const m = a.model;
      const body = m.bodyGroup;

      // 表演中
      if (a.showTimer > 0) {
        a.showTimer -= dt;
        this.animateAnimalShow(a, dt);
        if (a.showTimer <= 0) {
          a.showTimer = 0;
          this.resetAnimalPose(a);
          if (a.prop) {
            this.scene.remove(a.prop);
            disposeObject(a.prop);
            a.prop = null;
          }
          a.idleTimer = 1 + Math.random();
        }
        continue;
      }

      // 吃東西
      if (a.eatTimer > 0) {
        a.eatTimer -= dt;
        body.rotation.x = 0.18 + Math.sin(a.animPhase * 3) * 0.06;
        for (const leg of m.legs) leg.rotation.x *= 0.85;
        if (a.eatTimer <= 0) {
          a.eatTimer = 0;
          body.rotation.x = 0;
        }
        continue;
      }

      if (a.isMoving) {
        _vec3A.subVectors(a.targetWorld, a.mesh.position);
        _vec3A.y = 0;
        const dist = _vec3A.length();
        if (dist < 0.05) {
          a.mesh.position.x = a.targetWorld.x;
          a.mesh.position.z = a.targetWorld.z;
          a.gx = a.targetGx;
          a.gz = a.targetGz;
          a.isMoving = false;
          a.idleTimer = 1.5 + Math.random() * 3.5;
        } else {
          _vec3A.normalize();
          const targetAngle = Math.atan2(_vec3A.x, _vec3A.z);
          const diff = Math.atan2(
            Math.sin(targetAngle - a.mesh.rotation.y),
            Math.cos(targetAngle - a.mesh.rotation.y)
          );
          a.mesh.rotation.y += diff * (1 - Math.exp(-8 * dt));
          const align = Math.abs(diff) < Math.PI * 0.4 ? Math.max(0.2, Math.cos(diff)) : 0;
          const speed = a.config.speed * (a.hunger < 20 ? 0.6 : 1);
          a.mesh.position.addScaledVector(_vec3A, Math.min(dist, speed * align * dt));
        }
      } else {
        a.idleTimer -= dt;
        if (a.idleTimer <= 0) {
          const dirs = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ];
          const options = dirs
            .map(([dx, dz]) => ({ nx: a.gx + dx, nz: a.gz + dz }))
            .filter(
              ({ nx, nz }) =>
                !this.isCellBlockedForAnimal(nx, nz) &&
                !this.animals.some((o) => o !== a && o.targetGx === nx && o.targetGz === nz)
            );
          if (options.length > 0 && Math.random() < 0.8) {
            const pick = options[Math.floor(Math.random() * options.length)];
            a.targetGx = pick.nx;
            a.targetGz = pick.nz;
            const w = gridToWorld(pick.nx, pick.nz);
            // 在格子裡稍微錯開，看起來比較自然
            w.x += (Math.random() - 0.5) * 0.6;
            w.z += (Math.random() - 0.5) * 0.6;
            a.targetWorld = w;
            a.isMoving = true;
          } else {
            a.idleTimer = 1.5 + Math.random() * 2;
          }
        }
      }

      this.animateAnimalGait(a, dt);
    }
  },
  animateAnimalGait(this: ParkEngine, a: AnimalEntity, dt: number): void {
    const m = a.model;
    const body = m.bodyGroup;
    const p = a.animPhase;
    const moving = a.isMoving;
    const inWater = this.isWaterCell(a.gx, a.gz);
    const sink = inWater && a.kind !== 'flamingo' ? -0.12 : 0;

    if (m.extraType === 'hop') {
      body.position.y = sink + (moving ? Math.abs(Math.sin(p)) * 0.35 : 0);
      if (m.legs.length >= 2) {
        const s = moving ? -Math.sin(p) * 0.6 : 0;
        m.legs[0].rotation.x = s;
        m.legs[1].rotation.x = s;
      }
    } else if (m.legs.length === 2) {
      body.position.y = sink + (moving ? Math.abs(Math.sin(p)) * 0.06 : 0);
      body.rotation.z = moving ? Math.sin(p) * 0.08 : THREE.MathUtils.lerp(body.rotation.z, 0, dt * 5);
      const s = moving ? Math.sin(p) * 0.55 : 0;
      m.legs[0].rotation.x = THREE.MathUtils.lerp(m.legs[0].rotation.x, s, dt * 12);
      m.legs[1].rotation.x = THREE.MathUtils.lerp(m.legs[1].rotation.x, -s, dt * 12);
    } else if (m.legs.length >= 4) {
      body.position.y = sink + (moving ? Math.abs(Math.sin(p)) * 0.05 : Math.sin(p * 0.6) * 0.01);
      const s = moving ? Math.sin(p) * 0.5 : 0;
      // 對角步態：左前＋右後一組，右前＋左後一組
      const targets = [s, -s, -s, s];
      m.legs.forEach((leg, i) => {
        leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, targets[i % 4], dt * 12);
      });
    } else {
      // 海獅：沒有腳，身體一拱一拱前進
      body.position.y = sink + (moving ? Math.abs(Math.sin(p)) * 0.08 : 0);
      body.rotation.x = moving ? Math.sin(p) * 0.08 : THREE.MathUtils.lerp(body.rotation.x, 0, dt * 5);
    }

    const extra = m.extraPart;
    if (!extra) return;
    if (m.extraType === 'tail') {
      extra.rotation.y = Math.sin(p * (moving ? 1.2 : 0.7)) * 0.3;
    } else if (m.extraType === 'neck') {
      extra.rotation.x = Math.sin(p * 0.5) * 0.06;
    } else if (m.extraType === 'trunk') {
      extra.rotation.x = Math.sin(p * 0.8) * 0.12;
    } else if (m.extraType === 'waddle' || m.extraType === 'flipper') {
      extra.rotation.z = moving ? Math.sin(p) * 0.15 : 0;
    } else if (m.extraType === 'peacockTail') {
      extra.scale.setScalar(THREE.MathUtils.lerp(extra.scale.x, 1, dt * 4));
    }
  },
  animateAnimalShow(this: ParkEngine, a: AnimalEntity, dt: number): void {
    const m = a.model;
    const body = m.bodyGroup;
    const t = 4 - a.showTimer; // 0 → 4 秒
    const style = a.config.show.style;
    const ease = Math.sin(Math.min(1, t / 4) * Math.PI);

    switch (style) {
      case 'roar':
      case 'howl':
        body.rotation.x = -0.35 * ease;
        body.position.y = 0.1 * ease;
        if (m.extraPart && m.extraType === 'tail') m.extraPart.rotation.y = Math.sin(t * 10) * 0.4;
        break;
      case 'roll':
        body.rotation.z = (t / 4) * Math.PI * 2;
        body.position.y = 0.25 * ease;
        break;
      case 'hop':
        body.position.y = Math.abs(Math.sin(t * Math.PI * 1.5)) * 0.6;
        m.legs.forEach((leg) => (leg.rotation.x = -Math.sin(t * Math.PI * 3) * 0.5));
        break;
      case 'spin':
        a.mesh.rotation.y += dt * Math.PI * 1.6;
        body.position.y = Math.abs(Math.sin(t * Math.PI * 2)) * 0.25;
        body.rotation.z = Math.sin(t * 6) * 0.3;
        break;
      case 'fan':
        if (m.extraPart) m.extraPart.scale.setScalar(1 + 0.45 * ease);
        a.mesh.rotation.y += dt * 0.9;
        break;
      case 'trunk':
        if (m.extraPart) m.extraPart.rotation.x = -1.2 * ease;
        body.rotation.x = -0.15 * ease;
        if (Math.random() < dt * 14) {
          this.spawnPopup(a.mesh.position.clone().setY(2.6), '💦', 'shop');
        }
        break;
      case 'neck':
        if (m.extraPart) m.extraPart.rotation.x = 0.5 * ease;
        a.mesh.rotation.y += dt * 0.8;
        break;
      case 'dance':
        a.mesh.rotation.y += dt * 2.2;
        if (m.extraPart) m.extraPart.rotation.z = Math.sin(t * 8) * 0.6;
        body.position.y = Math.abs(Math.sin(t * 4)) * 0.12;
        break;
      case 'slide':
        body.rotation.x = 1.2 * ease;
        body.position.y = -0.2 * ease;
        a.mesh.rotation.y += dt * 1.4;
        break;
      case 'ball':
        body.rotation.x = -0.25 * ease;
        if (m.extraPart) m.extraPart.rotation.z = Math.sin(t * 9) * 0.5;
        if (a.prop) {
          const nose = new THREE.Vector3(0, 0, 0.45);
          nose.applyAxisAngle(new THREE.Vector3(0, 1, 0), a.mesh.rotation.y);
          a.prop.position.set(
            a.mesh.position.x + nose.x,
            1.35 + Math.abs(Math.sin(t * 5)) * 0.35,
            a.mesh.position.z + nose.z
          );
        }
        break;
    }
  },
  resetAnimalPose(this: ParkEngine, a: AnimalEntity): void {
    const m = a.model;
    m.bodyGroup.rotation.set(0, 0, 0);
    m.bodyGroup.position.y = 0;
    m.legs.forEach((leg) => (leg.rotation.x = 0));
    if (m.extraPart) {
      m.extraPart.rotation.set(0, 0, 0);
      m.extraPart.scale.setScalar(1);
    }
  },
  // ---------------------------------------------------------------------------
  // 存檔與畫面資料
  // ---------------------------------------------------------------------------
  serializeAnimals(this: ParkEngine): SavedAnimal[] {
    return this.animals.map((a) => ({
      kind: a.kind,
      gx: a.gx,
      gz: a.gz,
      hunger: Math.round(a.hunger),
      happiness: Math.round(a.happiness),
      totalViews: a.totalViews,
      totalRevenue: a.totalRevenue,
      name: a.name,
      gender: a.gender,
      growth: Math.round(a.growth),
    }));
  },
  restoreAnimals(this: ParkEngine, list: unknown, biomes: unknown): void {
    this.biomeMap.clear();
    if (biomes && typeof biomes === 'object') {
      for (const [key, val] of Object.entries(biomes as Record<string, unknown>)) {
        const [gx, gz] = key.split(',').map(Number);
        if (!Number.isInteger(gx) || !Number.isInteger(gz)) continue;
        if (zoneOf(gx) !== 'animal' || !isBiomeKey(val) || val === 'grass') continue;
        this.biomeMap.set(cellKey(gx, gz), val);
      }
    }
    if (Array.isArray(list)) {
      for (const raw of list) {
        const s = raw as SavedAnimal;
        if (!s || !isAnimalKind(s.kind)) continue;
        if (!Number.isInteger(s.gx) || !Number.isInteger(s.gz)) continue;
        if (this.isCellBlockedForAnimal(s.gx, s.gz)) continue;
        this.spawnAnimal({
          ...s,
          hunger: typeof s.hunger === 'number' ? s.hunger : undefined,
          happiness: typeof s.happiness === 'number' ? s.happiness : undefined,
          name: typeof s.name === 'string' ? s.name.slice(0, 12) : undefined,
          gender: s.gender === '♂' || s.gender === '♀' ? s.gender : undefined,
          growth: typeof s.growth === 'number' ? s.growth : undefined,
        });
      }
    }
    this.refreshLandVisuals();
    this.refreshAllBiomeDecor();
    this.refreshAnimalHabitats();
  },
  clearAnimals(this: ParkEngine): void {
    for (const a of this.animals) {
      this.scene.remove(a.mesh);
      if (a.prop) this.scene.remove(a.prop);
    }
    this.animals = [];
    for (const decor of this.biomeDecor.values()) {
      this.scene.remove(decor);
      disposeObject(decor);
    }
    this.biomeDecor.clear();
    this.biomeMap.clear();
  },
  getAnimalSnapshots(this: ParkEngine): AnimalSnapshot[] {
    return this.animals.map((a) => ({
      id: a.id,
      kind: a.kind,
      name: a.name,
      speciesName: a.config.name,
      icon: a.config.icon,
      gender: a.gender,
      hunger: Math.round(a.hunger),
      happiness: Math.round(a.happiness),
      habitatScore: a.habitatScore,
      penTiles: a.penTiles,
      penNeed: (a.mesh.userData.penNeed as number | undefined) ?? a.config.minPenTiles,
      penMates: (a.mesh.userData.penMates as number | undefined) ?? 1,
      showCooldown: Math.ceil(a.showCooldown),
      totalViews: a.totalViews,
      totalRevenue: a.totalRevenue,
      gx: a.gx,
      gz: a.gz,
      growth: Math.round(a.growth),
      breedProgress: (a.mesh.userData.breedProgress as number | undefined) ?? 0,
      breedHint: (a.mesh.userData.breedHint as string | undefined) ?? '',
      climateDelta: this.getClimateAnimalMood(a.kind).delta,
      climateNote: this.getClimateAnimalMood(a.kind).note,
    }));
  },
  getBiomeRecord(this: ParkEngine): Record<string, BiomeKey> {
    return Object.fromEntries(this.biomeMap.entries());
  },
};

export type AnimalSystemMethods = typeof animalSystemMethods;
