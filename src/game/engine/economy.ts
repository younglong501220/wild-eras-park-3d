import * as THREE from 'three';
import { ANIMAL_ORDER } from '../animals/animalSpecies';

import { DINO_SPECIES, FACILITY_CONFIGS, GRID_SIZE, STAFF_CONFIGS } from '../config';
import { FacilityKey, GameSnapshot, StaffRole } from '../types';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B, emptyFinance } from './shared';

export const economyMethods = {
  getShopCount(this: ParkEngine): number {
    let count = 0;
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const c = this.grid[x][z];
        if (c && c.type === 'facility' && c.facilityKey && FACILITY_CONFIGS[c.facilityKey].category === 'shop') {
          count++;
        }
      }
    }
    return count;
  },
  getFairTicketPrice(this: ParkEngine): number {
    const uniqueSpecies =
      new Set(this.dinosaurs.map((d) => d.type)).size + new Set(this.animals.map((a) => a.kind)).size;
    const shopCount = this.getShopCount();
    return Math.round(
      40 + uniqueSpecies * 10 + this.dinosaurs.length * 4 + this.animals.length * 3 + shopCount * 3
    );
  },
  getTicketFeedback(this: ParkEngine, fairPrice: number): 'cheap' | 'fair' | 'expensive' {
    if (this.ticketPrice <= fairPrice * 0.85) return 'cheap';
    if (this.ticketPrice <= fairPrice * 1.15) return 'fair';
    return 'expensive';
  },
  getTicketSatisfactionDelta(this: ParkEngine): number {
    const fairPrice = this.getFairTicketPrice();
    const feedback = this.getTicketFeedback(fairPrice);
    if (feedback === 'cheap') return 6;
    if (feedback === 'fair') return 0;
    const ratio = this.ticketPrice / Math.max(1, fairPrice);
    return -Math.min(28, Math.round((ratio - 1.15) * 28));
  },
  /** 摩天輪、噴泉和表演員給的滿意度 */
  getAttractionSatBonus(this: ParkEngine, counts: Record<FacilityKey, number>): number {
    const performers = this.staff.filter((s) => s.role === 'performer').length;
    return (
      (counts.ferriswheel > 0 ? 5 : 0) +
      Math.min(8, counts.fountain * 4) +
      Math.min(9, performers * 3)
    );
  },
  recalcMetrics(this: ParkEngine): void {
    const counts: Record<FacilityKey, number> = {
      drink: 0,
      icecream: 0,
      hotdog: 0,
      gift: 0,
      restroom: 0,
      water: 0,
      trashbin: 0,
      nursing: 0,
      service: 0,
      waveexhibit: 0,
      arena: 0,
      ferriswheel: 0,
      fountain: 0,
    };
    let fenceCount = 0;
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const c = this.grid[x][z];
        if (!c) continue;
        if (c.type === 'fence') fenceCount++;
        if (c.type === 'facility' && c.facilityKey) counts[c.facilityKey]++;
      }
    }

    // 整潔度
    this.cleanlinessRating = Math.max(20, Math.min(100, 100 - this.litter.length * 7 + counts.trashbin * 4));

    // 安全度 (柵欄等級 + 保全人員 + 護理站急救保障)
    const carnivoreCount = this.dinosaurs.filter((d) => d.config.diet === '肉食').length;
    const securityCount = this.staff.filter((s) => s.role === 'security').length;
    const secPower = this.unlockedTechs.has('staff_security_boost') ? 22 : 12;
    const fenceCap = this.fenceTier === 3 ? 36 : this.fenceTier === 2 ? 28 : 20;
    const fencePerUnit = this.fenceTier === 3 ? 2.4 : this.fenceTier === 2 ? 2.0 : 1.5;
    let safety =
      70 +
      Math.min(fenceCap, fenceCount * fencePerUnit) +
      securityCount * secPower +
      Math.min(16, counts.nursing * 8);
    if (carnivoreCount > 0 && fenceCount < 4) {
      if (this.fenceTier === 1) safety -= 28;
      else if (this.fenceTier === 2) safety -= 12;
    }
    this.safetyRating = Math.max(20, Math.min(100, Math.round(safety)));

    const ticketDelta = this.getTicketSatisfactionDelta();
    const fenceSatBonus = this.fenceTier === 3 ? 6 : this.fenceTier === 2 ? 2 : 0;

    // 遊客滿意度 = 恐龍多樣性與表現 + 商店與公共設施覆蓋（含護理站、服務站、水波展區、競技場）+ 安全與整潔 + 門票性價比
    if (this.dinosaurs.length === 0 && this.animals.length === 0) {
      this.satisfaction = Math.max(
        15,
        Math.min(
          100,
          Math.round(
            45 +
              this.cleanlinessRating * 0.15 +
              (counts.service > 0 ? 5 : 0) +
              (counts.nursing > 0 ? 4 : 0) +
              (counts.arena > 0 ? 4 : 0) +
              Math.min(8, counts.waveexhibit * 3) +
              this.getAttractionSatBonus(counts) +
              this.arenaPopularityBonus +
              fenceSatBonus +
              ticketDelta +
              this.getCelebrationSatBonus()
          )
        )
      );
      return;
    }

    // 恐龍和動物一起算：種類越多、表現（動物看快樂度）越好，遊客越滿意
    const uniqueSpecies =
      new Set(this.dinosaurs.map((d) => d.type)).size + new Set(this.animals.map((a) => a.kind)).size;
    const avgPerf =
      (this.dinosaurs.reduce((acc, d) => acc + d.performanceScore, 0) +
        this.animals.reduce((acc, a) => acc + a.happiness, 0)) /
      (this.dinosaurs.length + this.animals.length);

    const totalSpeciesCount = Object.keys(DINO_SPECIES).length + ANIMAL_ORDER.length;
    const speciesBonus = (uniqueSpecies / totalSpeciesCount) * 26;
    const perfBonus = (avgPerf / 100) * 18;
    const shopBonus = Math.min(12, (counts.drink + counts.icecream + counts.hotdog + counts.gift) * 3);
    const utilityBonus =
      (counts.restroom > 0 ? 6 : -6) +
      (counts.water > 0 ? 5 : -3) +
      (counts.trashbin > 0 ? 3 : 0) +
      (counts.nursing > 0 ? 6 : 0) +
      (counts.service > 0 ? 6 : 0) +
      (counts.arena > 0 ? 5 : 0) +
      Math.min(10, counts.waveexhibit * 4) +
      this.getAttractionSatBonus(counts);

    const weatherSatDelta =
      this.currentWeather === 'sunny' ? 2 : this.currentWeather === 'foggy' ? -2 : -8;

    const raw =
      26 +
      speciesBonus +
      perfBonus +
      shopBonus +
      utilityBonus +
      (this.safetyRating - 60) * 0.25 +
      (this.cleanlinessRating - 60) * 0.2 +
      this.arenaPopularityBonus +
      fenceSatBonus +
      ticketDelta +
      weatherSatDelta +
      this.getSeasonSatDelta() +
      this.getCelebrationSatBonus();

    this.satisfaction = Math.max(15, Math.min(100, Math.round(raw)));
  },
  recordRevenue(this: ParkEngine, amount: number): void {
    if (amount <= 0) return;
    this.cumulativeRevenue += amount;
    this.intervalRevenue += amount;
  },
  recordAnalyticsSample(this: ParkEngine): void {
    this.analyticsHistory.push({
      index: this.analyticsIndex++,
      timeLabel: this.formatClockLabel(this.dayProgress),
      visitorCount: this.getVisitorHeadcount(),
      totalRevenue: this.cumulativeRevenue,
      periodRevenue: this.intervalRevenue,
      satisfaction: this.satisfaction,
      weather: this.currentWeather,
    });
    this.intervalRevenue = 0;
    if (this.analyticsHistory.length > 60) {
      this.analyticsHistory.shift();
    }
  },
  settleFinancialCycle(this: ParkEngine): void {
    let staffWages = 0;
    for (const s of this.staff) staffWages += STAFF_CONFIGS[s.role].wagePerCycle;

    let facilityUpkeep = 0;
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const c = this.grid[x][z];
        if (c && c.type === 'facility' && c.facilityKey) {
          facilityUpkeep += FACILITY_CONFIGS[c.facilityKey].upkeep;
        }
      }
    }

    let dinoUpkeep = 0;
    for (const d of this.dinosaurs) dinoUpkeep += d.config.upkeep;
    for (const a of this.animals) dinoUpkeep += a.config.upkeep;

    const totalExpenses = staffWages + facilityUpkeep + dinoUpkeep;
    this.money -= totalExpenses;

    this.currentFinance.staffWages = staffWages;
    this.currentFinance.facilityUpkeep = facilityUpkeep;
    this.currentFinance.dinoUpkeep = dinoUpkeep;

    const totalRev =
      this.currentFinance.gateRevenue +
      this.currentFinance.ticketRevenue +
      this.currentFinance.shopRevenue;
    const net = totalRev - totalExpenses - this.currentFinance.feedCost - this.currentFinance.eventCost;

    this.lastFinance = { ...this.currentFinance };
    this.currentFinance = emptyFinance();

    const sign = net >= 0 ? '+' : '';
    this.callbacks.onToast(
      `週期結算：營收 $${totalRev}｜營運支出 $${totalExpenses}｜淨利 ${sign}$${net}`,
      net >= 0 ? 'success' : 'warn'
    );
  },
  // ===========================================================================
  // Floating 2D Popups Projection & Snapshot
  // ===========================================================================
  spawnPopup(this: ParkEngine, worldPos: THREE.Vector3, text: string, variant: 'ticket' | 'shop' | 'chat'): void {
    const pos = worldPos.clone();
    pos.y += variant === 'chat' ? 1.95 : 1.45;
    this.popups.push({
      id: this.nextId++,
      worldPos: pos,
      text,
      variant,
      age: 0,
      duration: variant === 'chat' ? 2.6 : 1.5,
    });
  },
  updatePopups(this: ParkEngine, dt: number): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += dt;
      if (p.age >= p.duration) {
        this.popups.splice(i, 1);
        continue;
      }
      if (p.age === dt || p.age === 0) {
        const proj = p.worldPos.clone().project(this.camera);
        if (proj.z <= 1) {
          const sx = (proj.x * 0.5 + 0.5) * w;
          const sy = (-proj.y * 0.5 + 0.5) * h;
          this.callbacks.onFloatingText(sx, sy, p.text, p.variant);
        }
      }
    }
  },
  emitSnapshot(this: ParkEngine): void {
    const facilityCounts: Record<FacilityKey, number> = {
      drink: 0,
      icecream: 0,
      hotdog: 0,
      gift: 0,
      restroom: 0,
      water: 0,
      trashbin: 0,
      nursing: 0,
      service: 0,
      waveexhibit: 0,
      arena: 0,
      ferriswheel: 0,
      fountain: 0,
    };
    let fenceCount = 0;
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const c = this.grid[x][z];
        if (!c) continue;
        if (c.type === 'fence') fenceCount++;
        if (c.type === 'facility' && c.facilityKey) facilityCounts[c.facilityKey]++;
      }
    }

    const staffCounts: Record<StaffRole, number> = {
      cleaner: this.staff.filter((s) => s.role === 'cleaner').length,
      keeper: this.staff.filter((s) => s.role === 'keeper').length,
      security: this.staff.filter((s) => s.role === 'security').length,
      performer: this.staff.filter((s) => s.role === 'performer').length,
    };

    const snap: GameSnapshot = {
      money: this.money,
      dinoCount: this.dinosaurs.length,
      uniqueSpeciesCount: new Set(this.dinosaurs.map((d) => d.type)).size,
      visitorCount: this.getVisitorHeadcount(),
      satisfaction: this.satisfaction,
      safetyRating: this.safetyRating,
      cleanlinessRating: this.cleanlinessRating,
      feedStock: this.feedStock,
      autoBuyFeed: this.autoBuyFeed,
      clownAct: this.clownAct,
      litterCount: this.litter.length,
      fenceCount,
      facilityCounts,
      staffCounts,
      cycleTimeLeft: Math.ceil(this.cycleTimer),
      currentCycleFinance: { ...this.currentFinance },
      lastCycleFinance: { ...this.lastFinance },
      dinosaurs: this.dinosaurs.map((d) => ({
        id: d.id,
        type: d.type,
        name: d.config.name,
        en: d.config.en,
        diet: d.config.diet,
        hex: d.config.hex,
        satiety: Math.round(d.satiety),
        popularity: d.popularity,
        performanceScore: d.performanceScore,
        performanceStatus: d.performanceStatus,
        totalViews: d.totalViews,
        totalRevenue: d.totalRevenue,
        growth: Math.round(d.growth),
        arenaWins: d.arenaWins,
        gx: d.gx,
        gz: d.gz,
        bornDay: d.bornDay,
      })),
      activeTool: this.activeTool,
      selectedDinoType: this.selectedDinoType,
      selectedFacilityKey: this.selectedFacilityKey,
      timeMode: this.timeMode,
      dayCycleDuration: this.dayCycleDuration,
      dayProgress: this.dayProgress,
      dayPhase: this.getDayPhase(this.dayProgress),
      clockLabel: this.formatClockLabel(this.dayProgress),
      parkName: this.parkName,
      ticketPrice: this.ticketPrice,
      fairTicketPrice: this.getFairTicketPrice(),
      ticketFeedback: this.getTicketFeedback(this.getFairTicketPrice()),
      soundMuted: this.soundEffects.isMuted(),
      soundVolume: Math.round(this.soundEffects.getVolume() * 100),
      quality: { mode: this.quality.mode, level: this.quality.level },
      weatherMode: this.weatherMode,
      currentWeather: this.currentWeather,
      weatherTimeLeft: Math.max(0, Math.ceil(this.weatherTimer)),
      cumulativeRevenue: this.cumulativeRevenue,
      analyticsHistory: this.analyticsHistory.slice(),
      unlockedTechs: Array.from(this.unlockedTechs),
      unlockedSpeciesIds: Array.from(this.unlockedSpeciesIds),
      fenceTier: this.fenceTier,
      cameraMode: this.cameraMode,
      arenaPopularityBonus: this.arenaPopularityBonus,
      ownedPlots: Array.from(this.ownedPlots),
      nextLandPrice: this.getNextLandPrice(),
      animals: this.getAnimalSnapshots(),
      selectedAnimalKind: this.selectedAnimalKind,
      selectedBiome: this.selectedBiome,
      biomes: this.getBiomeRecord(),
      progress: this.getProgressSnapshot(),
      celebration: this.getCelebrationSnapshot(),
      visitorMood: this.getVisitorMoodSnapshot(),
      playerVisit: this.getPlayerVisitSnapshot(),
    };

    this.callbacks.onSnapshot(snap);
  },
};

export type EconomyMethods = typeof economyMethods;
