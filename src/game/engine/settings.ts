

import { DEFAULT_PARK_NAME, DEFAULT_WEATHER_STAGE_SECONDS, MAX_DAY_CYCLE_SECONDS, MAX_PARK_NAME_LENGTH, MAX_TICKET_PRICE, MIN_DAY_CYCLE_SECONDS, MIN_TICKET_PRICE } from '../config';
import { FacilityKey, TimeMode, ToolMode, WeatherMode } from '../types';

import type { ParkEngine } from '../ParkEngine';
import type { AnimalKind, BiomeKey } from '../animals/animalSpecies';
import { _vec3A, _vec3B } from './shared';

export const settingsMethods = {
  // ===========================================================================
  // Public API for React UI
  // ===========================================================================
  setTool(
    this: ParkEngine,
    mode: ToolMode,
    opts?: { dinoType?: number; facilityKey?: FacilityKey; animalKind?: AnimalKind; biome?: BiomeKey }
  ): void {
    this.activeTool = mode;
    if (opts?.dinoType !== undefined) this.selectedDinoType = opts.dinoType;
    if (opts?.facilityKey !== undefined) this.selectedFacilityKey = opts.facilityKey;
    if (opts?.animalKind !== undefined) this.selectedAnimalKind = opts.animalKind;
    if (opts?.biome !== undefined) this.selectedBiome = opts.biome;
    this.hoverIndicator.visible = false;
    this.emitSnapshot();
  },
  setTimeMode(this: ParkEngine, mode: TimeMode): void {
    this.timeMode = mode;
    if (mode === 'morning') this.dayProgress = 0.34;
    else if (mode === 'afternoon') this.dayProgress = 0.58;
    else if (mode === 'dusk') this.dayProgress = 0.77;
    else if (mode === 'night') this.dayProgress = 0.96;

    this.updateDayNight(0);
    this.emitSnapshot();
  },
  setDayCycleDuration(this: ParkEngine, seconds: number): void {
    const clamped = Math.max(
      MIN_DAY_CYCLE_SECONDS,
      Math.min(MAX_DAY_CYCLE_SECONDS, Math.round(seconds))
    );
    this.dayCycleDuration = clamped;
    this.emitSnapshot();
  },
  setParkName(this: ParkEngine, name: string): void {
    const trimmed = name.trim().slice(0, MAX_PARK_NAME_LENGTH);
    this.parkName = trimmed || DEFAULT_PARK_NAME;
    this.gateSignage?.updateSignage(this.parkName, this.ticketPrice);
    this.callbacks.onToast(`大門名稱已更新為「${this.parkName}」`, 'success');
    this.emitSnapshot();
  },
  setTicketPrice(this: ParkEngine, price: number): void {
    const clamped = Math.max(
      MIN_TICKET_PRICE,
      Math.min(MAX_TICKET_PRICE, Math.round(price))
    );
    if (clamped === this.ticketPrice) return;
    this.ticketPrice = clamped;
    this.gateSignage?.updateSignage(this.parkName, this.ticketPrice);
    this.recalcMetrics();
    this.emitSnapshot();
  },
  toggleSoundMuted(this: ParkEngine): void {
    const muted = this.soundEffects.toggleMuted();
    this.callbacks.onToast(muted ? '已靜音園區音效' : '已開啟園區音效', 'info');
    this.emitSnapshot();
  },
  setSoundVolume(this: ParkEngine, percent: number): void {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    this.soundEffects.setVolume(clamped / 100);
    this.emitSnapshot();
  },
  setWeatherMode(this: ParkEngine, mode: WeatherMode): void {
    this.weatherMode = mode;
    if (mode === 'auto') {
      this.weatherTimer = DEFAULT_WEATHER_STAGE_SECONDS;
      this.callbacks.onToast('已切換為天氣自動循環模式', 'info');
    } else {
      this.applyWeatherTransition(mode);
    }
    this.updateDayNight(0);
    this.updateWeather(0);
    this.recalcMetrics();
    this.emitSnapshot();
  },
};

export type SettingsMethods = typeof settingsMethods;
