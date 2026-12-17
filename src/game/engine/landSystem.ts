import * as THREE from 'three';

import { CELL_SIZE, HALF_WORLD } from '../config';
import {
  ANIMAL_ZONE_OPEN,
  LAND_PLOTS,
  LandPlot,
  getPlot,
  isPlotAdjacentToOwned,
  isStreetCell,
  nextPlotPrice,
  plotAt,
  zoneOf,
} from '../land';
import { gridToWorld } from '../worldBuilder';

import type { ParkEngine } from '../ParkEngine';

function makeLabelSprite(lines: string[], bg: string, fg: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128 + (lines.length - 1) * 72;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  const r = 36;
  const w = canvas.width;
  const h = canvas.height;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(w, 0, w, h, r);
  ctx.arcTo(w, h, 0, h, r);
  ctx.arcTo(0, h, 0, 0, r);
  ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.font = i === 0 ? 'bold 60px sans-serif' : 'bold 48px sans-serif';
    ctx.fillText(line, w / 2, 64 + i * 72);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  const scale = 7;
  sprite.scale.set(scale, (scale * h) / w, 1);
  return sprite;
}

function releaseSprite(obj: THREE.Object3D): void {
  if (obj instanceof THREE.Sprite) {
    obj.material.map?.dispose();
    obj.material.dispose();
  }
}

function plotCenter(plot: LandPlot): THREE.Vector3 {
  const a = gridToWorld(plot.minGx, plot.minGz);
  const b = gridToWorld(plot.maxGx, plot.maxGz);
  return new THREE.Vector3((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
}

export const landSystemMethods = {
  /** 主街永遠可走；其他格子要地塊已買下。 */
  isCellOwned(this: ParkEngine, gx: number, gz: number): boolean {
    if (isStreetCell(gx, gz)) return true;
    const plot = plotAt(gx, gz);
    return !!plot && this.ownedPlots.has(plot.id);
  },
  /** 恐龍只能在右邊恐龍區、已買下的地上。 */
  isDinoZoneCell(this: ParkEngine, gx: number, gz: number): boolean {
    return zoneOf(gx) === 'dino' && this.isCellOwned(gx, gz);
  },
  getNextLandPrice(this: ParkEngine): number {
    return nextPlotPrice(this.ownedPlots.size);
  },
  getPlotPurchaseState(this: ParkEngine, plot: LandPlot): { ok: boolean; reason?: string } {
    if (this.ownedPlots.has(plot.id)) return { ok: false, reason: '這塊地已經是你的了' };
    if (plot.zone === 'animal' && !ANIMAL_ZONE_OPEN) {
      return { ok: false, reason: '左邊的動物區會在下一階段開放，目前還不能買' };
    }
    if (!isPlotAdjacentToOwned(plot, this.ownedPlots)) {
      return { ok: false, reason: '只能買緊鄰主街或你已有土地的地塊' };
    }
    return { ok: true };
  },
  tryBuyPlotAt(this: ParkEngine, gx: number, gz: number): void {
    if (isStreetCell(gx, gz)) {
      this.callbacks.onToast('主街是公共道路，不用購買', 'info');
      return;
    }
    const plot = plotAt(gx, gz);
    if (!plot) return;
    const state = this.getPlotPurchaseState(plot);
    if (!state.ok) {
      this.callbacks.onToast(state.reason!, 'warn');
      return;
    }
    const price = this.getNextLandPrice();
    if (this.money < price) {
      this.callbacks.onToast(`資金不足！這塊地要 $${price.toLocaleString()}`, 'error');
      return;
    }
    this.money -= price;
    this.ownedPlots.add(plot.id);
    this.refreshLandVisuals();
    this.refreshAnimalHabitats();
    this.callbacks.onToast(
      `買下新土地！${plot.zone === 'animal' ? '動物區' : '恐龍區'}又大了一塊（花費 $${price.toLocaleString()}）`,
      'success'
    );
    this.recalcMetrics();
    this.emitSnapshot();
  },
  applyOwnedPlots(this: ParkEngine, ids: unknown): void {
    if (!Array.isArray(ids)) return;
    const next = new Set<string>(this.ownedPlots);
    for (const id of ids) {
      const plot = typeof id === 'string' ? getPlot(id) : undefined;
      if (!plot) continue;
      if (plot.zone === 'animal' && !ANIMAL_ZONE_OPEN) continue;
      next.add(plot.id);
    }
    this.ownedPlots = next;
    this.refreshLandVisuals();
  },
  /** 依土地狀態換草皮顏色，並更新「可購地」與「動物區」告示牌。 */
  refreshLandVisuals(this: ParkEngine): void {
    if (!this.landTileMats) {
      this.landTileMats = {
        owned: [
          new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.85 }),
          new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85 }),
        ],
        locked: new THREE.MeshStandardMaterial({ color: 0x3f4f2a, roughness: 0.95 }),
        animal: new THREE.MeshStandardMaterial({ color: 0x8a7a4a, roughness: 0.95 }),
      };
    }
    const mats = this.landTileMats;
    for (const tile of this.grassTileMeshes) {
      const { gx, gz } = tile.userData as { gx: number; gz: number };
      if (isStreetCell(gx, gz)) continue;
      if (this.isCellOwned(gx, gz)) {
        tile.material =
          zoneOf(gx) === 'animal'
            ? this.getBiomeTileMaterial(this.getBiome(gx, gz), gx, gz)
            : mats.owned[(gx + gz) % 2];
      } else if (zoneOf(gx) === 'animal') {
        tile.material = mats.animal;
      } else {
        tile.material = mats.locked;
      }
    }

    if (this.landSignGroup) {
      this.landSignGroup.traverse(releaseSprite);
      this.scene.remove(this.landSignGroup);
    }
    const group = new THREE.Group();
    group.name = 'land-signs';

    if (!ANIMAL_ZONE_OPEN) {
      const sign = makeLabelSprite(['動物區', '下一階段開放'], 'rgba(120, 53, 15, 0.88)', '#fde68a');
      // 動物區中央（gx 0–12）
      const cx = -HALF_WORLD + (13 * CELL_SIZE) / 2;
      sign.position.set(cx, 6, 0);
      sign.scale.multiplyScalar(1.2);
      group.add(sign);
    }

    const price = this.getNextLandPrice();
    for (const plot of LAND_PLOTS) {
      if (this.ownedPlots.has(plot.id)) continue;
      if (plot.zone === 'animal' && !ANIMAL_ZONE_OPEN) continue;
      const buyable = this.getPlotPurchaseState(plot).ok;
      const sign = makeLabelSprite(
        buyable ? ['可購地', `$${price.toLocaleString()}`] : ['未開發', '先買旁邊的地'],
        buyable ? 'rgba(6, 78, 59, 0.88)' : 'rgba(30, 41, 59, 0.8)',
        buyable ? '#a7f3d0' : '#cbd5e1'
      );
      const c = plotCenter(plot);
      sign.position.set(c.x, 3.2, c.z);
      group.add(sign);
    }
    this.landSignGroup = group;
    this.scene.add(group);
  },
  /** 俯瞰模式下不讓鏡頭中心跑出島外太遠。 */
  clampOverviewTarget(this: ParkEngine): void {
    const t = this.controls.target;
    const limit = HALF_WORLD + 2;
    const cx = THREE.MathUtils.clamp(t.x, -limit, limit);
    const cz = THREE.MathUtils.clamp(t.z, -limit, limit);
    if (cx !== t.x || cz !== t.z) {
      const dx = cx - t.x;
      const dz = cz - t.z;
      t.x = cx;
      t.z = cz;
      this.camera.position.x += dx;
      this.camera.position.z += dz;
    }
  },
};

export type LandSystemMethods = typeof landSystemMethods;
