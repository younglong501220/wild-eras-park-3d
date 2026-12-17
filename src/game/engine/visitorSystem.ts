import * as THREE from 'three';

import { ENTRANCE_CELLS, FACILITY_CONFIGS, GRID_SIZE, HALF_WORLD, MAX_VISITORS, VISITOR_SPAWN_INTERVAL } from '../config';
import { createLitterMesh, createVisitorMesh } from '../propFactory';
import { FacilityKey, VisitorMoodSnapshot } from '../types';
import { INITIAL_VISITOR_MOOD } from '../visitorMood';
import { gridToWorld, isEntranceCell, worldToGrid } from '../worldBuilder';
import { VisitorExclaimKind } from '../soundEffects';
import { Visitor } from '../Visitor';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B, VisitorInteractionEvent } from './shared';

export const visitorSystemMethods = {
  addVisitorInteractionListener(
    this: ParkEngine,
    listener: (event: VisitorInteractionEvent) => void
  ): () => void {
    this.visitorListeners.add(listener);
    return () => {
      this.visitorListeners.delete(listener);
    };
  },
  emitVisitorInteraction(this: ParkEngine, event: VisitorInteractionEvent): void {
    for (const listener of this.visitorListeners) {
      listener(event);
    }
  },
  registerVisitorAudioListeners(this: ParkEngine): void {
    // 監聽遊客商店購買與高人氣恐龍觀賞事件，觸發對應 3D 空間音效
    this.addVisitorInteractionListener((event) => {
      if (event.type === 'shop_purchase') {
        this.soundEffects.playShopInteraction(
          event.facilityKey,
          event.worldPos,
          event.visitor.mesh
        );
        if (event.facilityKey === 'waveexhibit') {
          this.soundEffects.playVisitorExclaim('awe', event.worldPos, event.visitor.mesh);
        }
        return;
      }

      if (event.type === 'facility_visit') {
        if (
          event.facilityKey === 'nursing' ||
          event.facilityKey === 'service' ||
          event.facilityKey === 'water' ||
          event.facilityKey === 'fountain'
        ) {
          this.soundEffects.playShopInteraction(
            event.facilityKey,
            event.worldPos,
            event.visitor.mesh
          );
        }
        return;
      }

      if (event.type === 'dino_observe') {
        if (event.isHighPopularity) {
          // 高人氣恐龍觸發驚喜／愉悅讚歎音效
          const kind: VisitorExclaimKind =
            event.popularity >= 84 && event.performanceScore >= 75 ? 'awe' : 'delight';
          this.soundEffects.playVisitorExclaim(kind, event.worldPos, event.visitor.mesh);
        } else {
          this.soundEffects.playVisitorExclaim(
            event.reaction,
            event.worldPos,
            event.visitor.mesh
          );
        }
      }
    });
  },
  findPathBFS(
    this: ParkEngine,
    startGx: number,
    startGz: number,
    goalCheckFn: (gx: number, gz: number) => boolean
  ): THREE.Vector3[] | null {
    const queue: { gx: number; gz: number }[] = [{ gx: startGx, gz: startGz }];
    const visited = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
    const parent: ({ gx: number; gz: number } | null)[][] = Array.from({ length: GRID_SIZE }, () =>
      Array(GRID_SIZE).fill(null)
    );
    visited[startGx][startGz] = true;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (goalCheckFn(cur.gx, cur.gz)) {
        const path: THREE.Vector3[] = [];
        let trace: { gx: number; gz: number } | null = cur;
        while (trace && !(trace.gx === startGx && trace.gz === startGz)) {
          path.unshift(gridToWorld(trace.gx, trace.gz));
          trace = parent[trace.gx][trace.gz];
        }
        return path;
      }

      for (const [dx, dz] of dirs) {
        const nx = cur.gx + dx;
        const nz = cur.gz + dz;
        if (nx < 0 || nx >= GRID_SIZE || nz < 0 || nz >= GRID_SIZE) continue;
        if (visited[nx][nz]) continue;
        const cell = this.grid[nx][nz];
        if (cell !== null) continue; // 柵欄與建築不可直接穿過
        if (!this.isCellOwned(nx, nz)) continue; // 還沒買的地不能走
        if (this.isWaterCell(nx, nz)) continue; // 水池地形不能走
        visited[nx][nz] = true;
        parent[nx][nz] = cur;
        queue.push({ gx: nx, gz: nz });
      }
    }
    return null;
  },
  getBuiltFacilities(this: ParkEngine): { gx: number; gz: number; key: FacilityKey }[] {
    const list: { gx: number; gz: number; key: FacilityKey }[] = [];
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const c = this.grid[gx][gz];
        if (c && c.type === 'facility' && c.facilityKey) {
          list.push({ gx, gz, key: c.facilityKey });
        }
      }
    }
    return list;
  },
  spawnVisitor(this: ParkEngine): void {
    const mesh = createVisitorMesh();
    const entry = ENTRANCE_CELLS[Math.floor(Math.random() * ENTRANCE_CELLS.length)];
    const entryWorld = gridToWorld(entry.gx, entry.gz);
    mesh.position.set(entryWorld.x + (Math.random() - 0.5) * 0.6, 0, HALF_WORLD + 1.4);
    this.scene.add(mesh);

    this.noteServedVisitor();
    this.visitors.push(
      new Visitor({
        id: this.nextId++,
        mesh,
        entryWorld,
      })
    );
  },
  assignVisitorNextStep(this: ParkEngine, v: Visitor): void {
    const curGrid = worldToGrid(v.mesh.position.x, v.mesh.position.z) || { gx: ENTRANCE_CELLS[0].gx, gz: ENTRANCE_CELLS[0].gz };

    // 1. 先檢查遊客是否想去商店、護理站、服務站、水波展區或公共設施
    const facilities = this.getBuiltFacilities();
    if (facilities.length > 0 && v.viewsLeft > 0) {
      let desiredKeys: FacilityKey[] = [];
      const hasFountain = facilities.some((f) => f.key === 'fountain');
      if (v.fatigue > 62) desiredKeys = hasFountain && v.fatigue < 80 ? ['fountain', 'nursing'] : ['nursing', 'fountain'];
      else if (v.toilet > 60) desiredKeys = ['restroom'];
      else if (v.thirst > 58) desiredKeys = Math.random() < 0.5 ? ['drink', 'water'] : ['water', 'drink'];
      else if (v.hunger > 58) desiredKeys = Math.random() < 0.5 ? ['hotdog', 'icecream'] : ['icecream', 'hotdog'];
      else if (!v.guided && facilities.some((f) => f.key === 'service') && Math.random() < 0.5) {
        desiredKeys = ['service'];
      } else if (v.desireGift && v.viewsLeft === 1) {
        desiredKeys = ['gift'];
      } else if (!v.rodeWheel && facilities.some((f) => f.key === 'ferriswheel') && Math.random() < 0.3) {
        desiredKeys = ['ferriswheel'];
      } else if (hasFountain && v.fatigue > 40 && Math.random() < 0.3) {
        desiredKeys = ['fountain'];
      } else if (facilities.some((f) => f.key === 'waveexhibit') && Math.random() < 0.25) {
        desiredKeys = ['waveexhibit'];
      }

      if (desiredKeys.length > 0) {
        // 依喜好順序找：前面的設施有蓋就先去那裡
        const firstKey = desiredKeys.find((k) => facilities.some((f) => f.key === k));
        const candidates = facilities.filter((f) => f.key === firstKey);
        if (candidates.length > 0) {
          const targetF = candidates[Math.floor(Math.random() * candidates.length)];
          const path = this.findPathBFS(
            curGrid.gx,
            curGrid.gz,
            (x, z) => Math.abs(x - targetF.gx) + Math.abs(z - targetF.gz) === 1
          );
          if (path && path.length > 0) {
            v.state = 'seeking_facility';
            v.targetFacility = targetF;
            v.path = path;
            return;
          }
        }
      }
    }

    // 心情太差的遊客會提早回家
    if ((v.excitement ?? 50) < 25 && v.viewsLeft > 1) v.viewsLeft = 1;

    // 2. 若沒有恐龍和動物（且也不去水波展區）或已逛完，離開公園
    if ((this.dinosaurs.length === 0 && this.animals.length === 0) || v.viewsLeft <= 0) {
      v.state = 'leaving';
      const exitCell = ENTRANCE_CELLS[0];
      const path =
        this.findPathBFS(curGrid.gx, curGrid.gz, (x, z) => x === exitCell.gx && z === exitCell.gz) ||
        [];
      path.push(new THREE.Vector3(0, 0, HALF_WORLD + 1.6));
      v.path = path;
      return;
    }

    // 3. 從恐龍和動物裡挑一隻去觀賞：動物迷多半去看動物，恐龍迷多半去看恐龍
    const total = this.dinosaurs.length + this.animals.length;
    let pick = Math.floor(Math.random() * total);
    if (v.fan !== 'both' && this.dinosaurs.length > 0 && this.animals.length > 0 && Math.random() < 0.75) {
      pick =
        v.fan === 'dino'
          ? Math.floor(Math.random() * this.dinosaurs.length)
          : this.dinosaurs.length + Math.floor(Math.random() * this.animals.length);
    }
    let goalGx: number;
    let goalGz: number;
    if (pick < this.dinosaurs.length) {
      const dino = this.dinosaurs[pick];
      v.targetDinoId = dino.id;
      v.targetAnimalId = null;
      goalGx = dino.gx;
      goalGz = dino.gz;
    } else {
      const animal = this.animals[pick - this.dinosaurs.length];
      v.targetAnimalId = animal.id;
      v.targetDinoId = null;
      goalGx = animal.gx;
      goalGz = animal.gz;
    }
    const path = this.findPathBFS(curGrid.gx, curGrid.gz, (x, z) => {
      const d = Math.hypot(x - goalGx, z - goalGz);
      return d >= 1.0 && d <= 2.9;
    });

    if (path && path.length > 0) {
      v.path = path;
      v.state = 'walking';
    } else {
      v.viewsLeft = 0;
      v.state = 'leaving';
      v.path = [new THREE.Vector3(0, 0, HALF_WORLD + 1.6)];
    }
  },
  /** 遊客心情和喜好統計，給管理畫面看 */
  getVisitorMoodSnapshot(this: ParkEngine): VisitorMoodSnapshot {
    const mood: VisitorMoodSnapshot = { ...INITIAL_VISITOR_MOOD };
    let thirsty = 0;
    let hungry = 0;
    let toilet = 0;
    let tired = 0;
    for (const v of this.visitors) {
      const e = v.excitement ?? 50;
      if (e >= 70) mood.happy++;
      else if (e >= 45) mood.ok++;
      else mood.unhappy++;
      if (v.fan === 'animal') mood.animalFans++;
      else if (v.fan === 'dino') mood.dinoFans++;
      else mood.bothFans++;
      if (v.thirst > 80) thirsty++;
      if (v.hunger > 80) hungry++;
      if (v.toilet > 80) toilet++;
      if (v.fatigue > 75) tired++;
    }
    const n = this.visitors.length;
    const counts = this.getBuiltFacilities().reduce<Record<string, number>>((acc, f) => {
      acc[f.key] = (acc[f.key] ?? 0) + 1;
      return acc;
    }, {});
    const need = Math.max(2, Math.ceil(n * 0.25));
    if (n === 0) mood.topThought = '';
    else if (this.getTicketFeedback(this.getFairTicketPrice()) === 'expensive') mood.topThought = '💸 門票太貴了';
    else if (this.litter.length >= 6) mood.topThought = '🗑️ 地上好多垃圾';
    else if (toilet >= need && !counts.restroom) mood.topThought = '🚻 找不到廁所';
    else if (thirsty >= need && !counts.drink && !counts.water) mood.topThought = '🥤 好渴，想買飲料';
    else if (hungry >= need && !counts.hotdog && !counts.icecream) mood.topThought = '🌭 肚子好餓，想吃東西';
    else if (tired >= need && !counts.fountain && !counts.nursing) mood.topThought = '😮‍💨 走好累，想坐下來休息';
    else if (mood.animalFans > 0 && this.animals.length === 0) mood.topThought = '🐼 想看動物，可是還沒有';
    else if (mood.dinoFans > 0 && this.dinosaurs.length === 0) mood.topThought = '🦖 想看恐龍，可是還沒有';
    else if (this.currentWeather === 'rainy') mood.topThought = this.season === 'winter' ? '❄️ 好冷喔' : '☔ 下雨了，想找地方躲雨';
    else if (mood.happy >= mood.unhappy + mood.ok) mood.topThought = '😄 玩得好開心！';
    else mood.topThought = '🙂 還不錯';
    return mood;
  },
  maybeDropLitter(this: ParkEngine, gx: number, gz: number): void {
    if (isEntranceCell(gx, gz)) return;
    if (this.litter.length >= 16) return;
    if (this.litter.some((l) => l.gx === gx && l.gz === gz)) return;

    // 附近 3.5 格內有垃圾桶則大幅降低亂丟垃圾機率
    const facilities = this.getBuiltFacilities();
    const hasBinNearby = facilities.some(
      (f) => f.key === 'trashbin' && Math.hypot(f.gx - gx, f.gz - gz) <= 3.8
    );
    const chance = hasBinNearby ? 0.04 : 0.24;
    if (Math.random() > chance) return;

    const mesh = createLitterMesh();
    const pos = gridToWorld(gx, gz);
    mesh.position.set(pos.x + (Math.random() - 0.5) * 0.5, 0, pos.z + (Math.random() - 0.5) * 0.5);
    this.scene.add(mesh);
    this.litter.push({ id: this.nextId++, gx, gz, mesh });
  },
  updateVisitors(this: ParkEngine, dt: number): void {
    const fairPrice = this.getFairTicketPrice();
    const feedback = this.getTicketFeedback(fairPrice);

    const creatureCount = this.dinosaurs.length + this.animals.length;
    let targetCap =
      creatureCount === 0
        ? 2
        : Math.min(MAX_VISITORS, 4 + creatureCount * 2 + this.getShopCount());

    let spawnInterval = VISITOR_SPAWN_INTERVAL;
    if (feedback === 'cheap') {
      targetCap = Math.min(MAX_VISITORS + 4, targetCap + 4);
      spawnInterval = VISITOR_SPAWN_INTERVAL * 0.78;
    } else if (feedback === 'expensive') {
      const ratio = this.ticketPrice / Math.max(1, fairPrice);
      targetCap = Math.max(1, Math.round(targetCap * Math.max(0.25, 1 / ratio)));
      spawnInterval = VISITOR_SPAWN_INTERVAL * Math.min(2.8, Math.pow(ratio, 1.3));
    }

    // 天氣對訪客數量的影響：下雨時大幅減少訪客上限與入園頻率；大霧時微幅減少
    if (this.currentWeather === 'rainy') {
      targetCap = Math.max(1, Math.round(targetCap * 0.42));
      spawnInterval *= 2.35;
    } else if (this.currentWeather === 'foggy') {
      targetCap = Math.max(1, Math.round(targetCap * 0.82));
      spawnInterval *= 1.25;
    }

    // 季節和園區等級會讓遊客來得快一點或慢一點
    spawnInterval /= this.getSeasonVisitorMult();

    this.visitorSpawnTimer -= dt;
    if (this.visitorSpawnTimer <= 0) {
      this.visitorSpawnTimer = spawnInterval;
      if (this.visitors.length < targetCap) {
        this.spawnVisitor();
      }
    }

    for (let i = this.visitors.length - 1; i >= 0; i--) {
      const v = this.visitors[i];
      v.updateNeeds(dt);
      v.updateWalkMotion();

      if (v.state === 'viewing' || v.state === 'using_facility') {
        v.waitTimer -= dt;
        v.mesh.position.y =
          v.state === 'viewing' ? Math.abs(Math.sin(v.animPhase * 0.6)) * 0.12 : 0;

        if (v.state === 'viewing') {
          const targetDino = this.dinosaurs.find((d) => d.id === v.targetDinoId);
          const targetAnimal = targetDino ? undefined : this.animals.find((a) => a.id === v.targetAnimalId);
          const lookAt = targetDino ? targetDino.mesh.position : targetAnimal ? targetAnimal.mesh.position : null;
          if (lookAt) {
            v.mesh.rotation.y = Math.atan2(
              lookAt.x - v.mesh.position.x,
              lookAt.z - v.mesh.position.z
            );
          }
        }

        if (v.waitTimer <= 0) {
          v.mesh.position.y = 0;
          if (v.state === 'viewing') {
            v.viewsLeft -= 1;
            const g = worldToGrid(v.mesh.position.x, v.mesh.position.z);
            if (g) this.maybeDropLitter(g.gx, g.gz);
          }
          this.assignVisitorNextStep(v);
        }
        continue;
      }

      if (v.path.length > 0) {
        const nextPt = v.path[0];
        _vec3B.subVectors(nextPt, v.mesh.position);
        _vec3B.y = 0;
        const dist = _vec3B.length();
        if (dist < 0.1) {
          v.mesh.position.x = nextPt.x;
          v.mesh.position.z = nextPt.z;
          v.path.shift();
        } else {
          _vec3B.normalize();
          v.mesh.position.addScaledVector(_vec3B, Math.min(dist, v.speed * dt));
          v.mesh.rotation.y = Math.atan2(_vec3B.x, _vec3B.z);
        }
      } else {
        if (v.state === 'entering') {
          this.money += this.ticketPrice;
          this.currentFinance.gateRevenue += this.ticketPrice;
          this.recordRevenue(this.ticketPrice);
          this.spawnPopup(v.mesh.position, `+$${this.ticketPrice} 入園門票`, 'ticket');
          this.assignVisitorNextStep(v);
        } else if (v.state === 'walking') {
          v.state = 'viewing';
          v.waitTimer = 1.9 + Math.random() * 1.2;
          const animal = v.targetAnimalId !== null ? this.animals.find((a) => a.id === v.targetAnimalId) : undefined;
          if (animal) {
            const outcome = v.interactWithAnimal(animal, this.satisfaction);
            this.money += outcome.earned;
            this.currentFinance.ticketRevenue += outcome.earned;
            this.recordRevenue(outcome.earned);
            this.soundEffects.playVisitorExclaim(outcome.reaction, v.mesh.position, v.mesh);
            this.spawnPopup(
              v.mesh.position,
              outcome.exclaimPopup
                ? `+$${outcome.earned} ${outcome.exclaimPopup}`
                : `+$${outcome.earned}`,
              'ticket'
            );
          }
          const dino = animal ? undefined : this.dinosaurs.find((d) => d.id === v.targetDinoId);
          if (dino) {
            const outcome = v.interactWithDinosaur(dino, this.satisfaction);
            const geneIncomeBonus = this.unlockedTechs.has('gene_attraction_boost')
              ? Math.round(outcome.earned * 0.15)
              : 0;
            const finalEarned = outcome.earned + geneIncomeBonus;
            if (geneIncomeBonus > 0) {
              dino.totalRevenue += geneIncomeBonus;
            }
            this.money += finalEarned;
            this.currentFinance.ticketRevenue += finalEarned;
            this.recordRevenue(finalEarned);
            this.emitVisitorInteraction({
              type: 'dino_observe',
              visitor: v,
              dino,
              popularity: dino.popularity,
              performanceScore: dino.performanceScore,
              reaction: outcome.reaction,
              isHighPopularity: outcome.isHighPopularity,
              worldPos: v.mesh.position,
            });
            this.spawnPopup(
              v.mesh.position,
              outcome.exclaimPopup
                ? `+$${outcome.earned} ${outcome.exclaimPopup}`
                : `+$${outcome.earned}`,
              'ticket'
            );
          }
        } else if (v.state === 'seeking_facility' && v.targetFacility) {
          const facilityWorld = gridToWorld(v.targetFacility.gx, v.targetFacility.gz);
          const fCfg = FACILITY_CONFIGS[v.targetFacility.key];
          if (fCfg) {
            const outcome = v.interactWithFacility(fCfg, facilityWorld);
            if (outcome.revenue > 0) {
              this.money += outcome.revenue;
              this.currentFinance.shopRevenue += outcome.revenue;
              this.recordRevenue(outcome.revenue);
            }
            if (outcome.isShopPurchase) {
              this.emitVisitorInteraction({
                type: 'shop_purchase',
                visitor: v,
                facilityKey: fCfg.key,
                facilityName: fCfg.name,
                revenue: outcome.revenue,
                worldPos: v.mesh.position,
              });
            } else {
              this.emitVisitorInteraction({
                type: 'facility_visit',
                visitor: v,
                facilityKey: fCfg.key,
                facilityName: fCfg.name,
                worldPos: v.mesh.position,
              });
            }
            for (const pop of outcome.popups) {
              this.spawnPopup(v.mesh.position, pop.text, pop.variant);
            }
          } else {
            v.state = 'using_facility';
            v.waitTimer = 1.3;
            v.targetFacility = null;
          }
        } else if (v.state === 'leaving') {
          this.scene.remove(v.mesh);
          this.visitors.splice(i, 1);
        }
      }
    }
  },
};

export type VisitorSystemMethods = typeof visitorSystemMethods;
