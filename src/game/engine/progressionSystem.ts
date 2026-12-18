import { applyDinoLook, updateBabyTag, dinoSizeScale, DinoStageKey, DINO_GROW_DAYS_DEFAULT, DINO_GROW_DAYS_MAX, DINO_GROW_DAYS_MIN, dinoGrowthPerSecond, formatGameTime, getDinoStage } from '../dinoLook';
// 第三階段：繁殖與成長、恐龍蛋、園區等級、成就、四季、日記
import * as THREE from 'three';

import { DINO_SPECIES, GRID_SIZE, HALF_WORLD } from '../config';
import { gridToWorld } from '../worldBuilder';
import { zoneOf } from '../land';
import { ANIMAL_SPECIES, AnimalKind, BIOME_CONFIGS, BiomeKey } from '../animals/animalSpecies';
import {
  ACHIEVEMENTS,
  ANIMAL_BREED_SECONDS,
  ANIMAL_GROW_SECONDS,
  ANIMAL_LEVEL_REQ,
  AchievementStat,
  COLD_HATERS,
  COLD_LOVERS,
  DIARY_TAGS,
  DINO_LAY_DAYS,
  DiaryTag,
  EGG_HATCH_DAYS_DEFAULT,
  EGG_HATCH_DAYS_MAX,
  EGG_HATCH_DAYS_MIN,
  EGG_PRICE_RATIO,
  MAX_CREATURES_FOR_BREEDING,
  MAX_DIARY_ENTRIES,
  MAX_EGGS,
  MAX_PARK_LEVEL,
  MAX_SAME_KIND_PER_PEN,
  PARK_LEVELS,
  SEASONS,
  SEASON_ORDER,
  SEASON_SECONDS,
  SeasonKey,
} from '../progression';
import { AnimalEntity, DinoEntity, EggEntity, ProgressSnapshot } from '../types';

import type { ParkEngine } from '../ParkEngine';

const BREED_TICK = 2;

const isSeasonKey = (v: unknown): v is SeasonKey =>
  typeof v === 'string' && (SEASON_ORDER as string[]).includes(v);

function makeSoftDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEggMesh(type: number): { group: THREE.Group; egg: THREE.Object3D } {
  const cfg = DINO_SPECIES[type];
  const group = new THREE.Group();
  const nest = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.13, 6, 14),
    new THREE.MeshStandardMaterial({ color: 0x8b6b3d, roughness: 1, flatShading: true })
  );
  nest.rotation.x = -Math.PI / 2;
  nest.position.y = 0.1;
  nest.castShadow = true;
  nest.receiveShadow = true;
  group.add(nest);
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.4, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0xc9a25a, roughness: 1 })
  );
  straw.position.y = 0.06;
  group.add(straw);

  const egg = new THREE.Group();
  egg.position.y = 0.12;
  const shellColor = new THREE.Color(cfg.color).lerp(new THREE.Color(0xfff7e6), 0.55);
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 18, 14),
    new THREE.MeshStandardMaterial({ color: shellColor, roughness: 0.45 })
  );
  shell.scale.set(1, 1.32, 1);
  shell.position.y = 0.33;
  shell.castShadow = true;
  egg.add(shell);
  const spotMat = new THREE.MeshStandardMaterial({ color: cfg.accentColor, roughness: 0.6 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + i * 0.7;
    const y = 0.22 + (i % 3) * 0.12;
    const r = 0.24 * Math.sqrt(Math.max(0, 1 - ((y - 0.33) / 0.34) ** 2)) + 0.005;
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.045 + (i % 2) * 0.02, 8, 6), spotMat);
    spot.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    spot.scale.set(1, 1, 0.35);
    spot.lookAt(0, y, 0);
    egg.add(spot);
  }
  // 裂縫：孵化到一半以後一條一條出現（在 updateEggs 裡控制）
  const crackMat = new THREE.MeshBasicMaterial({ color: 0x3b2a1a });
  const surface = (theta: number, y: number) => {
    const r = 0.264 * Math.sqrt(Math.max(0, 1 - ((y - 0.33) / 0.345) ** 2)) + 0.004;
    return new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r);
  };
  const makeCrack = (theta: number, y0: number, steps: number, len: number) => {
    const crack = new THREE.Group();
    let prev = surface(theta, y0);
    for (let i = 1; i <= steps; i++) {
      const pt = surface(theta + (i % 2 === 0 ? -0.12 : 0.12) + i * 0.04, y0 + (len * i) / steps);
      const dir = pt.clone().sub(prev);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(dir.length() + 0.012, 0.016, 0.016), crackMat);
      seg.position.copy(prev).add(pt).multiplyScalar(0.5);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
      crack.add(seg);
      prev = pt;
    }
    crack.visible = false;
    egg.add(crack);
    return crack;
  };
  const cracks = [makeCrack(0.4, 0.3, 4, 0.2), makeCrack(2.6, 0.24, 5, 0.28), makeCrack(4.4, 0.36, 4, 0.22)];
  egg.userData.cracks = cracks;
  // 快破殼時，蛋殼頂端被頂起來一小片
  const lid = new THREE.Mesh(
    new THREE.SphereGeometry(0.272, 14, 5, 0, Math.PI * 2, 0, Math.PI * 0.27),
    new THREE.MeshStandardMaterial({ color: shellColor, roughness: 0.45, side: THREE.DoubleSide })
  );
  lid.scale.set(1, 1.32, 1);
  lid.position.set(0.03, 0.33 + 0.07, 0);
  lid.rotation.z = -0.38;
  lid.visible = false;
  egg.add(lid);
  egg.userData.lid = lid;
  group.add(egg);
  return { group, egg };
}

function disposeTree(obj: THREE.Object3D): void {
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

export const progressionSystemMethods = {
  // ---------------------------------------------------------------------------
  // 日記
  // ---------------------------------------------------------------------------
  addDiary(this: ParkEngine, tag: DiaryTag, text: string, gx?: number, gz?: number): void {
    this.diary.unshift({
      id: this.nextDiaryId++,
      day: this.parkDay,
      clock: this.formatClockLabel(this.dayProgress),
      tag,
      text,
      gx,
      gz,
    });
    if (this.diary.length > MAX_DIARY_ENTRIES) this.diary.length = MAX_DIARY_ENTRIES;
  },
  /** 一天結束時寫一則回顧：遊客、收支、當天發生的大事 */
  writeDaySummary(this: ParkEngine): void {
    const today = this.diary.filter((d) => d.day === this.parkDay);
    const count = (t: DiaryTag) => today.filter((d) => d.tag === t).length;
    const net = Math.round(this.money - (this.dayStartMoney < 0 ? this.money : this.dayStartMoney));
    const bits: string[] = [`來了 ${this.todayVisitors} 位遊客`, net >= 0 ? `淨賺 $${net}` : `支出比收入多 $${-net}`];
    const hatch = count('hatch');
    const egg = count('egg');
    const birth = count('birth');
    const grow = count('grow');
    const party = count('party');
    const visit = count('visit');
    if (hatch) bits.push(`${hatch} 隻小恐龍破殼`);
    if (egg) bits.push(`恐龍生了 ${egg} 顆蛋`);
    if (birth) bits.push(`${birth} 隻動物寶寶出生`);
    if (grow) bits.push(`寶寶長大了 ${grow} 次`);
    if (party) bits.push(`辦了 ${party} 場慶祝`);
    if (visit) bits.push('園長親自當遊客逛了一圈');
    this.addDiary('day', `第 ${this.parkDay} 天結束：${bits.join('，')}。`);
  },
  setHatchDays(this: ParkEngine, days: number): void {
    this.hatchDays = Math.max(EGG_HATCH_DAYS_MIN, Math.min(EGG_HATCH_DAYS_MAX, Math.round(days)));
    this.emitSnapshot();
  },
  setGrowDays(this: ParkEngine, days: number): void {
    this.growDays = Math.max(DINO_GROW_DAYS_MIN, Math.min(DINO_GROW_DAYS_MAX, Math.round(days)));
    this.emitSnapshot();
  },
  focusCameraOn(this: ParkEngine, gx: number, gz: number): void {
    if (this.cameraMode === 'first_person') this.setCameraMode('overview');
    const target = gridToWorld(gx, gz);
    const offset = this.camera.position.clone().sub(this.controls.target);
    const dist = offset.length();
    if (dist > 26) offset.multiplyScalar(26 / dist);
    this.controls.target.set(target.x, 0, target.z);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  },

  // ---------------------------------------------------------------------------
  // 每幀更新
  // ---------------------------------------------------------------------------
  updateProgression(this: ParkEngine, dt: number): void {
    // 天數：時間繞過午夜就加一天，順便寫下這一天的回顧
    if (this.dayStartMoney < 0) this.dayStartMoney = this.money;
    if (this.dayProgress < this.prevDayProgress - 0.5) {
      this.writeDaySummary();
      this.parkDay++;
      this.todayVisitors = 0;
      this.dayStartMoney = this.money;
      this.callbacks.onToast(`☀️ 經營第 ${this.parkDay} 天開始！昨天的故事寫在園長手冊的「每日故事」`, 'info');
    }
    this.prevDayProgress = this.dayProgress;

    // 季節
    this.seasonElapsed += dt;
    if (this.seasonElapsed >= SEASON_SECONDS) {
      this.seasonElapsed = 0;
      const idx = SEASON_ORDER.indexOf(this.season);
      this.setSeason(SEASON_ORDER[(idx + 1) % SEASON_ORDER.length], true);
    }
    this.updateSeasonParticles(dt);
    this.updateEggs(dt);

    this.progressTimer += dt;
    if (this.progressTimer >= BREED_TICK) {
      this.progressTimer = 0;
      this.updateAnimalBreeding(BREED_TICK);
      this.updateDinoLaying(BREED_TICK);
      this.checkAchievements();
      this.checkParkLevel();
    }
  },

  // ---------------------------------------------------------------------------
  // 四季
  // ---------------------------------------------------------------------------
  setSeason(this: ParkEngine, season: SeasonKey, announce: boolean): void {
    this.season = season;
    this.seasonsSeen.add(season);
    this.applySeasonVisuals();
    if (announce) {
      const cfg = SEASONS[season];
      this.callbacks.onToast(cfg.toast, 'info');
      this.addDiary('season', `${cfg.icon} 進入${cfg.name}：${cfg.hint}`);
      this.recalcMetrics();
      this.emitSnapshot();
    }
  },
  applySeasonVisuals(this: ParkEngine): void {
    const cfg = SEASONS[this.season];
    if (!this.landTileMats) this.refreshLandVisuals();
    this.getBiomeTileMaterial('grass', 0, 0);
    const tintMat = (mat: THREE.Material, strength: number) => {
      const m = mat as THREE.MeshStandardMaterial;
      if (!m.color) return;
      if (m.userData.baseColor === undefined) m.userData.baseColor = m.color.getHex();
      m.color.setHex(m.userData.baseColor as number).lerp(new THREE.Color(cfg.grassTint), strength);
    };
    const s = cfg.grassTintStrength;
    if (this.landTileMats) {
      for (const m of this.landTileMats.owned) tintMat(m, s);
      tintMat(this.landTileMats.locked, s * 0.7);
      tintMat(this.landTileMats.animal, s * 0.5);
    }
    if (this.biomeTileMats) {
      for (const m of this.biomeTileMats.grass) tintMat(m, s);
      const soft = this.season === 'winter' ? s * 0.55 : this.season === 'autumn' ? s * 0.45 : 0;
      for (const m of this.biomeTileMats.forest) tintMat(m, soft);
      for (const m of this.biomeTileMats.savanna) tintMat(m, soft * 0.6);
    }
    this.buildSeasonParticles();
  },
  buildSeasonParticles(this: ParkEngine): void {
    if (this.seasonParticles) {
      this.scene.remove(this.seasonParticles);
      this.seasonParticles.geometry.dispose();
      (this.seasonParticles.material as THREE.Material).dispose();
      this.seasonParticles = null;
    }
    if (this.season === 'summer') return;
    const count = this.isSoftwareGl ? 220 : 520;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const span = HALF_WORLD + 4;
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() * 2 - 1) * span;
      positions[i * 3 + 1] = Math.random() * 18;
      positions[i * 3 + 2] = (Math.random() * 2 - 1) * span;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (!this.seasonDotTexture) this.seasonDotTexture = makeSoftDotTexture();
    const color = this.season === 'spring' ? 0xf9a8d4 : this.season === 'autumn' ? 0xf59e0b : 0xffffff;
    const size = this.season === 'winter' ? 0.55 : 0.42;
    const mat = new THREE.PointsMaterial({
      color,
      size,
      map: this.seasonDotTexture,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.userData.phases = phases;
    pts.renderOrder = 5;
    this.seasonParticles = pts;
    this.scene.add(pts);
  },
  updateSeasonParticles(this: ParkEngine, dt: number): void {
    const pts = this.seasonParticles;
    if (!pts) return;
    const pos = pts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const phases = pts.userData.phases as Float32Array;
    const winter = this.season === 'winter';
    const heavy = winter && this.currentWeather === 'rainy';
    const fall = winter ? (heavy ? 2.6 : 1.3) : this.season === 'autumn' ? 1.5 : 0.9;
    const sway = winter ? 0.35 : 0.9;
    const span = HALF_WORLD + 4;
    this.seasonParticleTime += dt;
    const t = this.seasonParticleTime;
    for (let i = 0; i < phases.length; i++) {
      const k = i * 3;
      arr[k + 1] -= fall * dt * (0.7 + (i % 5) * 0.12);
      arr[k] += Math.sin(t * 1.3 + phases[i]) * sway * dt;
      arr[k + 2] += Math.cos(t * 1.1 + phases[i]) * sway * 0.6 * dt;
      if (arr[k + 1] < 0.05) {
        arr[k] = (Math.random() * 2 - 1) * span;
        arr[k + 1] = 14 + Math.random() * 4;
        arr[k + 2] = (Math.random() * 2 - 1) * span;
      }
    }
    pos.needsUpdate = true;
    (pts.material as THREE.PointsMaterial).opacity = winter && !heavy ? 0.75 : 0.92;
  },
  getSeasonVisitorMult(this: ParkEngine): number {
    return SEASONS[this.season].visitorMult * (1 + PARK_LEVELS[this.parkLevel - 1].visitorBonus);
  },
  getSeasonSatDelta(this: ParkEngine): number {
    return SEASONS[this.season].satDelta;
  },
  /** 季節對動物心情的影響 */
  /** 季節加天氣對動物心情的影響，和給玩家看的說明 */
  getClimateAnimalMood(this: ParkEngine, kind: AnimalKind): { delta: number; note: string } {
    const season = this.getSeasonAnimalMood(kind);
    const weather = this.getWeatherAnimalMood(kind);
    const half = this.unlockedTechs.has('animal_vet_clinic');
    const soften = (n: number) => (half && n < 0 ? Math.round(n / 2) : n);
    const delta = soften(season.delta) + soften(weather.delta);
    const notes = [season.note, weather.note].filter(Boolean);
    if (half && (season.delta < 0 || weather.delta < 0)) notes.push('動物醫院幫忙照顧，影響減半');
    return { delta, note: notes.join('；') };
  },

  /** 天氣對動物心情的影響：下雨時愛水的開心、怕濕的不開心；下雪時怕冷的不開心 */
  getWeatherAnimalMood(this: ParkEngine, kind: AnimalKind): { delta: number; note: string } {
    const cfg = ANIMAL_SPECIES[kind];
    const likesWater = cfg.favoriteBiomes.includes('water');
    const likesIce = cfg.favoriteBiomes.includes('ice');
    const dryLand = cfg.favoriteBiomes.includes('savanna') && !likesWater;
    if (this.currentWeather === 'rainy') {
      if (this.season === 'winter') {
        if (COLD_LOVERS.includes(kind) || likesIce) return { delta: 8, note: '下雪了，牠玩得很開心' };
        if (COLD_HATERS.includes(kind)) return { delta: -8, note: '下雪太冷，牠縮成一團' };
        return { delta: -2, note: '下雪有點冷' };
      }
      if (likesWater) return { delta: 6, note: '下雨了，牠很喜歡玩水' };
      if (dryLand) return { delta: -7, note: '牠討厭下雨淋濕' };
      return { delta: -3, note: '下雨有點悶' };
    }
    if (this.currentWeather === 'foggy') {
      if (likesIce) return { delta: 2, note: '涼涼的霧天，牠覺得舒服' };
      return { delta: -1, note: '' };
    }
    // 晴天：夏天中午怕熱的動物會不舒服
    if (this.season === 'summer' && (this.getDayPhase(this.dayProgress) === 'afternoon' || this.getDayPhase(this.dayProgress) === 'morning')) {
      if (likesIce) return { delta: -6, note: '大熱天，牠熱得想泡冰水' };
      if (dryLand) return { delta: 3, note: '晴朗的熱天，牠最喜歡曬太陽' };
    }
    return { delta: 0, note: '' };
  },

  getSeasonAnimalMood(this: ParkEngine, kind: AnimalKind): { delta: number; note: string } {
    if (this.season === 'winter') {
      if (COLD_LOVERS.includes(kind)) return { delta: 8, note: '冬天是牠最愛的季節' };
      if (COLD_HATERS.includes(kind)) return { delta: -10, note: '牠怕冷，冬天不太開心' };
    } else if (this.season === 'summer') {
      if (kind === 'penguin' || kind === 'polar_bear') return { delta: -6, note: '夏天太熱，牠不太舒服' };
    } else if (this.season === 'spring') {
      return { delta: 3, note: '春天暖和，牠心情好' };
    }
    return { delta: 0, note: '' };
  },

  // ---------------------------------------------------------------------------
  // 動物繁殖
  // ---------------------------------------------------------------------------
  updateAnimalBreeding(this: ParkEngine, step: number): void {
    const creatureCount = this.animals.length + this.dinosaurs.length;
    const groups = new Map<string, AnimalEntity[]>();
    for (const a of this.animals) {
      const penKey = a.mesh.userData.penKey as string | undefined;
      if (!penKey) continue;
      const key = `${penKey}:${a.kind}`;
      let list = groups.get(key);
      if (!list) groups.set(key, (list = []));
      list.push(a);
    }
    const mult = SEASONS[this.season].breedMult;
    const alive = new Set<string>();
    for (const [key, members] of groups) {
      alive.add(key);
      const cfg = members[0].config;
      const adults = members.filter((m) => m.growth >= 100);
      const male = adults.find((m) => m.gender === '♂');
      const female = adults.find((m) => m.gender === '♀');
      const sample = members[0];
      const penTiles = sample.penTiles;
      const penNeed = (sample.mesh.userData.penNeed as number | undefined) ?? 0;
      let hint = '';
      if (!male || !female) hint = '同一個欄裡要有成年的一公一母';
      else if (members.length >= MAX_SAME_KIND_PER_PEN) hint = '這個欄裡同種已經 6 隻，夠熱鬧了';
      else if (penTiles < penNeed + cfg.minPenTiles) hint = `欄位要再大一點（還差 ${penNeed + cfg.minPenTiles - penTiles} 格）才能多一隻寶寶`;
      else if (male.hunger < 50 || female.hunger < 50) hint = '爸爸媽媽要先吃飽';
      else if (male.happiness < 65 || female.happiness < 65) hint = '爸爸媽媽要更開心（快樂 65 以上）';
      else if (creatureCount >= MAX_CREATURES_FOR_BREEDING) hint = '園區動物和恐龍已經很多了';
      else if (this.satisfaction < 45) hint = '遊客滿意度要 45% 以上';

      let timer = this.breedTimers.get(key) ?? 0;
      if (hint) {
        timer = Math.max(0, timer - step * 0.5);
      } else {
        timer += step * mult * (this.unlockedTechs.has('animal_vet_clinic') ? 1.4 : 1);
        if (timer > ANIMAL_BREED_SECONDS * 0.5 && Math.random() < 0.2) {
          this.spawnPopup(female!.mesh.position, '💕', 'shop');
        }
        if (timer >= ANIMAL_BREED_SECONDS) {
          timer = 0;
          this.birthAnimalBaby(female!);
        }
      }
      this.breedTimers.set(key, timer);
      const progress = hint ? 0 : Math.round((timer / ANIMAL_BREED_SECONDS) * 100);
      for (const m of members) {
        m.mesh.userData.breedHint = m.growth < 100 ? '還是寶寶，長大後才能當爸爸媽媽' : hint;
        m.mesh.userData.breedProgress = m.growth < 100 ? 0 : progress;
      }
    }
    for (const key of Array.from(this.breedTimers.keys())) {
      if (!alive.has(key)) this.breedTimers.delete(key);
    }
  },
  birthAnimalBaby(this: ParkEngine, mother: AnimalEntity): void {
    const cfg = mother.config;
    // 在媽媽旁邊找一格空地
    let spot = { gx: mother.gx, gz: mother.gz };
    const pen = this.getAnimalPenCells(mother.gx, mother.gz);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const nx = mother.gx + dx;
      const nz = mother.gz + dz;
      if (pen.has(`${nx},${nz}`) && !this.findAnimalAtCell(nx, nz)) {
        spot = { gx: nx, gz: nz };
        break;
      }
    }
    const babyName = `小${mother.name.slice(-1)}`;
    const baby = this.spawnAnimal({
      kind: mother.kind,
      gx: spot.gx,
      gz: spot.gz,
      hunger: 90,
      happiness: 85,
      name: babyName,
      gender: Math.random() < 0.5 ? '♂' : '♀',
      growth: 0,
    });
    this.refreshAnimalHabitats();
    this.babiesBorn++;
    this.addDiary('birth', `${cfg.icon} ${cfg.name}「${mother.name}」生了寶寶「${baby.name}」`, spot.gx, spot.gz);
    this.spawnPopup(baby.mesh.position, '🍼 新生命', 'shop');
    this.soundEffects.playAnimalCall(cfg.sound, baby.mesh.position, baby.mesh, true);
    this.callbacks.onToast(`🍼 ${cfg.name}寶寶「${baby.name}」出生了！`, 'success');
    this.callbacks.onCelebrate?.({
      icon: cfg.icon,
      title: '動物寶寶出生了！',
      subtitle: `${cfg.name}「${mother.name}」生了「${baby.name}」`,
      tone: 'birth',
    });
    this.recalcMetrics();
    this.emitSnapshot();
  },
  /** 動物寶寶長大（在 updateAnimals 每幀呼叫） */
  growAnimal(this: ParkEngine, a: AnimalEntity, dt: number): void {
    if (a.growth >= 100) {
      if (a.mesh.scale.x !== 1) a.mesh.scale.setScalar(1);
      return;
    }
    const rate =
      (100 / ANIMAL_GROW_SECONDS) *
      (a.hunger > 50 ? 1.2 : 0.7) *
      (this.unlockedTechs.has('animal_vet_clinic') ? 1.4 : 1);
    a.growth = Math.min(100, a.growth + dt * rate);
    this.applyAnimalGrowthScale(a);
    if (a.growth >= 100) {
      this.addDiary('grow', `${a.config.icon} ${a.config.name}「${a.name}」長大了！`, a.gx, a.gz);
      this.callbacks.onToast(`${a.config.icon} ${a.name}長大了，可以表演了！`, 'success');
    }
  },
  applyAnimalGrowthScale(this: ParkEngine, a: AnimalEntity): void {
    a.mesh.scale.setScalar(0.5 + 0.5 * (Math.min(100, a.growth) / 100));
  },
  applyDinoGrowthScale(this: ParkEngine, d: DinoEntity): void {
    d.mesh.scale.setScalar(0.42 + 0.58 * Math.min(1, d.growth / 80));
    if (d.growth < 80) d.mesh.userData.wasBaby = true;
  },

  // ---------------------------------------------------------------------------
  // 恐龍蛋
  // ---------------------------------------------------------------------------
  findEggAtCell(this: ParkEngine, gx: number, gz: number): EggEntity | null {
    return this.eggs.find((e) => e.gx === gx && e.gz === gz) ?? null;
  },
  getEggPrice(this: ParkEngine, type: number): number {
    const cfg = DINO_SPECIES[type];
    return cfg ? Math.round((cfg.cost * EGG_PRICE_RATIO) / 10) * 10 : 0;
  },
  buyEggAt(this: ParkEngine, gx: number, gz: number): void {
    const cfg = DINO_SPECIES[this.selectedDinoType];
    if (!cfg) return;
    if (!this.unlockedSpeciesIds.has(cfg.id)) {
      this.callbacks.onToast(`「${cfg.name}」還沒解鎖，請先到研究實驗室解鎖`, 'warn');
      return;
    }
    if (this.eggs.length >= MAX_EGGS) {
      this.callbacks.onToast(`孵化中的蛋最多 ${MAX_EGGS} 顆，等牠們孵出來再買`, 'warn');
      return;
    }
    const compat = this.checkDinoEnclosureCompatibility(gx, gz, cfg.id);
    if (!compat.ok) {
      this.callbacks.onToast(compat.reason!, 'error');
      return;
    }
    const price = this.getEggPrice(cfg.id);
    if (this.money < price) {
      this.callbacks.onToast(`資金不足！${cfg.name}蛋要 $${price}`, 'error');
      return;
    }
    this.money -= price;
    this.spawnEgg(cfg.id, gx, gz, 0, this.hatchDays * this.dayCycleDuration, false);
    this.addDiary('egg', `🥚 買了一顆${cfg.name}蛋，放進恐龍區孵化`, gx, gz);
    this.callbacks.onToast(`買了一顆${cfg.name}蛋（-$${price}），大約 ${this.hatchDays} 天後孵化`, 'success');
    this.emitSnapshot();
  },
  spawnEgg(this: ParkEngine, type: number, gx: number, gz: number, elapsed: number, total: number, laid: boolean): EggEntity {
    const { group, egg } = createEggMesh(type);
    const pos = gridToWorld(gx, gz);
    group.position.set(pos.x, 0, pos.z);
    group.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(group);
    const entity: EggEntity = { id: this.nextId++, type, gx, gz, mesh: group, egg, elapsed, total, laid };
    this.eggs.push(entity);
    return entity;
  },
  removeEgg(this: ParkEngine, egg: EggEntity, refund: boolean): void {
    this.scene.remove(egg.mesh);
    disposeTree(egg.mesh);
    this.eggs = this.eggs.filter((e) => e !== egg);
    if (refund) {
      const back = egg.laid ? 0 : Math.floor(this.getEggPrice(egg.type) * 0.5);
      this.money += back;
      const name = DINO_SPECIES[egg.type]?.name ?? '恐龍';
      this.callbacks.onToast(back > 0 ? `已移除${name}蛋，退還 $${back}` : `已移除${name}蛋`, 'info');
      this.emitSnapshot();
    }
  },
  describeEgg(this: ParkEngine, egg: EggEntity): void {
    const name = DINO_SPECIES[egg.type]?.name ?? '恐龍';
    const mult = SEASONS[this.season].hatchMult;
    const left = formatGameTime((egg.total - egg.elapsed) / mult, this.dayCycleDuration);
    const pct = Math.min(99, Math.floor((egg.elapsed / egg.total) * 100));
    this.callbacks.onToast(
      `🥚 ${name}蛋${egg.laid ? '（恐龍自己生的）' : ''}：孵化 ${pct}%，大約還要 ${left}（上方「育嬰室」可以看孵化過程）`,
      'info'
    );
  },
  updateEggs(this: ParkEngine, dt: number): void {
    if (this.eggs.length === 0) return;
    const mult = SEASONS[this.season].hatchMult;
    const want = this.hatchDays * this.dayCycleDuration;
    for (const egg of [...this.eggs]) {
      // 孵化天數或一天長度改了：照比例換算，已經孵到幾成不變
      if (Math.abs(egg.total - want) > 0.5) {
        egg.elapsed *= want / Math.max(1, egg.total);
        egg.total = want;
      }
      egg.elapsed += dt * mult;
      const p = egg.elapsed / egg.total;
      const shake = p > 0.6 ? (p - 0.6) / 0.4 : 0;
      const t = performance.now() / 1000;
      const cracks = egg.egg.userData.cracks as THREE.Object3D[] | undefined;
      if (cracks) {
        cracks[0].visible = p >= 0.6;
        cracks[1].visible = p >= 0.72;
        cracks[2].visible = p >= 0.85;
        const lid = egg.egg.userData.lid as THREE.Object3D | undefined;
        if (lid) lid.visible = p >= 0.85;
      }
      egg.egg.rotation.z = Math.sin(t * (8 + shake * 10) + egg.id) * 0.18 * shake;
      egg.egg.rotation.x = Math.cos(t * 7 + egg.id) * 0.08 * shake;
      if (egg.elapsed >= egg.total) this.hatchEgg(egg);
    }
  },
  hatchEgg(this: ParkEngine, egg: EggEntity): void {
    const cfg = DINO_SPECIES[egg.type];
    this.removeEgg(egg, false);
    if (!cfg) return;
    const dino = this.createDinoEntity(cfg, egg.gx, egg.gz, 0);
    dino.bornDay = this.parkDay;
    dino.mesh.userData.lookStage = 'hatchling';
    this.eggsHatched++;
    this.addDiary('hatch', `🐣 ${cfg.name}寶寶破殼而出！`, egg.gx, egg.gz);
    this.spawnPopup(dino.mesh.position, '🐣 破殼了！', 'shop');
    this.soundEffects.playDinoCall(cfg.id, 'spawn', dino.mesh.position, dino.mesh, {
      distanceToCamera: this.camera.position.distanceTo(dino.mesh.position),
      moveSpeed: 0,
      maxSpeed: dino.speed,
    });
    this.callbacks.onToast(`🐣 ${cfg.name}寶寶孵出來了！多餵牠會長得更快`, 'success');
    this.callbacks.onCelebrate?.({
      icon: '🐣',
      title: '恐龍蛋孵化了！',
      subtitle: `${cfg.name}寶寶破殼而出`,
      tone: 'birth',
    });
    this.recalcMetrics();
    this.emitSnapshot();
  },
  /** 同種成年恐龍兩隻以上、吃飽時會下蛋 */
  updateDinoLaying(this: ParkEngine, step: number): void {
    const byType = new Map<number, DinoEntity[]>();
    for (const d of this.dinosaurs) {
      if (d.growth < 100) continue;
      let list = byType.get(d.type);
      if (!list) byType.set(d.type, (list = []));
      list.push(d);
    }
    const mult = (SEASONS[this.season].breedMult + 1) / 2;
    const canLay =
      this.eggs.length < MAX_EGGS &&
      this.animals.length + this.dinosaurs.length + this.eggs.length < MAX_CREATURES_FOR_BREEDING;
    for (const type of Array.from(this.layTimers.keys())) {
      if (!byType.has(type)) this.layTimers.delete(type);
    }
    for (const [type, list] of byType) {
      const fed = list.filter((d) => d.satiety >= 60);
      let timer = this.layTimers.get(type) ?? 0;
      if (fed.length < 2 || !canLay) {
        timer = Math.max(0, timer - step * 0.5);
      } else {
        timer += step * mult;
        if (timer >= DINO_LAY_DAYS * this.dayCycleDuration) {
          timer = 0;
          this.layDinoEgg(fed[0]);
        }
      }
      this.layTimers.set(type, timer);
    }
  },
  layDinoEgg(this: ParkEngine, parent: DinoEntity): void {
    const region = this.getRegionCells(parent.gx, parent.gz);
    const options: { gx: number; gz: number }[] = [];
    for (let r = 1; r <= 3 && options.length === 0; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const nx = parent.gx + dx;
          const nz = parent.gz + dz;
          if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
          if (!region.has(`${nx},${nz}`) || !this.isDinoZoneCell(nx, nz)) continue;
          if (!this.canBuildAtCell(nx, nz)) continue;
          options.push({ gx: nx, gz: nz });
        }
      }
    }
    if (options.length === 0) return;
    const spot = options[Math.floor(Math.random() * options.length)];
    this.spawnEgg(parent.type, spot.gx, spot.gz, 0, this.hatchDays * this.dayCycleDuration, true);
    this.addDiary('egg', `🥚 ${parent.config.name}在恐龍區生了一顆蛋`, spot.gx, spot.gz);
    this.callbacks.onToast(`🥚 ${parent.config.name}生了一顆蛋！大約 ${this.hatchDays} 天後孵化`, 'success');
    this.emitSnapshot();
  },
  /** 恐龍寶寶長大（在 updateDinosaurs 每幀呼叫），回傳這一幀的成長量 */
  growDino(this: ParkEngine, d: DinoEntity, dt: number): void {
    if (d.growth < 100) {
      d.growth = Math.min(100, d.growth + dt * dinoGrowthPerSecond(d.growth, this.growDays, this.dayCycleDuration));
    }
    const target = dinoSizeScale(d.growth);
    if (Math.abs(d.mesh.scale.x - target) > 0.002) d.mesh.scale.setScalar(target);
    const lookModel = d.mesh.userData.lookModel as THREE.Object3D | undefined;
    if (lookModel) applyDinoLook(lookModel, d.growth, d.id);
    updateBabyTag(d.mesh, lookModel, d.config.name, d.growth);
    // 成長階段改變時寫日記、跳提示
    const stage = getDinoStage(d.growth);
    const prev = d.mesh.userData.lookStage as DinoStageKey | undefined;
    d.mesh.userData.lookStage = stage.key;
    if (prev && prev !== stage.key) {
      this.addDiary('grow', `${stage.icon} ${d.config.name}寶寶 #${d.id} 進入「${stage.name}」階段`, d.gx, d.gz);
      this.spawnPopup(d.mesh.position, `${stage.icon} ${stage.name}`, 'shop');
      if (stage.key === 'adult') {
        this.callbacks.onToast(`🦖 ${d.config.name} #${d.id} 成年了！可以下蛋，也可以上競技場`, 'success');
      } else if (stage.key === 'subadult') {
        this.callbacks.onToast(`🦕 ${d.config.name} #${d.id} 快成年了，和大人一樣大了`, 'success');
      }
    }
  },

  // ---------------------------------------------------------------------------
  // 等級與成就
  // ---------------------------------------------------------------------------
  getAnimalLevelReq(this: ParkEngine, kind: AnimalKind): number {
    return ANIMAL_LEVEL_REQ[kind] ?? 1;
  },
  getStatValue(this: ParkEngine, stat: AchievementStat): number {
    switch (stat) {
      case 'animals':
        return this.animals.length;
      case 'dinos':
        return this.dinosaurs.length;
      case 'animalSpecies':
        return new Set(this.animals.map((a) => a.kind)).size;
      case 'dinoSpecies':
        return new Set(this.dinosaurs.map((d) => d.type)).size;
      case 'biomeKinds':
        return this.paintedBiomes.size;
      case 'babies':
        return this.babiesBorn;
      case 'hatched':
        return this.eggsHatched;
      case 'served':
        return this.servedVisitors;
      case 'satisfaction':
        return this.satisfaction;
      case 'money':
        return this.money;
      case 'seasons':
        return this.seasonsSeen.size;
      case 'level':
        return this.parkLevel;
      case 'shows':
        return this.showsPerformed;
    }
  },
  checkAchievements(this: ParkEngine): void {
    for (const a of ACHIEVEMENTS) {
      if (this.achievementsDone.has(a.id)) continue;
      if (this.getStatValue(a.stat) < a.need) continue;
      this.achievementsDone.add(a.id);
      this.money += a.reward;
      this.addDiary('achieve', `🏆 達成成就「${a.name}」，獎金 $${a.reward.toLocaleString()}`);
      this.soundEffects.playTechUnlock();
      this.callbacks.onToast(`🏆 成就「${a.name}」達成！獎金 +$${a.reward.toLocaleString()}`, 'success');
      this.callbacks.onCelebrate?.({
        icon: a.icon,
        title: `成就達成：${a.name}`,
        subtitle: `${a.desc} · 獎金 $${a.reward.toLocaleString()}`,
        tone: 'achievement',
      });
    }
  },
  getLevelReqs(this: ParkEngine): { label: string; cur: number; need: number }[] {
    if (this.parkLevel >= MAX_PARK_LEVEL) return [];
    const next = PARK_LEVELS[this.parkLevel];
    const species =
      new Set(this.animals.map((a) => a.kind)).size + new Set(this.dinosaurs.map((d) => d.type)).size;
    return [
      { label: '累計遊客', cur: this.servedVisitors, need: next.served },
      { label: '滿意度', cur: this.satisfaction, need: next.satisfaction },
      { label: '動物和恐龍', cur: this.animals.length + this.dinosaurs.length, need: next.creatures },
      { label: '物種', cur: species, need: next.species },
    ];
  },
  checkParkLevel(this: ParkEngine): void {
    if (this.parkLevel >= MAX_PARK_LEVEL) return;
    const reqs = this.getLevelReqs();
    if (!reqs.every((r) => r.cur >= r.need)) return;
    this.parkLevel++;
    const cfg = PARK_LEVELS[this.parkLevel - 1];
    this.money += cfg.reward;
    this.addDiary('level', `${cfg.icon} 園區升到第 ${cfg.level} 級「${cfg.name}」：${cfg.unlockText}`);
    this.soundEffects.playArenaVictory();
    this.callbacks.onToast(`${cfg.icon} 升級為「${cfg.name}」！獎金 +$${cfg.reward.toLocaleString()}`, 'success');
    this.callbacks.onCelebrate?.({
      icon: cfg.icon,
      title: `園區升到第 ${cfg.level} 級「${cfg.name}」`,
      subtitle: `${cfg.unlockText} · 獎金 $${cfg.reward.toLocaleString()}`,
      tone: 'level',
    });
    this.emitSnapshot();
  },
  noteServedVisitor(this: ParkEngine): void {
    this.servedVisitors++;
  },
  notePaintedBiome(this: ParkEngine, biome: BiomeKey): void {
    if (biome !== 'grass') this.paintedBiomes.add(biome);
  },

  // ---------------------------------------------------------------------------
  // 存檔
  // ---------------------------------------------------------------------------
  getProgressSnapshot(this: ParkEngine): ProgressSnapshot {
    const achievements = ACHIEVEMENTS.map((a) => ({
      id: a.id,
      name: a.name,
      icon: a.icon,
      desc: a.desc,
      reward: a.reward,
      done: this.achievementsDone.has(a.id),
      cur: Math.min(a.need, Math.round(this.getStatValue(a.stat))),
      need: a.need,
    }));
    return {
      level: this.parkLevel,
      levelReqs: this.getLevelReqs(),
      served: this.servedVisitors,
      babiesBorn: this.babiesBorn,
      eggsHatched: this.eggsHatched,
      showsPerformed: this.showsPerformed,
      achievements,
      achievementsDone: this.achievementsDone.size,
      season: this.season,
      seasonElapsed: Math.round(this.seasonElapsed),
      seasonsSeen: Array.from(this.seasonsSeen),
      parkDay: this.parkDay,
      hatchDays: this.hatchDays,
      growDays: this.growDays,
      todayVisitors: this.todayVisitors,
      dayStartMoney: Math.round(this.dayStartMoney),
      diary: this.diary.slice(),
      eggs: this.eggs.map((e) => ({
        id: e.id,
        type: e.type,
        name: DINO_SPECIES[e.type]?.name ?? '恐龍',
        hex: DINO_SPECIES[e.type]?.hex ?? '#ffffff',
        gx: e.gx,
        gz: e.gz,
        elapsed: Math.round(e.elapsed),
        total: e.total,
        laid: e.laid,
      })),
      paintedBiomes: Array.from(this.paintedBiomes),
    };
  },
  restoreProgress(this: ParkEngine, raw: unknown): void {
    const p = (raw && typeof raw === 'object' ? raw : {}) as Partial<ProgressSnapshot>;
    const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
    this.parkLevel = Math.max(1, Math.min(MAX_PARK_LEVEL, Math.round(num(p.level, 1))));
    this.servedVisitors = Math.max(0, Math.round(num(p.served)));
    this.babiesBorn = Math.max(0, Math.round(num(p.babiesBorn)));
    this.eggsHatched = Math.max(0, Math.round(num(p.eggsHatched)));
    this.showsPerformed = Math.max(0, Math.round(num(p.showsPerformed)));
    this.achievementsDone = new Set(
      Array.isArray(p.achievements)
        ? p.achievements.filter((a) => a && a.done && ACHIEVEMENTS.some((c) => c.id === a.id)).map((a) => a.id)
        : []
    );
    this.season = isSeasonKey(p.season) ? p.season : 'spring';
    this.seasonElapsed = Math.max(0, Math.min(SEASON_SECONDS - 1, num(p.seasonElapsed)));
    this.seasonsSeen = new Set<SeasonKey>([this.season]);
    if (Array.isArray(p.seasonsSeen)) for (const s of p.seasonsSeen) if (isSeasonKey(s)) this.seasonsSeen.add(s);
    this.parkDay = Math.max(1, Math.round(num(p.parkDay, 1)));
    this.hatchDays = Math.max(EGG_HATCH_DAYS_MIN, Math.min(EGG_HATCH_DAYS_MAX, Math.round(num(p.hatchDays, EGG_HATCH_DAYS_DEFAULT))));
    this.growDays = Math.max(DINO_GROW_DAYS_MIN, Math.min(DINO_GROW_DAYS_MAX, Math.round(num(p.growDays, DINO_GROW_DAYS_DEFAULT))));
    this.todayVisitors = Math.max(0, Math.round(num(p.todayVisitors)));
    this.dayStartMoney = num(p.dayStartMoney, -1);
    this.diary = Array.isArray(p.diary)
      ? p.diary
          .filter((d) => d && typeof d.text === 'string' && d.tag in DIARY_TAGS)
          .slice(0, MAX_DIARY_ENTRIES)
          .map((d) => ({ ...d, text: d.text.slice(0, 120) }))
      : [];
    this.nextDiaryId = this.diary.reduce((m, d) => Math.max(m, num(d.id)), 0) + 1;
    this.paintedBiomes = new Set<BiomeKey>();
    if (Array.isArray(p.paintedBiomes)) {
      for (const b of p.paintedBiomes) if (b in BIOME_CONFIGS && b !== 'grass') this.paintedBiomes.add(b as BiomeKey);
    }
    for (const b of this.biomeMap.values()) this.notePaintedBiome(b);
    for (const e of this.eggs) this.removeEgg(e, false);
    if (Array.isArray(p.eggs)) {
      for (const e of p.eggs.slice(0, MAX_EGGS)) {
        if (!e || !DINO_SPECIES[e.type]) continue;
        if (!Number.isInteger(e.gx) || !Number.isInteger(e.gz) || zoneOf(e.gx) !== 'dino') continue;
        if (!this.isCellOwned(e.gx, e.gz) || this.grid[e.gx]?.[e.gz]) continue;
        const total = Math.max(10, num(e.total, this.hatchDays * this.dayCycleDuration));
        this.spawnEgg(e.type, e.gx, e.gz, Math.max(0, Math.min(total - 1, num(e.elapsed))), total, !!e.laid);
      }
    }
    this.applySeasonVisuals();
  },
  resetProgress(this: ParkEngine): void {
    for (const e of [...this.eggs]) this.removeEgg(e, false);
    this.parkLevel = 1;
    this.servedVisitors = 0;
    this.babiesBorn = 0;
    this.eggsHatched = 0;
    this.showsPerformed = 0;
    this.achievementsDone = new Set();
    this.season = 'spring';
    this.seasonElapsed = 0;
    this.seasonsSeen = new Set<SeasonKey>(['spring']);
    this.parkDay = 1;
    this.todayVisitors = 0;
    this.dayStartMoney = -1;
    this.diary = [];
    this.nextDiaryId = 1;
    this.paintedBiomes = new Set();
    this.breedTimers.clear();
    this.layTimers.clear();
    this.applySeasonVisuals();
  },
};

export type ProgressionSystemMethods = typeof progressionSystemMethods;
