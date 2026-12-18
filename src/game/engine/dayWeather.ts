import * as THREE from 'three';

import { DEFAULT_WEATHER_STAGE_SECONDS, WEATHER_CYCLE_ORDER } from '../config';
import { DayPhase, WeatherType } from '../types';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B } from './shared';
import { backgroundMusic } from '../backgroundMusic';
import { zoneOf } from '../land';
import { worldToGrid } from '../worldBuilder';

export const dayWeatherMethods = {
  /** 背景音樂自動模式：看鏡頭在哪一區、是不是晚上 */
  updateMusicScene(this: ParkEngine) {
    const p = this.cameraMode === 'first_person' ? this.camera.position : this.controls.target;
    const g = worldToGrid(p.x, p.z);
    const zone = g ? zoneOf(g.gx) : 'street';
    const scene = zone === 'animal' ? 'animal' : zone === 'dino' ? 'dino' : 'gate';
    backgroundMusic.setScene(scene, this.getDayPhase(this.dayProgress) === 'night');
  },
  getDayPhase(this: ParkEngine, p: number): DayPhase {
    if (p >= 0.25 && p < 0.5) return 'morning';
    if (p >= 0.5 && p < 0.72) return 'afternoon';
    if (p >= 0.72 && p < 0.85) return 'dusk';
    return 'night';
  },
  formatClockLabel(this: ParkEngine, p: number): string {
    const totalMinutes = Math.floor(((p % 1) + 1) % 1 * 24 * 60);
    const hh = Math.floor(totalMinutes / 60);
    const mm = totalMinutes % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  },
  updateDayNight(this: ParkEngine, dt: number): void {
    if (this.timeMode === 'auto' && dt > 0) {
      this.dayProgress = (this.dayProgress + dt / this.dayCycleDuration) % 1;
    }

    const p = this.dayProgress;

    // Celestial orbit: Sun peaks at noon (p=0.5), Moon peaks at midnight (p=0.0/1.0)
    const sunAngle = (p - 0.25) * Math.PI * 2;
    const moonAngle = sunAngle + Math.PI;
    const orbitRadius = 48;

    this.sunMesh.position.set(
      Math.cos(sunAngle) * orbitRadius,
      Math.sin(sunAngle) * 34,
      -26
    );
    this.sunMesh.visible = this.sunMesh.position.y > -2;

    this.moonGroup.position.set(
      Math.cos(moonAngle) * orbitRadius,
      Math.sin(moonAngle) * 28 + 6,
      -28
    );
    this.moonGroup.visible = this.moonGroup.position.y > -4;
    // Rotate moon mesh continuously in the sky
    this.moonMesh.rotation.y += Math.max(dt, 0.016) * 0.35;
    this.updateStarSky(dt);
    this.skyTraffic.update(dt, this.dayProgress, this.currentWeather);

    // Keyframed atmosphere & lighting interpolation
    const keyframes = [
      {
        t: 0.0,
        envI: 0.06,
        sky: 0x0b132b,
        amb: 0x64748b,
        ambI: 0.15,
        hemiS: 0x1e293b,
        hemiG: 0x0f172a,
        hemiI: 0.13,
        sun: 0x93c5fd,
        sunI: 0.28,
        star: 0.92,
      },
      {
        t: 0.22,
        envI: 0.55,
        sky: 0xfdba74,
        amb: 0xfde68a,
        ambI: 0.36,
        hemiS: 0xfed7aa,
        hemiG: 0x3f6212,
        hemiI: 0.4,
        sun: 0xfed7aa,
        sunI: 0.78,
        star: 0.22,
      },
      {
        t: 0.34,
        envI: 1.0,
        sky: 0x93c5fd,
        amb: 0xffffff,
        ambI: 0.45,
        hemiS: 0xe0f2fe,
        hemiG: 0x3f6212,
        hemiI: 0.5,
        sun: 0xfffbeb,
        sunI: 1.05,
        star: 0.0,
      },
      {
        t: 0.58,
        envI: 1.0,
        sky: 0x60a5fa,
        amb: 0xfffbeb,
        ambI: 0.54,
        hemiS: 0xfef9c3,
        hemiG: 0x4d7c0f,
        hemiI: 0.54,
        sun: 0xfef3c7,
        sunI: 1.18,
        star: 0.0,
      },
      {
        t: 0.77,
        envI: 0.5,
        sky: 0xea6d3b,
        amb: 0xfdba74,
        ambI: 0.35,
        hemiS: 0xfb923c,
        hemiG: 0x27272a,
        hemiI: 0.38,
        sun: 0xfb923c,
        sunI: 0.82,
        star: 0.42,
      },
      {
        t: 0.9,
        envI: 0.06,
        sky: 0x0b132b,
        amb: 0x64748b,
        ambI: 0.15,
        hemiS: 0x1e293b,
        hemiG: 0x0f172a,
        hemiI: 0.13,
        sun: 0x93c5fd,
        sunI: 0.28,
        star: 0.92,
      },
      {
        t: 1.0,
        envI: 0.06,
        sky: 0x0b132b,
        amb: 0x64748b,
        ambI: 0.15,
        hemiS: 0x1e293b,
        hemiG: 0x0f172a,
        hemiI: 0.13,
        sun: 0x93c5fd,
        sunI: 0.28,
        star: 0.92,
      },
    ];

    let k0 = keyframes[0];
    let k1 = keyframes[1];
    for (let i = 0; i < keyframes.length - 1; i++) {
      if (p >= keyframes[i].t && p <= keyframes[i + 1].t) {
        k0 = keyframes[i];
        k1 = keyframes[i + 1];
        break;
      }
    }
    const span = Math.max(0.0001, k1.t - k0.t);
    const alpha = THREE.MathUtils.clamp((p - k0.t) / span, 0, 1);

    this.skyScratch.setHex(k0.sky).lerp(this.ambScratch.setHex(k1.sky), alpha);
    (this.scene.background as THREE.Color).copy(this.skyScratch);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(this.skyScratch);
    }

    this.ambientLight.color.setHex(k0.amb).lerp(this.ambScratch.setHex(k1.amb), alpha);
    this.ambientLight.intensity = THREE.MathUtils.lerp(k0.ambI, k1.ambI, alpha);

    this.hemiLight.color.setHex(k0.hemiS).lerp(this.hemiSkyScratch.setHex(k1.hemiS), alpha);
    this.hemiLight.groundColor
      .setHex(k0.hemiG)
      .lerp(this.hemiGroundScratch.setHex(k1.hemiG), alpha);
    this.hemiLight.intensity = THREE.MathUtils.lerp(k0.hemiI, k1.hemiI, alpha);

    this.sunLight.color.setHex(k0.sun).lerp(this.sunScratch.setHex(k1.sun), alpha);
    this.sunLight.intensity = THREE.MathUtils.lerp(k0.sunI, k1.sunI, alpha);
    // 環境反光也跟著天色變暗，不然晚上草地還是亮的
    this.scene.environmentIntensity = THREE.MathUtils.lerp(k0.envI, k1.envI, alpha);
    // 晚上整體曝光也低一點
    this.renderer.toneMappingExposure = 0.84 + 0.24 * this.scene.environmentIntensity;

    // Keep directional light elevated enough for clean island shadows both day & night
    const isNightish = p < 0.24 || p >= 0.84;
    const activeAngle = isNightish ? moonAngle : sunAngle;
    this.sunLight.position.set(
      Math.cos(activeAngle) * 28,
      Math.max(16, Math.abs(Math.sin(activeAngle)) * 34 + 10),
      isNightish ? -18 : 18
    );

    this.rimLight.intensity = isNightish ? 0.22 : 0.35;
    this.starMaterial.opacity = THREE.MathUtils.lerp(k0.star, k1.star, alpha);
    this.starField.visible = this.starMaterial.opacity > 0.03;
  },
  applyWeatherTransition(this: ParkEngine, nextWeather: WeatherType): void {
    if (this.currentWeather === nextWeather) return;
    this.currentWeather = nextWeather;
    const idx = WEATHER_CYCLE_ORDER.indexOf(nextWeather);
    if (idx !== -1) this.weatherCycleIndex = idx;

    if (nextWeather === 'rainy') {
      // 下雨時部分已入園遊客會縮短行程準備離場
      for (const v of this.visitors) {
        if (v.viewsLeft > 1 && Math.random() < 0.6) {
          v.viewsLeft = 1;
        }
      }
      this.callbacks.onToast('🌧️ 天氣轉為雨天，遊客入園意願降低、在園人數減少！', 'warn');
    } else if (nextWeather === 'foggy') {
      this.callbacks.onToast('🌫️ 園區起大霧，恐龍區籠罩在迷霧之中。', 'info');
    } else {
      this.callbacks.onToast('☀️ 雨過天晴！陽光普照，遊客大量湧入公園。', 'success');
    }
  },
  updateWeather(this: ParkEngine, dt: number): void {
    if (this.weatherMode === 'auto' && dt > 0) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = DEFAULT_WEATHER_STAGE_SECONDS;
        const nextIdx = (this.weatherCycleIndex + 1) % WEATHER_CYCLE_ORDER.length;
        this.applyWeatherTransition(WEATHER_CYCLE_ORDER[nextIdx]);
        this.recalcMetrics();
      }
    }

    // 冬天的雨改成下雪：雨滴換成雪花（雪花由季節粒子負責），畫面用霧茫茫的效果
    const visualWeather =
      this.season === 'winter' && this.currentWeather === 'rainy' ? 'foggy' : this.currentWeather;
    const mods = this.weatherSystem.update(dt, visualWeather, this.scene, this.skyScratch);
    this.sunLight.intensity *= mods.sunMultiplier;
    this.ambientLight.intensity *= mods.ambientMultiplier;
    this.hemiLight.intensity *= mods.hemiMultiplier;
    this.scene.environmentIntensity *= mods.ambientMultiplier;
    this.starMaterial.opacity *= 1 - mods.starSuppression * 0.85;
    this.starField.visible = this.starMaterial.opacity > 0.03;
    if (!mods.sunVisible) {
      this.sunMesh.visible = false;
    }
  },
};

export type DayWeatherMethods = typeof dayWeatherMethods;
