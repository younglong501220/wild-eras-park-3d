

import { BASE_UNLOCKED_SPECIES_IDS, CYCLE_DURATION, DEFAULT_DAY_CYCLE_SECONDS, DEFAULT_PARK_NAME, DEFAULT_TICKET_PRICE, DEFAULT_WEATHER_STAGE_SECONDS, DINO_SPECIES, ENTRANCE_CELLS, FACILITY_CONFIGS, GRID_SIZE, MAX_DAY_CYCLE_SECONDS, MAX_PARK_NAME_LENGTH, MAX_TICKET_PRICE, MIN_DAY_CYCLE_SECONDS, MIN_TICKET_PRICE, START_FEED, START_MONEY, WEATHER_CYCLE_ORDER } from '../config';
import { createDinosaurShell } from '../dinosaurFactory';
import { createFenceMesh, createStaffMesh, refreshFenceAndNeighbors } from '../propFactory';
import { DinoEntity, GameSnapshot, GridCellSave, StaffRole, TechId } from '../types';
import { gridToWorld, isEntranceCell } from '../worldBuilder';
import { STARTING_PLOTS } from '../land';
import { isAnimalKind, isBiomeKey } from '../animals/animalSpecies';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B, emptyFinance } from './shared';

export const persistenceMethods = {
  exportGridLayout(this: ParkEngine): GridCellSave[] {
    const items: GridCellSave[] = [];
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const cell = this.grid[gx][gz];
        if (!cell) continue;
        items.push({
          type: cell.type,
          facilityKey: cell.facilityKey,
          gx,
          gz,
        });
      }
    }
    return items;
  },
  resetParkProgress(this: ParkEngine): void {
    if (this.cameraMode === 'first_person') {
      this.setCameraMode('overview');
    }

    // Clear grid meshes
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const cell = this.grid[gx][gz];
        if (cell) {
          this.scene.remove(cell.mesh);
          this.grid[gx][gz] = null;
        }
      }
    }
    this.wavePools = [];

    // Clear dinosaurs
    for (const d of this.dinosaurs) {
      this.disposeDinoMixer(d);
      this.scene.remove(d.mesh);
    }
    this.dinosaurs = [];
    this.clearAnimals();
    this.resetProgress();

    // Clear visitors, staff, litter
    for (const v of this.visitors) this.scene.remove(v.mesh);
    this.visitors = [];
    for (const s of this.staff) this.scene.remove(s.mesh);
    this.staff = [];
    for (const l of this.litter) this.scene.remove(l.mesh);
    this.litter = [];
    this.popups = [];

    // Reset state
    this.parkName = DEFAULT_PARK_NAME;
    this.ticketPrice = DEFAULT_TICKET_PRICE;
    this.gateSignage?.updateSignage(this.parkName, this.ticketPrice);
    this.money = START_MONEY;
    this.feedStock = START_FEED;
    this.autoBuyFeed = true;
    this.activeTool = 'inspect';
    this.selectedDinoType = 1;
    this.selectedFacilityKey = 'drink';
    this.selectedAnimalKind = 'penguin';
    this.selectedBiome = 'savanna';
    this.timeMode = 'auto';
    this.dayCycleDuration = DEFAULT_DAY_CYCLE_SECONDS;
    this.dayProgress = 0.34;
    this.weatherMode = 'auto';
    this.currentWeather = 'sunny';
    this.weatherCycleIndex = 0;
    this.weatherTimer = DEFAULT_WEATHER_STAGE_SECONDS;
    this.cycleTimer = CYCLE_DURATION;
    this.unlockedTechs = new Set<TechId>();
    this.unlockedSpeciesIds = new Set<number>(BASE_UNLOCKED_SPECIES_IDS);
    this.fenceTier = 1;
    this.arenaPopularityBonus = 0;
    this.cumulativeRevenue = 0;
    this.intervalRevenue = 0;
    this.analyticsIndex = 0;
    this.analyticsHistory = [];
    this.currentFinance = emptyFinance();
    this.lastFinance = emptyFinance();
    this.nextId = 1;
    this.ownedPlots = new Set<string>(STARTING_PLOTS);
    this.refreshLandVisuals();
    this.refreshAllBiomeDecor();

    this.seedStarterWaveExhibit();
    this.updateDayNight(0);
    this.updateWeather(0);
    this.recalcMetrics();
    this.recordAnalyticsSample();
    this.emitSnapshot();
    this.callbacks.onToast('已重置公園經營存檔，開啟全新園區！', 'info');
  },
  applySavedState(
    this: ParkEngine,
    saved?: Partial<GameSnapshot>,
    gridLayout?: GridCellSave[]
  ): void {
    if (saved) {
      if (typeof saved.parkName === 'string' && saved.parkName.trim()) {
        this.parkName = saved.parkName.trim().slice(0, MAX_PARK_NAME_LENGTH);
      }
      if (typeof saved.ticketPrice === 'number' && Number.isFinite(saved.ticketPrice)) {
        this.ticketPrice = Math.max(
          MIN_TICKET_PRICE,
          Math.min(MAX_TICKET_PRICE, Math.round(saved.ticketPrice))
        );
      }
      this.gateSignage?.updateSignage(this.parkName, this.ticketPrice);

      if (typeof saved.money === 'number' && Number.isFinite(saved.money)) {
        this.money = Math.round(saved.money);
      }
      if (typeof saved.feedStock === 'number' && Number.isFinite(saved.feedStock)) {
        this.feedStock = Math.max(0, Math.round(saved.feedStock));
      }
      if (typeof saved.autoBuyFeed === 'boolean') {
        this.autoBuyFeed = saved.autoBuyFeed;
      }
      if (saved.activeTool) this.activeTool = saved.activeTool;
      if (typeof saved.selectedDinoType === 'number' && DINO_SPECIES[saved.selectedDinoType]) {
        this.selectedDinoType = saved.selectedDinoType;
      }
      if (saved.selectedFacilityKey && FACILITY_CONFIGS[saved.selectedFacilityKey]) {
        this.selectedFacilityKey = saved.selectedFacilityKey;
      }
      if (isAnimalKind(saved.selectedAnimalKind)) this.selectedAnimalKind = saved.selectedAnimalKind;
      if (isBiomeKey(saved.selectedBiome)) this.selectedBiome = saved.selectedBiome;
      if (saved.timeMode) this.timeMode = saved.timeMode;
      if (typeof saved.dayCycleDuration === 'number' && Number.isFinite(saved.dayCycleDuration)) {
        this.dayCycleDuration = Math.max(
          MIN_DAY_CYCLE_SECONDS,
          Math.min(MAX_DAY_CYCLE_SECONDS, Math.round(saved.dayCycleDuration))
        );
      }
      if (typeof saved.dayProgress === 'number' && Number.isFinite(saved.dayProgress)) {
        this.dayProgress = ((saved.dayProgress % 1) + 1) % 1;
      }
      if (saved.weatherMode) this.weatherMode = saved.weatherMode;
      if (saved.currentWeather) {
        this.currentWeather = saved.currentWeather;
        const wIdx = WEATHER_CYCLE_ORDER.indexOf(saved.currentWeather);
        if (wIdx !== -1) this.weatherCycleIndex = wIdx;
      }
      if (typeof saved.weatherTimeLeft === 'number' && saved.weatherTimeLeft > 0) {
        this.weatherTimer = saved.weatherTimeLeft;
      }
      if (typeof saved.cycleTimeLeft === 'number' && saved.cycleTimeLeft > 0) {
        this.cycleTimer = Math.min(CYCLE_DURATION, saved.cycleTimeLeft);
      }
      if (typeof saved.soundVolume === 'number' && Number.isFinite(saved.soundVolume)) {
        this.soundEffects.setVolume(Math.max(0, Math.min(100, saved.soundVolume)) / 100);
      }
      if (typeof saved.soundMuted === 'boolean') {
        this.soundEffects.setMuted(saved.soundMuted);
      }
      if (saved.currentCycleFinance) {
        this.currentFinance = { ...emptyFinance(), ...saved.currentCycleFinance };
      }
      if (saved.lastCycleFinance) {
        this.lastFinance = { ...emptyFinance(), ...saved.lastCycleFinance };
      }
      if (typeof saved.cumulativeRevenue === 'number' && Number.isFinite(saved.cumulativeRevenue)) {
        this.cumulativeRevenue = Math.max(0, Math.round(saved.cumulativeRevenue));
      }
      if (Array.isArray(saved.analyticsHistory) && saved.analyticsHistory.length > 0) {
        this.analyticsHistory = saved.analyticsHistory.slice(-60);
        const maxIdx = this.analyticsHistory.reduce((m, p) => Math.max(m, p.index), 0);
        this.analyticsIndex = maxIdx + 1;
      }
      if (Array.isArray(saved.unlockedTechs)) {
        this.unlockedTechs = new Set<TechId>(saved.unlockedTechs);
      }
      if (Array.isArray(saved.unlockedSpeciesIds) && saved.unlockedSpeciesIds.length > 0) {
        this.unlockedSpeciesIds = new Set<number>(saved.unlockedSpeciesIds);
      }
      if (saved.fenceTier === 1 || saved.fenceTier === 2 || saved.fenceTier === 3) {
        this.fenceTier = saved.fenceTier;
      }
      if (typeof saved.arenaPopularityBonus === 'number' && Number.isFinite(saved.arenaPopularityBonus)) {
        this.arenaPopularityBonus = Math.max(0, Math.min(12, saved.arenaPopularityBonus));
      }
      // 先還原土地，後面的柵欄、設施和恐龍才放得回去
      this.applyOwnedPlots(saved.ownedPlots);
    }

    // Restore saved grid cells (fences & facilities)
    if (Array.isArray(gridLayout)) {
      // Remove starter cells first so restored grid matches exact saved state
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        for (let gz = 0; gz < GRID_SIZE; gz++) {
          const existing = this.grid[gx][gz];
          if (existing) {
            this.scene.remove(existing.mesh);
            this.grid[gx][gz] = null;
          }
        }
      }
      this.wavePools = [];

      for (const item of gridLayout) {
        if (
          item.gx < 0 ||
          item.gx >= GRID_SIZE ||
          item.gz < 0 ||
          item.gz >= GRID_SIZE ||
          isEntranceCell(item.gx, item.gz) ||
          !this.isCellOwned(item.gx, item.gz)
        ) {
          continue;
        }
        if (item.type === 'fence') {
          const mesh = createFenceMesh(this.fenceTier);
          mesh.position.copy(gridToWorld(item.gx, item.gz));
          mesh.userData.gx = item.gx;
          mesh.userData.gz = item.gz;
          mesh.traverse((child) => {
            child.userData.cellCoords = { gx: item.gx, gz: item.gz };
          });
          this.scene.add(mesh);
          this.grid[item.gx][item.gz] = { type: 'fence', mesh, gx: item.gx, gz: item.gz };
        } else if (item.type === 'facility' && item.facilityKey && FACILITY_CONFIGS[item.facilityKey]) {
          const mesh = this.createFacilityMesh(item.facilityKey, item.gx, item.gz);
          this.scene.add(mesh);
          this.grid[item.gx][item.gz] = {
            type: 'facility',
            facilityKey: item.facilityKey,
            mesh,
            gx: item.gx,
            gz: item.gz,
          };
          if (item.facilityKey === 'waveexhibit') {
            this.wavePools.push(mesh);
          }
        }
      }

      for (let gx = 0; gx < GRID_SIZE; gx++) {
        for (let gz = 0; gz < GRID_SIZE; gz++) {
          if (this.grid[gx][gz]?.type === 'fence') {
            refreshFenceAndNeighbors(this.grid, gx, gz, this.fenceTier);
          }
        }
      }
    }

    // Restore placed dinosaurs from snapshot
    if (saved && Array.isArray(saved.dinosaurs)) {
      for (const dSnap of saved.dinosaurs) {
        const cfg = DINO_SPECIES[dSnap.type];
        if (!cfg) continue;
        const gx = Math.max(0, Math.min(GRID_SIZE - 1, dSnap.gx ?? 6));
        const gz = Math.max(0, Math.min(GRID_SIZE - 1, dSnap.gz ?? 6));
        const { rootGroup: dinoMesh, bodyRig, animParts } = createDinosaurShell(cfg.id);
        const pos = gridToWorld(gx, gz);
        dinoMesh.position.copy(pos);
        dinoMesh.rotation.y = (Math.random() - 0.5) * Math.PI * 2;
        this.scene.add(dinoMesh);

        const entityId = typeof dSnap.id === 'number' ? dSnap.id : this.nextId++;
        if (entityId >= this.nextId) {
          this.nextId = entityId + 1;
        }

        const entity: DinoEntity = {
          id: entityId,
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
          satiety: typeof dSnap.satiety === 'number' ? Math.max(5, Math.min(100, dSnap.satiety)) : 90,
          popularity: typeof dSnap.popularity === 'number' ? dSnap.popularity : cfg.basePopularity,
          performanceScore: typeof dSnap.performanceScore === 'number' ? dSnap.performanceScore : 90,
          performanceStatus: dSnap.performanceStatus || '活力十足·精彩展示',
          totalViews: typeof dSnap.totalViews === 'number' ? dSnap.totalViews : 0,
          totalRevenue: typeof dSnap.totalRevenue === 'number' ? dSnap.totalRevenue : 0,
          growth: typeof dSnap.growth === 'number' ? Math.max(0, Math.min(100, dSnap.growth)) : 100,
          arenaWins: typeof dSnap.arenaWins === 'number' ? dSnap.arenaWins : 0,
          activeAction: null,
          stepPhase: 0,
          vocalCooldown: 2.5 + Math.random() * 5,
        };
        this.applyDinoGrowthScale(entity);
        this.updateDinoPerformance(entity);
        this.dinosaurs.push(entity);
        this.loadDinosaurModel(entity, bodyRig, animParts);
      }
    }

    // 還原動物區的地形和動物（要在柵欄、設施放回去之後）
    if (saved) {
      this.restoreAnimals(saved.animals, saved.biomes);
      // 第三階段：等級、成就、季節、日記、恐龍蛋（要在柵欄和恐龍放回去之後）
      if (saved.progress) this.restoreProgress(saved.progress);
    }

    // Restore hired staff counts
    if (saved?.staffCounts) {
      const roles: StaffRole[] = ['cleaner', 'keeper', 'security'];
      for (const role of roles) {
        const count = Math.max(0, Math.min(20, Math.round(saved.staffCounts[role] || 0)));
        const staffSpeed =
          role === 'cleaner'
            ? this.unlockedTechs.has('staff_cleaner_boost')
              ? 4.3
              : 2.8
            : role === 'keeper'
              ? this.unlockedTechs.has('staff_keeper_boost')
                ? 4.0
                : 2.6
              : this.unlockedTechs.has('staff_security_boost')
                ? 3.5
                : 2.5;
        for (let i = 0; i < count; i++) {
          const mesh = createStaffMesh(role);
          const entry = ENTRANCE_CELLS[0];
          const startPos = gridToWorld(entry.gx, entry.gz);
          mesh.position.set(startPos.x + (Math.random() - 0.5) * 0.6, 0, startPos.z);
          this.scene.add(mesh);
          this.staff.push({
            id: this.nextId++,
            role,
            mesh,
            gx: entry.gx,
            gz: entry.gz,
            path: [],
            workTimer: 0.4 + Math.random() * 0.6,
            targetLitterId: null,
            targetDinoId: null,
            speed: staffSpeed,
            animPhase: Math.random() * Math.PI * 2,
          });
        }
      }
    }
  },
};

export type PersistenceMethods = typeof persistenceMethods;
