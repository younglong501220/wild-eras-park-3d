import * as THREE from 'three';

import { FEED_PACK_AMOUNT, FEED_PACK_COST, GRID_SIZE } from '../config';
import { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyDinoLook, dinoFeedGrowth, updateBabyTag } from '../dinoLook';
import { DinoAnimParts, GLTF_MODEL_PATHS, MODEL_YAW_OFFSET, TARGET_MODEL_EXTENT, bindGltfAnimParts, extractDinoAnimationActions } from '../dinosaurFactory';
import { DinoAnimState, DinoEntity } from '../types';
import { gridToWorld, isEntranceCell } from '../worldBuilder';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B } from './shared';

export const dinoSystemMethods = {
  buyFeedPack(this: ParkEngine): void {
    if (this.money < FEED_PACK_COST) {
      this.callbacks.onToast(`資金不足！購買飼料需要 $${FEED_PACK_COST}`, 'error');
      return;
    }
    this.money -= FEED_PACK_COST;
    this.feedStock += FEED_PACK_AMOUNT;
    this.currentFinance.feedCost += FEED_PACK_COST;
    this.callbacks.onToast(`已採購 +${FEED_PACK_AMOUNT} 單位恐龍飼料`, 'success');
    this.emitSnapshot();
  },
  toggleAutoBuyFeed(this: ParkEngine): void {
    this.autoBuyFeed = !this.autoBuyFeed;
    this.emitSnapshot();
  },
  feedSingleDino(this: ParkEngine, dinoId: number): void {
    const dino = this.dinosaurs.find((d) => d.id === dinoId);
    if (!dino) return;
    const feedUsed = this.unlockedTechs.has('staff_keeper_boost') ? 5 : 10;
    if (this.feedStock < feedUsed) {
      if (this.autoBuyFeed && this.money >= FEED_PACK_COST) {
        this.money -= FEED_PACK_COST;
        this.feedStock += FEED_PACK_AMOUNT;
        this.currentFinance.feedCost += FEED_PACK_COST;
      } else {
        this.callbacks.onToast(`飼料庫存不足 ${feedUsed} 單位，請先採購飼料！`, 'warn');
        return;
      }
    }
    this.feedStock -= feedUsed;
    dino.satiety = Math.min(100, dino.satiety + 45);
    dino.growth = Math.min(100, dino.growth + dinoFeedGrowth(this.growDays));
    this.triggerDinoEating(dino, 2.8);
    this.updateDinoPerformance(dino);
    this.soundEffects.playDinoFeed(dino.type, dino.mesh.position, dino.mesh);
    this.spawnPopup(dino.mesh.position, '🥩 餵食完成', 'shop');
    this.callbacks.onToast(`已餵食 ${dino.config.name}，表現與成長度提升！`, 'success');
    this.recalcMetrics();
    this.emitSnapshot();
  },
  sellSingleDino(this: ParkEngine, dinoId: number): void {
    const idx = this.dinosaurs.findIndex((d) => d.id === dinoId);
    if (idx === -1) return;
    const dino = this.dinosaurs[idx];
    this.disposeDinoMixer(dino);
    this.scene.remove(dino.mesh);
    this.dinosaurs.splice(idx, 1);
    const refund = Math.floor(dino.config.cost * 0.5);
    this.money += refund;
    this.callbacks.onToast(`已回收 ${dino.config.name}，退還 $${refund}`, 'info');
    this.recalcMetrics();
    this.emitSnapshot();
  },
  // ===========================================================================
  // AI Updates: Dinosaurs, Visitors, Staff, Litter, Finance
  // ===========================================================================
  isCellBlockedForDino(this: ParkEngine, gx: number, gz: number, dinoType: number): boolean {
    if (gx < 0 || gx >= GRID_SIZE || gz < 0 || gz >= GRID_SIZE) return true;
    if (isEntranceCell(gx, gz)) return true;
    if (!this.isDinoZoneCell(gx, gz)) return true; // 恐龍只能待在恐龍區已買下的地
    const cell = this.grid[gx][gz];
    if (!cell) return false;
    if (cell.type === 'facility') {
      // 滄龍與棘龍可自由游入「水波展區」
      if (cell.facilityKey === 'waveexhibit' && (dinoType === 11 || dinoType === 9)) return false;
      return true;
    }
    if (cell.type === 'fence' && dinoType !== 5) return true;
    return false;
  },
  updateDinoPerformance(this: ParkEngine, dino: DinoEntity): void {
    const sat = dino.satiety;
    if (sat >= 75) {
      dino.performanceScore = Math.round(88 + (sat - 75) * 0.48);
      dino.performanceStatus = dino.config.diet === '飛行' ? '高空盤旋·振翅展演' : '精力充沛·最佳表現';
    } else if (sat >= 45) {
      dino.performanceScore = Math.round(68 + (sat - 45) * 0.65);
      dino.performanceStatus = '穩定巡遊·狀態良好';
    } else if (sat >= 20) {
      dino.performanceScore = Math.round(42 + (sat - 20) * 1.0);
      dino.performanceStatus = '飢餓焦躁·急需飼料';
    } else {
      dino.performanceScore = 25;
      dino.performanceStatus = '體力透支·表現低迷';
    }

    const viewBonus = Math.min(12, dino.totalViews * 0.4) + Math.min(8, dino.arenaWins * 3);
    const satPenalty = sat < 35 ? -15 : 0;
    const geneBonus = this.unlockedTechs.has('gene_attraction_boost') ? 10 : 0;
    dino.popularity = Math.max(
      20,
      Math.min(100, Math.round(dino.config.basePopularity + viewBonus + satPenalty + geneBonus))
    );
  },
  // ===========================================================================
  // Dinosaur GLTF Model Loader & Skeletal AnimationMixer Synchronization
  // ===========================================================================
  getCachedDinoGltf(this: ParkEngine, url: string): Promise<GLTF> {
    let pending = this.dinoGltfCache.get(url);
    if (!pending) {
      pending = new Promise<GLTF>((resolve, reject) => {
        this.dinoGltfLoader.load(url, resolve, undefined, reject);
      });
      this.dinoGltfCache.set(url, pending);
    }
    return pending;
  },
  loadDinosaurModel(this: ParkEngine, entity: DinoEntity, bodyRig: THREE.Group, animParts: DinoAnimParts): void {
    const gltfUrl = GLTF_MODEL_PATHS[entity.type] || GLTF_MODEL_PATHS[1];

    this.getCachedDinoGltf(gltfUrl)
      .then((gltf) => {
        // 若非同步載入完成前恐龍已被回收或引擎已釋放，直接中止避免洩漏資源
        if (this.disposed || !this.dinosaurs.includes(entity)) return;

        const model = SkeletonUtils.clone(gltf.scene);
        model.traverse((node) => {
          if ((node as THREE.Mesh).isMesh) {
            const m = node as THREE.Mesh;
            m.castShadow = true;
            m.receiveShadow = true;
            if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
              m.frustumCulled = false;
            }
          }
        });

        const yawOffset = MODEL_YAW_OFFSET[entity.type] ?? 0;
        const modelWrapper = new THREE.Group();
        model.rotation.y = yawOffset;
        modelWrapper.add(model);

        const box = new THREE.Box3().setFromObject(modelWrapper);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const targetExtent = TARGET_MODEL_EXTENT[entity.type] ?? 1.85;
        const scale = targetExtent / maxDim;

        modelWrapper.scale.setScalar(scale);
        modelWrapper.position.x = -center.x * scale;
        modelWrapper.position.z =
          Math.abs(center.z) > size.z * 0.38 ? -center.z * scale * 0.5 : 0;

        if (entity.type === 5 || entity.type === 11) {
          modelWrapper.position.y = -center.y * scale;
        } else {
          modelWrapper.position.y = -box.min.y * scale;
        }
        bodyRig.add(modelWrapper);

        bindGltfAnimParts(model, animParts);
        // 依照成長階段改變外型（頭大小、尾巴、顏色、蛋殼），每隻顏色也有一點不同
        entity.mesh.userData.lookModel = model;
        applyDinoLook(model, entity.growth, entity.id);
        entity.mesh.userData.babyTag && ((entity.mesh.userData.babyTag as { lastGrowth: number }).lastGrowth = -10);
        updateBabyTag(entity.mesh, model, entity.config.name, entity.growth);

        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          const animActions = extractDinoAnimationActions(mixer, gltf.animations);

          entity.mixer = mixer;
          entity.animActions = animActions;
          entity.activeAction = null;
          entity.mesh.userData.mixer = mixer;
          entity.mesh.userData.animActions = animActions;

          // 立即同步為恐龍當下所處狀態（walking / eating / idle）
          const currentState: DinoAnimState =
            entity.eatingTimer > 0 ? 'eating' : entity.isMoving ? 'walking' : 'idle';
          this.setDinoAnimState(entity, currentState, 0.15, true);
        }
      })
      .catch((err) => {
        console.error(`ParkEngine 載入恐龍模型 ${gltfUrl} 失敗：`, err);
      });
  },
  disposeDinoMixer(this: ParkEngine, dino: DinoEntity): void {
    if (!dino.mixer) return;
    dino.mixer.stopAllAction();
    dino.mixer.uncacheRoot(dino.mixer.getRoot());
    dino.mixer = undefined;
    dino.animActions = undefined;
    dino.activeAction = null;
  },
  setDinoAnimState(
    this: ParkEngine,
    dino: DinoEntity,
    state: DinoAnimState,
    fadeDuration = 0.28,
    force = false
  ): void {
    dino.animState = state;
    dino.mesh.userData.animState = state;

    if (!dino.animActions) return;

    const nextAction =
      dino.animActions[state] ||
      dino.animActions.idle ||
      dino.animActions.walking ||
      dino.animActions.eating;
    if (!nextAction) return;

    const desiredTimeScale = state === 'walking' && dino.satiety < 25 ? 0.65 : 1;

    if (!force && dino.activeAction === nextAction && nextAction.isRunning()) {
      if (Math.abs(nextAction.timeScale - desiredTimeScale) > 0.01) {
        nextAction.setEffectiveTimeScale(desiredTimeScale);
      }
      return;
    }

    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setEffectiveTimeScale(desiredTimeScale);
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (dino.activeAction && dino.activeAction !== nextAction) {
      dino.activeAction.enabled = true;
      dino.activeAction.crossFadeTo(nextAction, fadeDuration, true);
    } else {
      nextAction.fadeIn(fadeDuration);
    }

    dino.activeAction = nextAction;
  },
  syncDinoAnimation(this: ParkEngine, dino: DinoEntity, dt: number): void {
    const desiredState: DinoAnimState =
      dino.eatingTimer > 0 ? 'eating' : dino.isMoving ? 'walking' : 'idle';
    const fadeDuration =
      desiredState === 'eating' ? 0.22 : desiredState === 'walking' ? 0.25 : 0.3;

    this.setDinoAnimState(dino, desiredState, fadeDuration);

    if (dino.mixer) {
      dino.mixer.update(dt);
      return;
    }

    // 若 GLTF 模型尚未載入完成或無內建骨骼動畫，使用關節程式備援動畫
    const parts = dino.mesh.userData.animParts as DinoAnimParts | undefined;
    if (!parts) return;

    if (dino.mesh.userData.isFlying) {
      parts.bodyRig.position.y = 1.65 + Math.sin(dino.animPhase * 1.1) * 0.14;
      if (parts.wings.length === 2) {
        const flap = Math.sin(dino.animPhase * 1.6) * 0.45;
        parts.wings[0].rotation.z = flap;
        parts.wings[1].rotation.z = -flap;
      }
    } else if (dino.mesh.userData.isAquatic) {
      parts.bodyRig.position.y = 0.42 + Math.sin(dino.animPhase * 0.9) * 0.06;
      if (parts.flippers.length === 4) {
        const paddle = Math.sin(dino.animPhase * 1.2) * 0.25;
        parts.flippers[0].rotation.z = -0.18 + paddle;
        parts.flippers[1].rotation.z = 0.18 - paddle;
        parts.flippers[2].rotation.z = -0.15 - paddle;
        parts.flippers[3].rotation.z = 0.15 + paddle;
      }
      if (parts.tailMesh) {
        parts.tailMesh.rotation.y = Math.sin(dino.animPhase * 1.3) * 0.28;
      }
    } else if (parts.legs.length >= 2) {
      const swing = dino.isMoving ? Math.sin(dino.animPhase) * 0.42 : 0;
      parts.legs.forEach((leg, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        leg.rotation.x = THREE.MathUtils.lerp(leg.rotation.x, swing * dir, dt * 10);
      });
      if (parts.tailMesh) {
        parts.tailMesh.rotation.y = Math.sin(dino.animPhase * 0.6) * 0.14;
      }
      if (parts.headGroup && dino.animState === 'eating') {
        parts.headGroup.rotation.x = 0.35 + Math.sin(dino.animPhase * 1.8) * 0.15;
      } else if (parts.headGroup) {
        parts.headGroup.rotation.x = THREE.MathUtils.lerp(parts.headGroup.rotation.x, 0, dt * 8);
      }
      parts.bodyRig.position.y = dino.isMoving ? Math.abs(Math.sin(dino.animPhase)) * 0.04 : 0;
    } else if (parts.bodyRig) {
      if (dino.isMoving) {
        parts.bodyRig.position.y = Math.abs(Math.sin(dino.animPhase)) * 0.08;
        parts.bodyRig.rotation.z = Math.sin(dino.animPhase) * 0.04;
        parts.bodyRig.rotation.x = Math.sin(dino.animPhase * 2) * 0.025;
      } else {
        parts.bodyRig.position.y = Math.sin(dino.animPhase * 0.7) * 0.02;
        parts.bodyRig.rotation.z = THREE.MathUtils.lerp(parts.bodyRig.rotation.z, 0, dt * 6);
        parts.bodyRig.rotation.x = THREE.MathUtils.lerp(parts.bodyRig.rotation.x, 0, dt * 6);
      }
    }
  },
  triggerDinoEating(this: ParkEngine, dino: DinoEntity, duration = 2.6): void {
    dino.isMoving = false;
    dino.eatingTimer = Math.max(dino.eatingTimer, duration);
    dino.grazeCooldown = 8 + Math.random() * 10;
    this.setDinoAnimState(dino, 'eating', 0.22);
    this.soundEffects.playDinoCall(dino.type, 'eating', dino.mesh.position, dino.mesh, {
      distanceToCamera: this.camera.position.distanceTo(dino.mesh.position),
      moveSpeed: 0,
      maxSpeed: dino.speed,
    });
  },
  updateDinosaurs(this: ParkEngine, dt: number): void {
    const hungerRate = this.unlockedTechs.has('staff_keeper_boost') ? 0.41 : 0.55;
    for (const dino of this.dinosaurs) {
      dino.animPhase += dt * (dino.isMoving ? 8.5 : dino.animState === 'eating' ? 5.2 : 3.0);
      dino.satiety = Math.max(5, dino.satiety - dt * hungerRate);
      this.growDino(dino, dt);
      this.updateDinoPerformance(dino);

      const camDist = this.camera.position.distanceTo(dino.mesh.position);
      const speedFactor = dino.satiety < 25 ? 0.55 : 1;
      const currentMoveSpeed = dino.isMoving ? dino.speed * speedFactor : 0;

      // 恐龍 3D 空間隨機咆哮／鳴叫觸發（依攝影機距離與移動速度動態調整音高與音量）
      dino.vocalCooldown = (dino.vocalCooldown ?? 6) - dt;
      if (dino.vocalCooldown <= 0) {
        const isHungry = dino.satiety < 35;
        dino.vocalCooldown = isHungry ? 4.8 + Math.random() * 6 : 8.5 + Math.random() * 12;
        const vocalCtx = isHungry
          ? 'hungry'
          : dino.eatingTimer > 0
            ? 'eating'
            : dino.isMoving
              ? 'walking'
              : 'idle';
        this.soundEffects.playDinoCall(dino.type, vocalCtx, dino.mesh.position, dino.mesh, {
          distanceToCamera: camDist,
          moveSpeed: currentMoveSpeed,
          maxSpeed: dino.speed,
        });
      }

      // 進食狀態計時與平滑切回 idle
      if (dino.eatingTimer > 0) {
        dino.eatingTimer -= dt;
        if (dino.eatingTimer <= 0) {
          dino.eatingTimer = 0;
          dino.idleTimer = 0.8 + Math.random() * 1.4;
        }
        this.syncDinoAnimation(dino, dt);
        continue;
      }

      if (dino.isMoving) {
        _vec3A.subVectors(dino.targetWorld, dino.mesh.position);
        _vec3A.y = 0;
        const dist = _vec3A.length();

        if (dist < 0.06) {
          dino.mesh.position.x = dino.targetWorld.x;
          dino.mesh.position.z = dino.targetWorld.z;
          dino.gx = dino.targetGx;
          dino.gz = dino.targetGz;
          dino.isMoving = false;
          dino.idleTimer = 1.2 + Math.random() * 2.6;
        } else {
          _vec3A.normalize();
          // 修正轉向與移動朝向偏差：先以最短角度差平滑轉正車頭方向（+Z），對齊後再前進，消除橫移或倒退現象
          const targetAngle = Math.atan2(_vec3A.x, _vec3A.z);
          const diff = Math.atan2(
            Math.sin(targetAngle - dino.mesh.rotation.y),
            Math.cos(targetAngle - dino.mesh.rotation.y)
          );
          const turnRate = dino.mesh.userData.isFlying ? 7.5 : 10.5;
          const turnAlpha = 1 - Math.exp(-turnRate * dt);
          const nextYaw = dino.mesh.rotation.y + diff * turnAlpha;
          dino.mesh.rotation.y = Math.atan2(Math.sin(nextYaw), Math.cos(nextYaw));

          const alignFactor =
            Math.abs(diff) < Math.PI * 0.42 ? Math.max(0.18, Math.cos(diff)) : 0;
          const instantSpeed = dino.speed * speedFactor * alignFactor;
          const step = Math.min(dist, instantSpeed * dt);
          if (step > 0) {
            dino.mesh.position.addScaledVector(_vec3A, step);

            // 隨恐龍移動步頻觸發 3D 空間腳步／振翅／撥水聲（音高與音量隨攝影機距離及即時速度變化）
            if (alignFactor > 0.25) {
              const prevStepPhase = dino.stepPhase ?? 0;
              const strideRate = dino.type === 2 ? 1.55 : dino.type === 6 || dino.type === 12 ? 2.45 : 2.05;
              const nextStepPhase = prevStepPhase + dt * instantSpeed * strideRate;
              dino.stepPhase = nextStepPhase;
              if (Math.floor(nextStepPhase) > Math.floor(prevStepPhase)) {
                this.soundEffects.playDinoFootstep(dino.type, dino.mesh.position, dino.mesh, {
                  distanceToCamera: camDist,
                  moveSpeed: instantSpeed,
                  maxSpeed: dino.speed,
                });
              }
            }
          }
        }
      } else {
        dino.grazeCooldown -= dt;
        if (dino.grazeCooldown <= 0 && !dino.mesh.userData.isFlying) {
          this.triggerDinoEating(dino, 2.0 + Math.random() * 0.9);
          this.syncDinoAnimation(dino, dt);
          continue;
        }

        dino.idleTimer -= dt;
        if (dino.idleTimer <= 0) {
          const dirs = [
            { dx: 1, dz: 0 },
            { dx: -1, dz: 0 },
            { dx: 0, dz: 1 },
            { dx: 0, dz: -1 },
          ];
          const candidates = dirs
            .map((d) => ({ nx: dino.gx + d.dx, nz: dino.gz + d.dz }))
            .filter(({ nx, nz }) => !this.isCellBlockedForDino(nx, nz, dino.type));

          if (candidates.length > 0) {
            const pick = candidates[Math.floor(Math.random() * candidates.length)];
            dino.targetGx = pick.nx;
            dino.targetGz = pick.nz;
            dino.targetWorld = gridToWorld(pick.nx, pick.nz);
            dino.isMoving = true;
          } else {
            dino.idleTimer = 1.4;
          }
        }
      }

      // 統一於狀態轉換結束後同步 GLTF AnimationMixer 與狀態（walking / idle / eating）
      this.syncDinoAnimation(dino, dt);
    }
  },
};

export type DinoSystemMethods = typeof dinoSystemMethods;
