import * as THREE from 'three';

import { GRID_SIZE } from '../config';
import { createFacilityMesh as buildFacilityMesh } from '../propFactory';
import { FacilityKey } from '../types';
import { buildWorldEnvironment, gridToWorld } from '../worldBuilder';

import type { ParkEngine } from '../ParkEngine';
import { _vec3A, _vec3B } from './shared';

const _fountainMat = new THREE.Matrix4();

export const sceneSetupMethods = {
  loadSceneEnvironment(this: ParkEngine): void {
    const maxAnisotropy = this.isSoftwareGl
      ? 1
      : this.renderer.capabilities.getMaxAnisotropy();
    const world = buildWorldEnvironment(this.scene, maxAnisotropy);
    this.grassTileMeshes = world.grassTileMeshes;
    this.oceanMesh = world.oceanMesh;
    this.gateSignage = world.gateSignage;
    this.gateSignage.updateSignage(this.parkName, this.ticketPrice);
    // 依擁有的土地上色草皮、立告示牌
    this.refreshLandVisuals();
    // 預先於恐龍區建立示範水波展區
    this.seedStarterWaveExhibit();
  },
  createFacilityMesh(this: ParkEngine, key: FacilityKey, gx: number, gz: number): THREE.Group {
    const mesh = buildFacilityMesh(key);
    mesh.position.copy(gridToWorld(gx, gz));
    mesh.userData.isFacility = true;
    mesh.userData.facilityKey = key;
    mesh.userData.gx = gx;
    mesh.userData.gz = gz;
    mesh.userData.blocksDinos = key !== 'waveexhibit';
    mesh.userData.blocksVisitors = true;
    mesh.traverse((child) => {
      child.userData.cellCoords = { gx, gz };
    });
    return mesh;
  },
  seedStarterWaveExhibit(this: ParkEngine): void {
    const starterCoords: [number, number][] = [
      [19, 9],
      [19, 10],
    ];
    for (const [gx, gz] of starterCoords) {
      if (this.grid[gx]?.[gz] === null) {
        const mesh = this.createFacilityMesh('waveexhibit', gx, gz);
        this.scene.add(mesh);
        this.grid[gx][gz] = { type: 'facility', facilityKey: 'waveexhibit', mesh, gx, gz };
        this.wavePools.push(mesh);
      }
    }
  },
  /** 摩天輪轉動、噴泉噴水 */
  updateFacilityAnimations(this: ParkEngine, dt: number): void {
    this.facilityAnimTime += dt;
    const t = this.facilityAnimTime;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gz = 0; gz < GRID_SIZE; gz++) {
        const c = this.grid[gx][gz];
        if (!c || c.type !== 'facility' || !c.mesh) continue;
        const ud = c.mesh.userData;
        const wheel = ud.spinner as THREE.Object3D | undefined;
        if (wheel) {
          wheel.rotation.z -= dt * 0.35;
          for (const cabin of ud.cabins as THREE.Object3D[]) {
            cabin.rotation.z = -wheel.rotation.z;
            // 車廂輕輕晃
            cabin.rotation.z += Math.sin(t * 1.6 + cabin.id) * 0.05;
          }
        }
        const drops = ud.fountainDrops as THREE.InstancedMesh | undefined;
        if (drops) {
          const jet = ud.fountainJet as THREE.Mesh;
          jet.scale.y = 0.85 + Math.sin(t * 3.1) * 0.18;
          jet.position.y = 1.23 + jet.scale.y * 0.3;
          let i = 0;
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + 0.2;
            for (let j = 0; j < 7; j++) {
              const p = (t * 0.75 + j / 7 + k * 0.031) % 1;
              const r = 0.08 + p * 0.62;
              _fountainMat.makeTranslation(Math.cos(a) * r, 1.22 + 0.9 * p - 1.84 * p * p, Math.sin(a) * r);
              drops.setMatrixAt(i++, _fountainMat);
            }
          }
          drops.instanceMatrix.needsUpdate = true;
        }
      }
    }
  },
  updateWaterWaves(this: ParkEngine, dt: number): void {
    this.waveTime += dt;

    // 1. 島嶼周圍海面波浪起伏
    const oceanPos = this.oceanMesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < oceanPos.count; i++) {
      const x = oceanPos.getX(i);
      const y = oceanPos.getY(i);
      const z =
        Math.sin(x * 0.12 + this.waveTime * 1.45) * 0.18 +
        Math.cos(y * 0.14 - this.waveTime * 1.15) * 0.14;
      oceanPos.setZ(i, z);
    }
    oceanPos.needsUpdate = true;
    this.oceanMesh.geometry.computeVertexNormals();

    // 2. 園內各「水波展區」動態波浪與擴散水波紋
    for (const pool of this.wavePools) {
      const waveMesh = pool.userData.waveMesh as THREE.Mesh | undefined;
      if (waveMesh) {
        const wPos = waveMesh.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < wPos.count; i++) {
          const x = wPos.getX(i);
          const z = wPos.getZ(i);
          const wy =
            Math.sin(x * 4.2 + this.waveTime * 3.4) * 0.032 +
            Math.cos(z * 4.5 - this.waveTime * 2.8) * 0.026;
          wPos.setY(i, wy);
        }
        wPos.needsUpdate = true;
        waveMesh.geometry.computeVertexNormals();
      }

      const rings = pool.userData.rippleRings as THREE.Mesh[] | undefined;
      if (rings) {
        for (const ring of rings) {
          const off = (ring.userData.phaseOffset as number) || 0;
          const phase = ((this.waveTime * 0.65 + off) % 1 + 1) % 1;
          const scale = 0.55 + phase * 2.05;
          ring.scale.set(scale, scale, 1);
          const mat = ring.material as THREE.MeshBasicMaterial;
          mat.opacity = (1 - phase) * 0.65;
        }
      }
    }
  },
  // ===========================================================================
  // Day-Night Cycle & Celestial Sky (Rotating Moon, Sky & AmbientLight)
  // ===========================================================================
  buildCelestialSky(this: ParkEngine): void {
    // Procedural cratered Moon CanvasTexture
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 256, 128);

    // Maria patches & craters so moon rotation is clearly visible
    const craters = [
      { x: 48, y: 42, r: 22, c: 'rgba(148, 163, 184, 0.55)' },
      { x: 118, y: 58, r: 28, c: 'rgba(100, 116, 139, 0.50)' },
      { x: 192, y: 38, r: 19, c: 'rgba(148, 163, 184, 0.55)' },
      { x: 76, y: 88, r: 15, c: 'rgba(100, 116, 139, 0.45)' },
      { x: 164, y: 84, r: 24, c: 'rgba(148, 163, 184, 0.52)' },
      { x: 228, y: 74, r: 14, c: 'rgba(100, 116, 139, 0.48)' },
    ];
    for (const cr of craters) {
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, cr.r, 0, Math.PI * 2);
      ctx.fillStyle = cr.c;
      ctx.fill();
    }
    for (let i = 0; i < 40; i++) {
      const cx = (i * 59 + 17) % 256;
      const cy = (i * 37 + 13) % 128;
      const rr = 2 + (i % 5);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(71, 85, 105, 0.4)' : 'rgba(248, 250, 252, 0.45)';
      ctx.fill();
    }

    this.moonTexture = new THREE.CanvasTexture(canvas);
    this.moonTexture.colorSpace = THREE.SRGBColorSpace;

    this.moonGroup = new THREE.Group();
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 24, 18),
      new THREE.MeshStandardMaterial({
        map: this.moonTexture,
        emissive: 0xcbd5e1,
        emissiveIntensity: 0.42,
        roughness: 0.85,
        metalness: 0.05,
        fog: false,
      })
    );
    this.moonMesh.rotation.z = 0.22;
    this.moonGroup.add(this.moonMesh);

    const moonHalo = new THREE.Mesh(
      new THREE.SphereGeometry(4.3, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        fog: false,
      })
    );
    this.moonGroup.add(moonHalo);
    this.scene.add(this.moonGroup);

    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        fog: false,
      })
    );
    this.scene.add(this.sunMesh);

    // Night starfield dome
    const starCount = 220;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = ((i * 137.5) % 360) * (Math.PI / 180);
      const phi = Math.acos(0.18 + ((i * 29) % 80) / 100);
      const rad = 74;
      positions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = rad * Math.cos(phi) + 4;
      positions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starMaterial = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.85,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.starField = new THREE.Points(starGeo, this.starMaterial);
    this.scene.add(this.starField);
  },
};

export type SceneSetupMethods = typeof sceneSetupMethods;
