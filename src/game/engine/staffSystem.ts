import { dinoFeedGrowth } from '../dinoLook';
import * as THREE from 'three';

import { CLOWN_ACT_INFO, ENTRANCE_CELLS, FEED_PACK_AMOUNT, FEED_PACK_COST, GRID_SIZE, STAFF_CONFIGS } from '../config';
import { createStaffMesh } from '../propFactory';
import { ClownAct, ClownActSetting, StaffEntity, StaffRole } from '../types';
import { gridToWorld, worldToGrid } from '../worldBuilder';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B } from './shared';

export const staffSystemMethods = {
  getStaffSpeed(this: ParkEngine, role: StaffRole): number {
    if (role === 'cleaner') return this.unlockedTechs.has('staff_cleaner_boost') ? 4.3 : 2.8;
    if (role === 'keeper') return this.unlockedTechs.has('staff_keeper_boost') ? 4.0 : 2.6;
    if (role === 'security') return this.unlockedTechs.has('staff_security_boost') ? 3.5 : 2.5;
    return 2.7;
  },
  /** 小丑表演節目：隨機或固定一種 */
  setClownAct(this: ParkEngine, act: ClownActSetting): void {
    this.clownAct = act;
    const label = act === 'random' ? '隨機' : CLOWN_ACT_INFO[act].name;
    this.callbacks.onToast(`小丑表演改成：${label}`, 'info');
    this.emitSnapshot();
  },
  /** 表演開始：附近遊客走過來圍成一圈 */
  gatherShowCrowd(this: ParkEngine, s: StaffEntity): number {
    const center = s.mesh.position;
    const cands = this.visitors.filter(
      (v) =>
        (v.state === 'walking' || v.state === 'viewing') &&
        v.mesh.position.distanceTo(center) < 11 &&
        Math.random() < (v.family.length > 0 ? 0.95 : 0.65)
    );
    cands.sort((a, b) => a.mesh.position.distanceTo(center) - b.mesh.position.distanceTo(center));
    const crowd = cands.slice(0, 10);
    const usedAngles: number[] = [];
    let joined = 0;
    for (const v of crowd) {
      const base = Math.atan2(v.mesh.position.x - center.x, v.mesh.position.z - center.z);
      const radius = v.family.length > 0 ? 2.3 : 1.9;
      let spot: THREE.Vector3 | null = null;
      for (const off of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2.0, -2.0, Math.PI]) {
        const ang = base + off;
        if (usedAngles.some((a) => Math.abs(Math.atan2(Math.sin(a - ang), Math.cos(a - ang))) < 0.42)) continue;
        const x = center.x + Math.sin(ang) * radius;
        const z = center.z + Math.cos(ang) * radius;
        const g = worldToGrid(x, z);
        if (!g) continue;
        if (this.grid[g.gx][g.gz] !== null || !this.isCellOwned(g.gx, g.gz) || this.isWaterCell(g.gx, g.gz)) continue;
        usedAngles.push(ang);
        spot = new THREE.Vector3(x, 0, z);
        break;
      }
      if (!spot) continue;
      const from = worldToGrid(v.mesh.position.x, v.mesh.position.z);
      const to = worldToGrid(spot.x, spot.z);
      if (!from || !to) continue;
      const path =
        from.gx === to.gx && from.gz === to.gz
          ? []
          : this.findPathBFS(from.gx, from.gz, (x, z) => x === to.gx && z === to.gz);
      if (!path) continue;
      path.push(spot);
      v.state = 'watching_show';
      v.watchingStaffId = s.id;
      v.targetDinoId = null;
      v.targetAnimalId = null;
      v.path = path;
      v.waitTimer = 999;
      v.photoTaken = false;
      joined++;
    }
    return joined;
  },
  /** 表演員：原地表演（拋球、氣球狗、翻跟斗），附近遊客打賞 */
  updatePerformerShow(this: ParkEngine, s: StaffEntity, dt: number): void {
    s.performTimer = (s.performTimer ?? 0) - dt;
    const balls = s.mesh.userData.jugglingBalls as THREE.Object3D[] | undefined;
    const arms = s.mesh.userData.arms as THREE.Object3D[] | undefined;
    const legs = s.mesh.userData.legs as THREE.Object3D[] | undefined;
    const dog = s.mesh.userData.balloonDog as THREE.Object3D | undefined;
    const t = s.animPhase * 0.55;
    const act: ClownAct = s.act ?? 'juggle';
    const total = s.actDuration ?? 12;
    const elapsed = total - s.performTimer;
    const base = s.mesh.userData.showBase as THREE.Vector3 | undefined;

    if (act === 'juggle') {
      if (balls) {
        balls.forEach((ball, i) => {
          const ph = t + (i * Math.PI * 2) / 3;
          ball.visible = true;
          ball.position.set(Math.cos(ph) * 0.22, 1.28 + Math.abs(Math.sin(ph)) * 0.5, 0.32);
        });
      }
      if (arms && arms.length === 2) {
        arms[0].rotation.x = -1.1 + Math.sin(t * 2) * 0.25;
        arms[1].rotation.x = -1.1 - Math.sin(t * 2) * 0.25;
      }
      s.mesh.position.y = Math.abs(Math.sin(t)) * 0.05;
    } else if (act === 'balloon') {
      // 一邊扭氣球一邊慢慢做出氣球狗，最後送給小朋友
      const k = Math.min(1, elapsed / (total * 0.7));
      if (dog) {
        dog.visible = !s.actGiftDone;
        dog.scale.setScalar(0.25 + 0.75 * k);
        dog.rotation.z = Math.sin(t * 1.5) * 0.15 * (1 - k);
        dog.position.y = k < 1 ? 1.12 : 1.12 + Math.min(0.5, (elapsed - total * 0.7) * 0.6);
      }
      if (arms && arms.length === 2) {
        const twist = k < 1 ? Math.sin(t * 3) * 0.3 : -0.6;
        arms[0].rotation.x = -1.0 + twist;
        arms[1].rotation.x = -1.0 - twist;
      }
      s.mesh.position.y = 0;
      if (!s.actGiftDone && elapsed >= total * 0.82) {
        s.actGiftDone = true;
        const kidFamily = this.visitors.find((v) => v.watchingStaffId === s.id && v.kidCount > 0);
        if (kidFamily) {
          kidFamily.excitement = Math.min(100, kidFamily.excitement + 20);
          this.spawnPopup(kidFamily.mesh.position, '🎈 小朋友拿到氣球狗了！', 'shop');
        } else {
          this.spawnPopup(s.mesh.position, '🎈 氣球狗完成！', 'shop');
        }
        this.soundEffects.playVisitorExclaim('delight', s.mesh.position, s.mesh);
      }
    } else if (base) {
      // 翻跟斗：蹲下、跳起來往後翻一圈、張開手謝幕
      const cycle = 2.4;
      const u = (elapsed % cycle) / cycle;
      let jumpY = 0;
      let flip = 0;
      let armX = 0;
      let legX = 0;
      if (u < 0.2) {
        jumpY = -0.08 * Math.sin((u / 0.2) * Math.PI);
        armX = -0.4;
      } else if (u < 0.55) {
        const f = (u - 0.2) / 0.35;
        jumpY = Math.sin(f * Math.PI) * 1.0;
        flip = -Math.PI * 2 * (f * f * (3 - 2 * f));
        armX = -2.6;
        legX = -1.1 * Math.sin(f * Math.PI);
      } else {
        armX = -2.8 + Math.sin(t * 2) * 0.15;
      }
      const pivot = 0.6;
      const yaw = s.mesh.rotation.y;
      s.mesh.rotation.order = 'YXZ';
      s.mesh.rotation.x = flip;
      const sf = Math.sin(flip);
      s.mesh.position.set(
        base.x - pivot * sf * Math.sin(yaw),
        jumpY + pivot - pivot * Math.cos(flip),
        base.z - pivot * sf * Math.cos(yaw)
      );
      if (arms && arms.length === 2) {
        arms[0].rotation.x = armX;
        arms[1].rotation.x = armX;
      }
      if (legs && legs.length === 2) {
        legs[0].rotation.x = legX;
        legs[1].rotation.x = legX;
      }
    }

    s.tipTimer = (s.tipTimer ?? 0) - dt;
    if (s.tipTimer <= 0) {
      s.tipTimer = 1.5;
      let total = 0;
      let audience = 0;
      for (const v of this.visitors) {
        if (v.state === 'leaving' || v.state === 'entering') continue;
        const watching = v.watchingStaffId === s.id && v.path.length === 0;
        if (!watching && v.mesh.position.distanceTo(s.mesh.position) > 5.5) continue;
        audience++;
        v.excitement = Math.min(100, (v.excitement ?? 50) + 3);
        if (Math.random() < (watching ? 0.5 : 0.4)) {
          total += Math.round((4 + Math.random() * 6) * (0.6 + (v.excitement ?? 50) / 100) * v.spendFactor);
        }
      }
      if (total > 0) {
        this.money += total;
        this.currentFinance.ticketRevenue += total;
        this.recordRevenue(total);
        this.performerTips += total;
        this.spawnPopup(s.mesh.position, `🤹 +$${total} 打賞`, 'ticket');
      } else if (audience === 0 && s.performTimer > 2 && !this.isPlayerWatching(s.mesh.position)) {
        // 沒人看就早點收工，換個地方
        s.performTimer = Math.min(s.performTimer, 1.5);
      }
    }

    if (s.performTimer <= 0) {
      s.performTimer = 0;
      if (balls) for (const b of balls) b.visible = false;
      if (dog) dog.visible = false;
      s.mesh.rotation.x = 0;
      if (base) s.mesh.position.set(base.x, 0, base.z);
      s.mesh.position.y = 0;
      if (legs && legs.length === 2) {
        legs[0].rotation.x = 0;
        legs[1].rotation.x = 0;
      }
      s.workTimer = 2.5;
      if (this.visitors.some((v) => v.watchingStaffId === s.id)) {
        this.spawnPopup(s.mesh.position, '🤡 謝謝大家！', 'shop');
      }
    }
  },
  /** 表演員：找遊客最多的地方走過去 */
  pickPerformerSpot(this: ParkEngine, s: StaffEntity, curGx: number, curGz: number): boolean {
    const sample = this.visitors.filter((v) => v.state !== 'leaving' && v.state !== 'entering');
    if (sample.length === 0) return false;
    let best: { x: number; z: number } | null = null;
    let bestCount = 0;
    for (let i = 0; i < Math.min(12, sample.length); i++) {
      const v = sample[Math.floor(Math.random() * sample.length)];
      const p = v.mesh.position;
      let count = 0;
      for (const o of sample) if (o.mesh.position.distanceTo(p) < 6) count++;
      // 別的表演員已經在附近表演，就換地方
      const taken = this.staff.some(
        (o) => o !== s && o.role === 'performer' && (o.performTimer ?? 0) > 0 && o.mesh.position.distanceTo(p) < 7
      );
      if (!taken && count > bestCount) {
        bestCount = count;
        best = { x: p.x, z: p.z };
      }
    }
    if (!best) return false;
    const g = worldToGrid(best.x, best.z);
    if (!g) return false;
    const path = this.findPathBFS(curGx, curGz, (x, z) => {
      const d = Math.hypot(x - g.gx, z - g.gz);
      return d >= 1 && d <= 2.2;
    });
    if (!path) return false;
    s.path = path;
    s.performNext = true;
    return true;
  },
  hireStaff(this: ParkEngine, role: StaffRole): void {
    const cfg = STAFF_CONFIGS[role];
    if (this.money < cfg.hireCost) {
      this.callbacks.onToast(`資金不足！聘僱${cfg.name}需要 $${cfg.hireCost}`, 'error');
      return;
    }
    this.money -= cfg.hireCost;
    const mesh = createStaffMesh(role);
    const entry = ENTRANCE_CELLS[0];
    const startPos = gridToWorld(entry.gx, entry.gz);
    mesh.position.set(startPos.x, 0, startPos.z);
    this.scene.add(mesh);

    const staffSpeed = this.getStaffSpeed(role);

    this.staff.push({
      id: this.nextId++,
      role,
      mesh,
      gx: entry.gx,
      gz: entry.gz,
      path: [],
      workTimer: 0.5,
      targetLitterId: null,
      targetDinoId: null,
      speed: staffSpeed,
      animPhase: Math.random() * Math.PI * 2,
    });

    this.callbacks.onToast(`已聘僱一位${cfg.name}上崗工作！`, 'success');
    this.recalcMetrics();
    this.emitSnapshot();
  },
  fireStaff(this: ParkEngine, role: StaffRole): void {
    const idx = this.staff.findIndex((s) => s.role === role);
    if (idx === -1) return;
    const removed = this.staff[idx];
    this.scene.remove(removed.mesh);
    this.staff.splice(idx, 1);
    this.callbacks.onToast(`已解僱一名${STAFF_CONFIGS[role].name}`, 'info');
    this.recalcMetrics();
    this.emitSnapshot();
  },
  updateStaff(this: ParkEngine, dt: number): void {
    for (const s of this.staff) {
      s.animPhase += dt * 9;
      const legs = s.mesh.userData.legs as THREE.Object3D[] | undefined;
      const arms = s.mesh.userData.arms as THREE.Object3D[] | undefined;
      const swing = s.path.length > 0 ? Math.sin(s.animPhase) * 0.45 : 0;
      if (legs && legs.length === 2) {
        legs[0].rotation.x = swing;
        legs[1].rotation.x = -swing;
      }
      if (arms && arms.length === 2) {
        arms[0].rotation.x = -swing * 0.55;
        arms[1].rotation.x = swing * 0.4;
      }

      if (s.role === 'performer' && (s.performTimer ?? 0) > 0) {
        this.updatePerformerShow(s, dt);
        continue;
      }

      if (s.path.length > 0) {
        const nextPt = s.path[0];
        _vec3B.subVectors(nextPt, s.mesh.position);
        _vec3B.y = 0;
        const dist = _vec3B.length();
        if (dist < 0.1) {
          s.mesh.position.x = nextPt.x;
          s.mesh.position.z = nextPt.z;
          const g = worldToGrid(s.mesh.position.x, s.mesh.position.z);
          if (g) {
            s.gx = g.gx;
            s.gz = g.gz;
          }
          s.path.shift();
        } else {
          _vec3B.normalize();
          s.mesh.position.addScaledVector(_vec3B, Math.min(dist, s.speed * dt));
          s.mesh.rotation.y = Math.atan2(_vec3B.x, _vec3B.z);
        }
        continue;
      }

      s.workTimer -= dt;
      if (s.workTimer > 0) continue;

      const curGrid = worldToGrid(s.mesh.position.x, s.mesh.position.z) || { gx: 7, gz: 15 };

      if (s.role === 'performer') {
        if (s.performNext) {
          // 走到了：面向最近的遊客，開始表演
          s.performNext = false;
          const acts: ClownAct[] = ['juggle', 'balloon', 'tumble'];
          const act = this.clownAct === 'random' ? acts[Math.floor(Math.random() * acts.length)] : this.clownAct;
          const info = CLOWN_ACT_INFO[act];
          s.act = act;
          s.actDuration = info.duration;
          s.actGiftDone = false;
          s.performTimer = info.duration;
          s.tipTimer = 0.8;
          s.mesh.userData.showBase = s.mesh.position.clone();
          let nearest: THREE.Vector3 | null = null;
          let nd = Infinity;
          for (const v of this.visitors) {
            const d = v.mesh.position.distanceTo(s.mesh.position);
            if (d < nd) {
              nd = d;
              nearest = v.mesh.position;
            }
          }
          if (nearest) s.mesh.rotation.y = Math.atan2(nearest.x - s.mesh.position.x, nearest.z - s.mesh.position.z);
          this.spawnPopup(s.mesh.position, `${info.icon} 小丑表演：${info.name}！`, 'shop');
          this.gatherShowCrowd(s);
          this.soundEffects.playVisitorExclaim('delight', s.mesh.position, s.mesh);
          continue;
        }
        if (this.pickPerformerSpot(s, curGrid.gx, curGrid.gz)) {
          s.workTimer = 0.3;
          continue;
        }
      }

      if (s.role === 'cleaner') {
        // 清理抵達的垃圾
        if (s.targetLitterId !== null) {
          const lIdx = this.litter.findIndex((l) => l.id === s.targetLitterId);
          if (lIdx !== -1) {
            this.scene.remove(this.litter[lIdx].mesh);
            this.litter.splice(lIdx, 1);
          }
          s.targetLitterId = null;
        }
        if (this.litter.length > 0) {
          const target = this.litter[0];
          const path = this.findPathBFS(curGrid.gx, curGrid.gz, (x, z) => x === target.gx && z === target.gz);
          if (path) {
            s.targetLitterId = target.id;
            s.path = path;
            s.workTimer = this.unlockedTechs.has('staff_cleaner_boost') ? 0.25 : 0.6;
            continue;
          }
        }
      } else if (s.role === 'keeper') {
        // 餵食飢餓恐龍
        if (s.targetDinoId !== null) {
          const dino = this.dinosaurs.find((d) => d.id === s.targetDinoId);
          const feedUsed = this.unlockedTechs.has('staff_keeper_boost') ? 5 : 10;
          if (dino && dino.satiety < 85) {
            if (this.feedStock < feedUsed && this.autoBuyFeed && this.money >= FEED_PACK_COST) {
              this.money -= FEED_PACK_COST;
              this.feedStock += FEED_PACK_AMOUNT;
              this.currentFinance.feedCost += FEED_PACK_COST;
            }
            if (this.feedStock >= feedUsed) {
              this.feedStock -= feedUsed;
              dino.satiety = 100;
              dino.growth = Math.min(100, dino.growth + dinoFeedGrowth(this.growDays));
              this.triggerDinoEating(dino, 2.8);
              this.updateDinoPerformance(dino);
              this.spawnPopup(dino.mesh.position, '🥩 飼養員已投餵', 'shop');
            }
          }
          s.targetDinoId = null;
        }
        // 餵食飢餓動物（花的是動物的飼料錢）
        if (s.targetAnimalId != null) {
          const animal = this.animals.find((a) => a.id === s.targetAnimalId);
          if (animal && animal.hunger < 70) this.feedAnimal(animal.id, true);
          s.targetAnimalId = null;
        }
        const hungryAnimal = this.animals
          .filter((a) => a.hunger < 45)
          .sort((a, b) => a.hunger - b.hunger)[0];
        const hungry = this.dinosaurs
          .filter((d) => d.satiety < 65)
          .sort((a, b) => a.satiety - b.satiety)[0];
        if (hungryAnimal && (!hungry || hungryAnimal.hunger / 100 < hungry.satiety / 100)) {
          const path = this.findPathBFS(
            curGrid.gx,
            curGrid.gz,
            (x, z) => Math.hypot(x - hungryAnimal.gx, z - hungryAnimal.gz) <= 2.6
          );
          if (path) {
            s.targetAnimalId = hungryAnimal.id;
            s.path = path;
            s.workTimer = this.unlockedTechs.has('staff_keeper_boost') ? 0.55 : 1.0;
            continue;
          }
        }
        if (hungry) {
          const path = this.findPathBFS(
            curGrid.gx,
            curGrid.gz,
            (x, z) => Math.hypot(x - hungry.gx, z - hungry.gz) <= 2.6
          );
          if (path) {
            s.targetDinoId = hungry.id;
            s.path = path;
            s.workTimer = this.unlockedTechs.has('staff_keeper_boost') ? 0.55 : 1.0;
            continue;
          }
        }
      }

      // 隨機巡邏
      let rx = Math.floor(Math.random() * GRID_SIZE);
      let rz = Math.floor(Math.random() * GRID_SIZE);
      for (let tries = 0; tries < 12 && !this.isCellOwned(rx, rz); tries++) {
        rx = Math.floor(Math.random() * GRID_SIZE);
        rz = Math.floor(Math.random() * GRID_SIZE);
      }
      const patrolPath = this.findPathBFS(curGrid.gx, curGrid.gz, (x, z) => x === rx && z === rz);
      s.path = patrolPath || [];
      s.workTimer = 1.4;
    }
  },
};

export type StaffSystemMethods = typeof staffSystemMethods;
