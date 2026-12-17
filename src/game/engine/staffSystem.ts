import * as THREE from 'three';

import { ENTRANCE_CELLS, FEED_PACK_AMOUNT, FEED_PACK_COST, GRID_SIZE, STAFF_CONFIGS } from '../config';
import { createStaffMesh } from '../propFactory';
import { StaffEntity, StaffRole } from '../types';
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
  /** 表演員：原地拋球表演，附近遊客打賞 */
  updatePerformerShow(this: ParkEngine, s: StaffEntity, dt: number): void {
    s.performTimer = (s.performTimer ?? 0) - dt;
    const balls = s.mesh.userData.jugglingBalls as THREE.Object3D[] | undefined;
    const arms = s.mesh.userData.arms as THREE.Object3D[] | undefined;
    const t = s.animPhase * 0.55;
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

    s.tipTimer = (s.tipTimer ?? 0) - dt;
    if (s.tipTimer <= 0) {
      s.tipTimer = 1.5;
      let total = 0;
      let audience = 0;
      for (const v of this.visitors) {
        if (v.state === 'leaving' || v.state === 'entering') continue;
        if (v.mesh.position.distanceTo(s.mesh.position) > 5.5) continue;
        audience++;
        v.excitement = Math.min(100, (v.excitement ?? 50) + 3);
        if (Math.random() < 0.4) total += Math.round((4 + Math.random() * 6) * (0.6 + (v.excitement ?? 50) / 100));
      }
      if (total > 0) {
        this.money += total;
        this.currentFinance.ticketRevenue += total;
        this.recordRevenue(total);
        this.performerTips += total;
        this.spawnPopup(s.mesh.position, `🤹 +$${total} 打賞`, 'ticket');
      } else if (audience === 0 && s.performTimer > 2) {
        // 沒人看就早點收工，換個地方
        s.performTimer = Math.min(s.performTimer, 1.5);
      }
    }

    if (s.performTimer <= 0) {
      s.performTimer = 0;
      if (balls) for (const b of balls) b.visible = false;
      s.mesh.position.y = 0;
      s.workTimer = 2.5;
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
          s.performTimer = 9;
          s.tipTimer = 0.8;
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
          this.spawnPopup(s.mesh.position, '🤹 拋球表演開始！', 'shop');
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
              dino.growth = Math.min(100, dino.growth + 25);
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
