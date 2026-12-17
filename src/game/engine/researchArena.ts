

import { GRID_SIZE, TECH_TREE } from '../config';
import { createFenceMesh, refreshFenceAndNeighbors } from '../propFactory';
import { TechId } from '../types';
import { gridToWorld } from '../worldBuilder';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B } from './shared';

export const researchArenaMethods = {
  unlockTech(this: ParkEngine, techId: TechId): void {
    const node = TECH_TREE.find((t) => t.id === techId);
    if (!node) return;
    if (this.unlockedTechs.has(techId)) {
      this.callbacks.onToast(`「${node.name}」已經完成研究了`, 'info');
      return;
    }
    if (node.prerequisite && !this.unlockedTechs.has(node.prerequisite)) {
      const pre = TECH_TREE.find((t) => t.id === node.prerequisite);
      this.callbacks.onToast(`請先完成前置研究「${pre?.name || node.prerequisite}」`, 'warn');
      return;
    }
    if (this.money < node.cost) {
      this.callbacks.onToast(`研究資金不足！「${node.name}」需要 $${node.cost}`, 'error');
      return;
    }

    this.money -= node.cost;
    this.unlockedTechs.add(techId);
    this.soundEffects.playTechUnlock();

    if (node.unlockSpeciesId) {
      this.unlockedSpeciesIds.add(node.unlockSpeciesId);
    }

    if (techId === 'fence_titanium' || techId === 'fence_plasma') {
      this.fenceTier = techId === 'fence_plasma' ? 3 : 2;
      this.upgradeAllFencesOnGrid();
    }

    if (techId === 'staff_cleaner_boost') {
      for (const s of this.staff) {
        if (s.role === 'cleaner') s.speed = 4.3;
      }
    } else if (techId === 'staff_keeper_boost') {
      for (const s of this.staff) {
        if (s.role === 'keeper') s.speed = 4.0;
      }
    } else if (techId === 'staff_security_boost') {
      for (const s of this.staff) {
        if (s.role === 'security') s.speed = 3.5;
      }
    }

    for (const d of this.dinosaurs) {
      this.updateDinoPerformance(d);
    }

    this.callbacks.onToast(`研究完成！已解鎖「${node.name}」`, 'success');
    this.recalcMetrics();
    this.emitSnapshot();
  },
  upgradeAllFencesOnGrid(this: ParkEngine): void {
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const cell = this.grid[x][z];
        if (!cell || cell.type !== 'fence') continue;
        this.scene.remove(cell.mesh);
        const nextMesh = createFenceMesh(this.fenceTier);
        nextMesh.position.copy(gridToWorld(x, z));
        nextMesh.userData.gx = x;
        nextMesh.userData.gz = z;
        nextMesh.traverse((child) => {
          child.userData.cellCoords = { gx: x, gz: z };
        });
        this.scene.add(nextMesh);
        cell.mesh = nextMesh;
      }
    }
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        if (this.grid[x][z]?.type === 'fence') {
          refreshFenceAndNeighbors(this.grid, x, z, this.fenceTier);
        }
      }
    }
  },
  resolveArenaBattle(
    this: ParkEngine,
    dinoAId: number,
    dinoBId: number,
    winnerId: number
  ): { prize: number; popularityGain: number; winnerName: string } | null {
    const dinoA = this.dinosaurs.find((d) => d.id === dinoAId);
    const dinoB = this.dinosaurs.find((d) => d.id === dinoBId);
    const winner = this.dinosaurs.find((d) => d.id === winnerId);
    if (!dinoA || !dinoB || !winner || dinoAId === dinoBId) return null;

    const basePrize = 450 + Math.round((dinoA.config.cost + dinoB.config.cost) * 0.22);
    const secMultiplier = this.unlockedTechs.has('staff_security_boost') ? 1.25 : 1.0;
    const prize = Math.round(basePrize * secMultiplier);

    this.money += prize;
    this.currentFinance.shopRevenue += prize;
    this.recordRevenue(prize);

    const prevBonus = this.arenaPopularityBonus;
    this.arenaPopularityBonus = Math.min(12, this.arenaPopularityBonus + 3);
    const popularityGain = this.arenaPopularityBonus - prevBonus;

    winner.arenaWins += 1;
    winner.totalViews += 5;
    winner.totalRevenue += prize;
    this.updateDinoPerformance(winner);

    this.soundEffects.playArenaVictory();
    this.callbacks.onToast(
      `🏆 競技場對決結束！「${winner.config.name}」奪冠，獲得獎金 +$${prize} 與園區人氣加成！`,
      'success'
    );
    this.recalcMetrics();
    this.emitSnapshot();
    return { prize, popularityGain, winnerName: winner.config.name };
  },
  playArenaImpact(this: ParkEngine, heavy = false): void {
    this.soundEffects.playArenaImpact(heavy);
  },
  playDinoRoar(this: ParkEngine, speciesType: number): void {
    this.soundEffects.playDinoCall(speciesType, 'spawn');
  },
};

export type ResearchArenaMethods = typeof researchArenaMethods;
