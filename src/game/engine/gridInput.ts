import * as THREE from 'three';

import { DINO_SPECIES, FACILITY_CONFIGS, FENCE_COST, GRID_SIZE } from '../config';
import { createDinosaurShell } from '../dinosaurFactory';
import { createFenceMesh, refreshFenceAndNeighbors } from '../propFactory';
import { DinoEntity, DinoSpeciesConfig } from '../types';
import { gridToWorld, isEntranceCell } from '../worldBuilder';
import { isStreetCell, plotAt, zoneOf } from '../land';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B } from './shared';

export const gridInputMethods = {
  // ===========================================================================
  // Events & Raycasting + First-Person Camera Controls
  // ===========================================================================
  bindEvents(this: ParkEngine): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
  },
  updateNDC(this: ParkEngine, clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  },
  raycastCellAtPointer(this: ParkEngine, clientX: number, clientY: number): { gx: number; gz: number } | null {
    this.updateNDC(clientX, clientY);
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // 拆除模式下優先偵測場上立體設施（如護理站、服務站屋頂）與柵欄，確保點擊建築本體即可命中該格
    if (this.activeTool === 'demolish') {
      const structureMeshes: THREE.Object3D[] = [];
      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          const cell = this.grid[x][z];
          if (cell) structureMeshes.push(cell.mesh);
        }
      }
      if (structureMeshes.length > 0) {
        const structHits = this.raycaster.intersectObjects(structureMeshes, true);
        if (structHits.length > 0) {
          let cur: THREE.Object3D | null = structHits[0].object;
          while (cur) {
            const coords = cur.userData?.cellCoords as { gx: number; gz: number } | undefined;
            if (coords) return coords;
            if (typeof cur.userData?.gx === 'number' && typeof cur.userData?.gz === 'number') {
              return { gx: cur.userData.gx, gz: cur.userData.gz };
            }
            cur = cur.parent;
          }
        }
      }
    }

    const hits = this.raycaster.intersectObjects(this.grassTileMeshes, false);
    if (hits.length === 0) return null;
    const { gx, gz } = hits[0].object.userData as { gx: number; gz: number };
    return { gx, gz };
  },
  updatePointerHover(this: ParkEngine, clientX: number, clientY: number): void {
    const cell = this.raycastCellAtPointer(clientX, clientY);
    if (!cell) {
      this.hoverIndicator.visible = false;
      this.hoveredCell = null;
      return;
    }

    const { gx, gz } = cell;
    this.hoveredCell = { gx, gz };

    if (this.activeTool === 'inspect') {
      this.hoverIndicator.visible = false;
      return;
    }

    const worldPos = gridToWorld(gx, gz);
    this.hoverIndicator.position.set(worldPos.x, 0.08, worldPos.z);
    this.hoverIndicator.scale.set(1, 1, 1);
    this.hoverIndicator.visible = true;

    const mat = this.hoverIndicator.material as THREE.MeshBasicMaterial;
    if (this.activeTool === 'land') {
      // 購地模式：整塊地一起亮起來
      const plot = isStreetCell(gx, gz) ? null : plotAt(gx, gz);
      if (!plot) {
        this.hoverIndicator.visible = false;
        return;
      }
      const a = gridToWorld(plot.minGx, plot.minGz);
      const b = gridToWorld(plot.maxGx, plot.maxGz);
      this.hoverIndicator.position.set((a.x + b.x) / 2, 0.08, (a.z + b.z) / 2);
      this.hoverIndicator.scale.set(plot.maxGx - plot.minGx + 1, 1, plot.maxGz - plot.minGz + 1);
      const ok = this.getPlotPurchaseState(plot).ok && this.money >= this.getNextLandPrice();
      mat.color.setHex(ok ? 0x10b981 : 0xef4444);
    } else if (this.activeTool === 'demolish') {
      const hasObj =
        this.grid[gx][gz] !== null ||
        this.findDinoAtCell(gx, gz) !== null ||
        this.findAnimalAtCell(gx, gz) !== null ||
        this.findEggAtCell(gx, gz) !== null;
      mat.color.setHex(hasObj ? 0xf59e0b : 0x64748b);
    } else if (this.activeTool === 'dino' || this.activeTool === 'egg') {
      const ok =
        this.canBuildAtCell(gx, gz) &&
        this.checkDinoEnclosureCompatibility(gx, gz, this.selectedDinoType).ok;
      mat.color.setHex(ok && this.isDinoZoneCell(gx, gz) ? 0x10b981 : 0xef4444);
    } else if (this.activeTool === 'animal') {
      const ok = !this.isCellBlockedForAnimal(gx, gz) && !this.findAnimalAtCell(gx, gz);
      mat.color.setHex(ok ? 0x10b981 : 0xef4444);
    } else if (this.activeTool === 'biome') {
      const ok = this.isAnimalZoneCell(gx, gz) && this.grid[gx][gz] === null;
      mat.color.setHex(ok ? 0x38bdf8 : 0xef4444);
    } else {
      mat.color.setHex(this.canBuildAtCell(gx, gz) ? 0x10b981 : 0xef4444);
    }
  },
  // ===========================================================================
  // Enclosure Region & Coexistence Rules (區域共處規定)
  // ===========================================================================
  getRegionCells(this: ParkEngine, startGx: number, startGz: number): Set<string> {
    const region = new Set<string>();
    if (this.grid[startGx]?.[startGz]?.type === 'fence') return region;

    const queue: [number, number][] = [[startGx, startGz]];
    region.add(`${startGx},${startGz}`);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    while (queue.length > 0) {
      const [cx, cz] = queue.shift()!;
      for (const [dx, dz] of dirs) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= GRID_SIZE || nz < 0 || nz >= GRID_SIZE) continue;
        const key = `${nx},${nz}`;
        if (region.has(key)) continue;
        const cell = this.grid[nx][nz];
        if (cell && cell.type === 'fence') continue;
        region.add(key);
        queue.push([nx, nz]);
      }
    }
    return region;
  },
  /**
   * 恐龍區域規定：
   * - 不同肉食恐龍品種不可放在同一區域（例如暴龍不可與迅猛龍或棘龍同區）。
   * - 同品種肉食恐龍可以同區；肉食恐龍可以與草食及飛行恐龍放在同一區域。
   */
  checkDinoEnclosureCompatibility(
    this: ParkEngine,
    gx: number,
    gz: number,
    newDinoType: number
  ): { ok: boolean; reason?: string } {
    const newCfg = DINO_SPECIES[newDinoType];
    if (!newCfg) return { ok: false, reason: '未知恐龍品種' };
    if (newCfg.diet !== '肉食') {
      // 草食與飛行恐龍可與任何恐龍（包括肉食）共處
      return { ok: true };
    }

    const region = this.getRegionCells(gx, gz);
    for (const d of this.dinosaurs) {
      const key = `${d.gx},${d.gz}`;
      if (!region.has(key)) continue;
      if (d.config.diet === '肉食' && d.type !== newDinoType) {
        return {
          ok: false,
          reason: `區域規定衝突：${newCfg.name}不可與「${d.config.name}」放在同一區域！請用高壓柵欄隔開。`,
        };
      }
    }
    return { ok: true };
  },
  checkFenceDemolishSafety(this: ParkEngine, gx: number, gz: number): { ok: boolean; reason?: string } {
    const saved = this.grid[gx][gz];
    this.grid[gx][gz] = null;
    const mergedRegion = this.getRegionCells(gx, gz);
    this.grid[gx][gz] = saved;

    const carnivoreTypes = new Set<string>();
    for (const d of this.dinosaurs) {
      if (mergedRegion.has(`${d.gx},${d.gz}`) && d.config.diet === '肉食') {
        carnivoreTypes.add(d.config.name);
      }
    }
    if (carnivoreTypes.size > 1) {
      return {
        ok: false,
        reason: `無法拆除！移除此柵欄會使「${Array.from(carnivoreTypes).join(' 與 ')}」混入同一區域。`,
      };
    }
    return { ok: true };
  },
  findDinoAtCell(this: ParkEngine, gx: number, gz: number): DinoEntity | null {
    return (
      this.dinosaurs.find(
        (d) => (d.gx === gx && d.gz === gz) || (d.targetGx === gx && d.targetGz === gz)
      ) || null
    );
  },
  canBuildAtCell(this: ParkEngine, gx: number, gz: number): boolean {
    if (isEntranceCell(gx, gz)) return false;
    if (isStreetCell(gx, gz)) return false;
    if (!this.isCellOwned(gx, gz)) return false;
    if (this.grid[gx][gz] !== null) return false;
    if (this.findDinoAtCell(gx, gz) !== null) return false;
    if (this.findAnimalAtCell(gx, gz) !== null) return false;
    if (this.findEggAtCell(gx, gz) !== null) return false;
    return true;
  },
  handleGridClick(this: ParkEngine, gx: number, gz: number): void {
    const tool = this.activeTool;

    if (tool === 'land') {
      this.tryBuyPlotAt(gx, gz);
      return;
    }

    if (tool === 'demolish') {
      const cellObj = this.grid[gx][gz];
      if (cellObj) {
        if (cellObj.type === 'fence') {
          const safety = this.checkFenceDemolishSafety(gx, gz);
          if (!safety.ok) {
            this.callbacks.onToast(safety.reason!, 'error');
            return;
          }
          this.scene.remove(cellObj.mesh);
          this.grid[gx][gz] = null;
          refreshFenceAndNeighbors(this.grid, gx, gz, this.fenceTier);
          this.refreshBiomeDecor(gx, gz);
          this.refreshAnimalHabitats();
          const refund = Math.floor(FENCE_COST * 0.5);
          this.money += refund;
          this.callbacks.onToast(`已拆除高壓柵欄，退還 $${refund}`, 'info');
        } else if (cellObj.type === 'facility' && cellObj.facilityKey) {
          const fCfg = FACILITY_CONFIGS[cellObj.facilityKey];
          this.scene.remove(cellObj.mesh);
          if (cellObj.facilityKey === 'waveexhibit') {
            this.wavePools = this.wavePools.filter((p) => p !== cellObj.mesh);
          }
          this.grid[gx][gz] = null;
          this.refreshBiomeDecor(gx, gz);
          this.refreshAnimalHabitats();
          const refund = Math.floor(fCfg.cost * 0.5);
          this.money += refund;
          this.callbacks.onToast(`已拆除 ${fCfg.name}，退還 $${refund}`, 'info');
        }
        this.recalcMetrics();
        this.emitSnapshot();
        return;
      }

      const dino = this.findDinoAtCell(gx, gz);
      if (dino) {
        this.disposeDinoMixer(dino);
        this.scene.remove(dino.mesh);
        this.dinosaurs = this.dinosaurs.filter((d) => d.id !== dino.id);
        const refund = Math.floor(dino.config.cost * 0.5);
        this.money += refund;
        this.callbacks.onToast(`已回收 ${dino.config.name}，退還 $${refund}`, 'info');
        this.recalcMetrics();
        this.emitSnapshot();
        return;
      }

      const animal = this.findAnimalAtCell(gx, gz);
      if (animal) {
        this.sellAnimal(animal.id);
        return;
      }

      const egg = this.findEggAtCell(gx, gz);
      if (egg) {
        this.removeEgg(egg, true);
        return;
      }

      this.callbacks.onToast('此格沒有可拆除的設施、恐龍或動物', 'warn');
      return;
    }

    if (isEntranceCell(gx, gz)) {
      this.callbacks.onToast('大門迎賓通道不可建造！', 'warn');
      return;
    }

    if (isStreetCell(gx, gz)) {
      this.callbacks.onToast('主街是遊客走的路，不能蓋東西', 'warn');
      return;
    }

    if (!this.isCellOwned(gx, gz)) {
      this.callbacks.onToast('這塊地還沒買，請先用「購買土地」買下來', 'warn');
      return;
    }

    if (tool === 'biome') {
      this.paintBiomeAt(gx, gz);
      return;
    }

    if (tool === 'animal') {
      this.placeAnimalAt(gx, gz);
      return;
    }

    if ((tool === 'dino' || tool === 'egg') && zoneOf(gx) !== 'dino') {
      this.callbacks.onToast('恐龍只能放在右邊的恐龍區', 'warn');
      return;
    }

    if (!this.canBuildAtCell(gx, gz)) {
      this.callbacks.onToast('此格已有柵欄、設施或動物，請選擇其他空地！', 'warn');
      return;
    }

    if (tool === 'fence') {
      if (this.money < FENCE_COST) {
        this.callbacks.onToast(`資金不足！建造高壓柵欄需要 $${FENCE_COST}`, 'error');
        return;
      }
      this.money -= FENCE_COST;
      const mesh = createFenceMesh(this.fenceTier);
      mesh.position.copy(gridToWorld(gx, gz));
      mesh.userData.gx = gx;
      mesh.userData.gz = gz;
      mesh.traverse((child) => {
        child.userData.cellCoords = { gx, gz };
      });
      this.scene.add(mesh);
      this.grid[gx][gz] = { type: 'fence', mesh, gx, gz };
      refreshFenceAndNeighbors(this.grid, gx, gz, this.fenceTier);
      this.refreshBiomeDecor(gx, gz);
      this.refreshAnimalHabitats();
      this.recalcMetrics();
      this.emitSnapshot();
      return;
    }

    if (tool === 'facility') {
      const fCfg = FACILITY_CONFIGS[this.selectedFacilityKey];
      if (!fCfg) return;
      if (this.money < fCfg.cost) {
        this.callbacks.onToast(`資金不足！建造 ${fCfg.name} 需要 $${fCfg.cost}`, 'error');
        return;
      }
      this.money -= fCfg.cost;
      const mesh = this.createFacilityMesh(fCfg.key, gx, gz);
      this.scene.add(mesh);
      this.grid[gx][gz] = { type: 'facility', facilityKey: fCfg.key, mesh, gx, gz };
      this.refreshBiomeDecor(gx, gz);
      this.refreshAnimalHabitats();
      if (fCfg.key === 'waveexhibit') {
        this.wavePools.push(mesh);
      }
      this.callbacks.onToast(
        fCfg.key === 'arena'
          ? '已建造「恐龍競技場」！在觀察模式下點擊競技場即可舉辦 3D 對決。'
          : `已建造「${fCfg.name}」！`,
        'success'
      );
      this.recalcMetrics();
      this.emitSnapshot();
      return;
    }

    if (tool === 'egg') {
      this.buyEggAt(gx, gz);
      return;
    }

    if (tool === 'dino') {
      if (!this.unlockedSpeciesIds.has(this.selectedDinoType)) {
        const lockedCfg = DINO_SPECIES[this.selectedDinoType];
        this.callbacks.onToast(
          `「${lockedCfg?.name || '此物種'}」尚未解密！請先至研究實驗室解鎖基因。`,
          'warn'
        );
        return;
      }

      const compat = this.checkDinoEnclosureCompatibility(gx, gz, this.selectedDinoType);
      if (!compat.ok) {
        this.callbacks.onToast(compat.reason!, 'error');
        return;
      }

      const cfg = DINO_SPECIES[this.selectedDinoType];
      if (!cfg) return;
      if (this.money < cfg.cost) {
        this.callbacks.onToast(`資金不足！培育 ${cfg.name} 需要 $${cfg.cost}`, 'error');
        return;
      }

      this.money -= cfg.cost;
      const entity = this.createDinoEntity(cfg, gx, gz, 80);
      const pos = entity.mesh.position;
      this.soundEffects.playDinoCall(cfg.id, 'spawn', pos, entity.mesh, {
        distanceToCamera: this.camera.position.distanceTo(pos),
        moveSpeed: 0,
        maxSpeed: entity.speed,
      });

      this.addDiary('arrive', `🦖 ${cfg.name}搬進恐龍區`, gx, gz);
      this.callbacks.onToast(`成功安置 ${cfg.name}！點擊可開啟 3D 展示台`, 'success');
      this.recalcMetrics();
      this.emitSnapshot();
    }
  },
  /** 建立一隻恐龍（培育、孵蛋都用這個） */
  createDinoEntity(this: ParkEngine, cfg: DinoSpeciesConfig, gx: number, gz: number, growth: number): DinoEntity {
    const { rootGroup: dinoMesh, bodyRig, animParts } = createDinosaurShell(cfg.id);
    const pos = gridToWorld(gx, gz);
    dinoMesh.position.copy(pos);
    dinoMesh.rotation.y = (Math.random() - 0.5) * Math.PI * 2;
    this.scene.add(dinoMesh);

      const entity: DinoEntity = {
        id: this.nextId++,
        type: cfg.id,
        config: cfg,
        mesh: dinoMesh,
        gx,
        gz,
        targetGx: gx,
        targetGz: gz,
        targetWorld: pos.clone(),
        isMoving: false,
        idleTimer: 0.6 + Math.random() * 1.6,
        animState: 'idle',
        eatingTimer: 0,
        grazeCooldown: 5 + Math.random() * 8,
        animPhase: Math.random() * Math.PI * 2,
        speed:
          cfg.id === 6 || cfg.id === 5
            ? 2.6
            : cfg.id === 12
              ? 2.35
              : cfg.id === 2
                ? 1.15
                : 1.7,
        satiety: 90,
        popularity: cfg.basePopularity,
        performanceScore: 92,
        performanceStatus: '活力十足·精彩展示',
        totalViews: 0,
        totalRevenue: 0,
        growth,
        arenaWins: 0,
        activeAction: null,
        stepPhase: 0,
        vocalCooldown: 2.5 + Math.random() * 5,
      };
    this.applyDinoGrowthScale(entity);
    this.updateDinoPerformance(entity);
    this.dinosaurs.push(entity);
    this.loadDinosaurModel(entity, bodyRig, animParts);
    return entity;
  },
};

export type GridInputMethods = typeof gridInputMethods;
