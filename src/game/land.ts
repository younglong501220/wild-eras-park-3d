// 萬獸紀元樂園的地圖分區與土地。
// 28×28 格：中間兩欄是主街（gx 13–14），左邊是動物區，右邊是恐龍區。
// 兩區各切成 2 欄 × 4 列的地塊，玩家用遊戲金錢購地擴張。
import { GRID_SIZE } from './config';

export type ZoneId = 'animal' | 'street' | 'dino';

export const STREET_MIN_GX = 13;
export const STREET_MAX_GX = 14;

export interface LandPlot {
  id: string;
  zone: 'animal' | 'dino';
  minGx: number;
  maxGx: number;
  minGz: number;
  maxGz: number;
}

const COLS: { key: string; zone: 'animal' | 'dino'; minGx: number; maxGx: number }[] = [
  { key: 'A', zone: 'animal', minGx: 0, maxGx: 6 },
  { key: 'B', zone: 'animal', minGx: 7, maxGx: 12 },
  { key: 'C', zone: 'dino', minGx: 15, maxGx: 20 },
  { key: 'D', zone: 'dino', minGx: 21, maxGx: 27 },
];
const ROWS: { minGz: number; maxGz: number }[] = [
  { minGz: 0, maxGz: 6 },
  { minGz: 7, maxGz: 13 },
  { minGz: 14, maxGz: 20 },
  { minGz: 21, maxGz: 27 },
];

export const LAND_PLOTS: LandPlot[] = COLS.flatMap((c) =>
  ROWS.map((r, ri) => ({
    id: `${c.key}${ri}`,
    zone: c.zone,
    minGx: c.minGx,
    maxGx: c.maxGx,
    minGz: r.minGz,
    maxGz: r.maxGz,
  }))
);

const PLOT_BY_ID = new Map(LAND_PLOTS.map((p) => [p.id, p]));

/** 新園區一開始就擁有的地：恐龍區靠主街的南邊三塊，加上動物區靠主街的南邊兩塊。 */
export const STARTING_PLOTS = ['C1', 'C2', 'C3', 'B2', 'B3'];

/** 動物區已在第二階段開放。 */
export const ANIMAL_ZONE_OPEN = true;

export const LAND_BASE_PRICE = 4000;
export const LAND_PRICE_STEP = 2500;

export function zoneOf(gx: number): ZoneId {
  if (gx >= STREET_MIN_GX && gx <= STREET_MAX_GX) return 'street';
  return gx < STREET_MIN_GX ? 'animal' : 'dino';
}

export function isStreetCell(gx: number, gz: number): boolean {
  return gx >= STREET_MIN_GX && gx <= STREET_MAX_GX && gz >= 0 && gz < GRID_SIZE;
}

export function plotAt(gx: number, gz: number): LandPlot | null {
  for (const p of LAND_PLOTS) {
    if (gx >= p.minGx && gx <= p.maxGx && gz >= p.minGz && gz <= p.maxGz) return p;
  }
  return null;
}

export function getPlot(id: string): LandPlot | undefined {
  return PLOT_BY_ID.get(id);
}

export function isPlotId(id: unknown): id is string {
  return typeof id === 'string' && PLOT_BY_ID.has(id);
}

/** 下一塊地的價格：已買越多越貴（不算一開始送的地）。 */
export function nextPlotPrice(ownedCount: number): number {
  const bought = Math.max(0, ownedCount - STARTING_PLOTS.length);
  return LAND_BASE_PRICE + LAND_PRICE_STEP * bought;
}

/** 這塊地要和已擁有的地或主街相鄰，才能買。 */
export function isPlotAdjacentToOwned(plot: LandPlot, owned: Set<string>): boolean {
  if (plot.minGx === STREET_MAX_GX + 1 || plot.maxGx === STREET_MIN_GX - 1) return true;
  for (const id of owned) {
    const o = PLOT_BY_ID.get(id);
    if (!o) continue;
    const touchX = o.maxGx + 1 === plot.minGx || plot.maxGx + 1 === o.minGx;
    const sameRows = o.minGz === plot.minGz;
    const touchZ = o.maxGz + 1 === plot.minGz || plot.maxGz + 1 === o.minGz;
    const sameCols = o.minGx === plot.minGx;
    if ((touchX && sameRows) || (touchZ && sameCols)) return true;
  }
  return false;
}
