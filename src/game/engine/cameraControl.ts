import * as THREE from 'three';

import { HALF_WORLD } from '../config';
import { CameraMode } from '../types';
import { worldToGrid } from '../worldBuilder';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B } from './shared';

export const cameraControlMethods = {
  resetCamera(this: ParkEngine): void {
    if (this.cameraMode === 'first_person') {
      this.setCameraMode('overview');
    }
    this.camera.position.copy(this.DEFAULT_CAM_POS);
    this.controls.target.copy(this.DEFAULT_CAM_TARGET);
    this.controls.update();
    this.callbacks.onToast('已重置為斜 45 度俯瞰視角', 'info');
  },
  setCameraMode(this: ParkEngine, mode: CameraMode): void {
    if (this.cameraMode === mode) return;
    if (mode === 'first_person') {
      this.savedOverviewCamPos.copy(this.camera.position);
      this.savedOverviewTarget.copy(this.controls.target);
      this.controls.enabled = false;
      this.hoverIndicator.visible = false;
      this.cameraMode = 'first_person';
      if (this.gridHelper) this.gridHelper.visible = false;
      this.camera.position.set(0, 1.65, HALF_WORLD - 2.5); // 主街靠大門處
      this.fpYaw = 0;
      this.fpPitch = -0.04;
      this.fpWalkPhase = 0;
      this.fpKeys.clear();
      this.updateFirstPersonOrientation();
      this.startPlayerVisit();
    } else {
      this.cameraMode = 'overview';
      if (this.gridHelper) this.gridHelper.visible = true;
      this.fpKeys.clear();
      this.fpDragging = false;
      this.camera.position.copy(this.savedOverviewCamPos);
      this.controls.target.copy(this.savedOverviewTarget);
      this.controls.enabled = true;
      this.controls.update();
      this.callbacks.onToast('已返回俯瞰經營視角', 'info');
    }
    this.emitSnapshot();
  },
  toggleCameraMode(this: ParkEngine): void {
    this.setCameraMode(this.cameraMode === 'overview' ? 'first_person' : 'overview');
  },
  /** 手機上按住方向鍵：當成按住 W、A、S、D。 */
  setFirstPersonHold(this: ParkEngine, key: 'w' | 'a' | 's' | 'd', on: boolean): void {
    if (this.cameraMode !== 'first_person') return;
    if (on) this.fpKeys.add(key);
    else this.fpKeys.delete(key);
  },
  moveFirstPersonStep(this: ParkEngine, forward: number, strafe: number): void {
    if (this.cameraMode !== 'first_person') return;
    this.applyFirstPersonDisplacement(forward * 1.15, strafe * 1.15, 0.16);
  },
  capturePhoto(this: ParkEngine): string | null {
    try {
      this.renderer.render(this.scene, this.camera);
      this.soundEffects.playCameraShutter();
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      this.callbacks.onToast('📸 拍好了！照片放在右下角的相簿', 'success');
      if (this.cameraMode === 'first_person') this.playerTookPhoto();
      return dataUrl;
    } catch {
      this.callbacks.onToast('拍照失敗，無法擷取畫面', 'error');
      return null;
    }
  },
  updateFirstPersonOrientation(this: ParkEngine): void {
    const dirX = -Math.sin(this.fpYaw) * Math.cos(this.fpPitch);
    const dirY = Math.sin(this.fpPitch);
    const dirZ = -Math.cos(this.fpYaw) * Math.cos(this.fpPitch);
    this.camera.lookAt(
      this.camera.position.x + dirX * 5,
      this.camera.position.y + dirY * 5,
      this.camera.position.z + dirZ * 5
    );
  },
  isPositionWalkableInFirstPerson(this: ParkEngine, wx: number, wz: number): boolean {
    const edge = HALF_WORLD - 0.7;
    if (wx < -edge || wx > edge || wz < -edge || wz > HALF_WORLD + 1.6) return false;
    const g = worldToGrid(wx, wz);
    if (!g) return wz >= edge && wz <= HALF_WORLD + 1.6 && Math.abs(wx) <= 2.4;
    if (!this.isCellOwned(g.gx, g.gz)) return false;
    const cell = this.grid[g.gx]?.[g.gz];
    if (!cell) return true;
    // 不可直接穿過高壓圍欄或非水波展區實體建築
    return false;
  },
  applyFirstPersonDisplacement(this: ParkEngine, forwardAmt: number, strafeAmt: number, dt: number): void {
    if (Math.abs(forwardAmt) < 0.001 && Math.abs(strafeAmt) < 0.001) return;

    const fwdX = -Math.sin(this.fpYaw);
    const fwdZ = -Math.cos(this.fpYaw);
    const rightX = Math.cos(this.fpYaw);
    const rightZ = -Math.sin(this.fpYaw);

    let dx = fwdX * forwardAmt + rightX * strafeAmt;
    let dz = fwdZ * forwardAmt + rightZ * strafeAmt;
    const mag = Math.hypot(dx, dz);
    if (mag > 1) {
      dx /= mag;
      dz /= mag;
    }

    const speed = 5.4;
    const stepX = dx * speed * dt;
    const stepZ = dz * speed * dt;

    const nextX = this.camera.position.x + stepX;
    const nextZ = this.camera.position.z + stepZ;

    let moved = false;
    if (this.isPositionWalkableInFirstPerson(nextX, this.camera.position.z)) {
      this.camera.position.x = nextX;
      moved = true;
    }
    if (this.isPositionWalkableInFirstPerson(this.camera.position.x, nextZ)) {
      this.camera.position.z = nextZ;
      moved = true;
    }

    if (moved) {
      this.fpWalkPhase += dt * 10.5;
      this.camera.position.y = 1.65 + Math.sin(this.fpWalkPhase) * 0.032;
    }
  },
  updateFirstPersonCamera(this: ParkEngine, dt: number): void {
    let fwd = 0;
    let strafe = 0;
    if (this.fpKeys.has('w') || this.fpKeys.has('arrowup')) fwd += 1;
    if (this.fpKeys.has('s') || this.fpKeys.has('arrowdown')) fwd -= 1;
    if (this.fpKeys.has('d') || this.fpKeys.has('arrowright')) strafe += 1;
    if (this.fpKeys.has('a') || this.fpKeys.has('arrowleft')) strafe -= 1;

    if (fwd !== 0 || strafe !== 0) {
      this.applyFirstPersonDisplacement(fwd, strafe, dt);
    } else {
      this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, 1.65, dt * 8);
    }

    this.updateFirstPersonOrientation();
  },
};

export type CameraControlMethods = typeof cameraControlMethods;
