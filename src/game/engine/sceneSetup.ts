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
    this.gridHelper = world.gridHelper;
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

    // 夜空：隨機分布的星星（有大有小、有亮有暗、顏色略有不同、各自閃爍），加一條淡淡的銀河
    const rand = (() => {
      let a = 20261218;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    })();
    const STAR_TINTS = [0xffffff, 0xffffff, 0xe0ecff, 0xcfe0ff, 0xfff4d6, 0xffe2b8, 0xffd0c4];
    const mainCount = 560;
    const bandCount = 320;
    const total = mainCount + bandCount;
    const positions = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const twinkle = new Float32Array(total * 2);
    const rad = 74;
    const tmpColor = new THREE.Color();
    // 銀河：沿著一個傾斜的大圓分布
    const bandNormal = new THREE.Vector3(0.35, 0.55, 0.76).normalize();
    const bandU = new THREE.Vector3(0, 1, 0).cross(bandNormal).normalize();
    const bandV = bandNormal.clone().cross(bandU).normalize();
    const dir = new THREE.Vector3();
    for (let i = 0; i < total; i++) {
      if (i < mainCount) {
        // 均勻分布在天空（只放地平線以上一點）
        const y = 0.04 + rand() * 0.96;
        const ang = rand() * Math.PI * 2;
        const r = Math.sqrt(1 - y * y);
        dir.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      } else {
        let tries = 0;
        do {
          const ang = rand() * Math.PI * 2;
          const off = (rand() + rand() + rand() - 1.5) * 0.16;
          dir.copy(bandU).multiplyScalar(Math.cos(ang)).addScaledVector(bandV, Math.sin(ang)).addScaledVector(bandNormal, off).normalize();
          tries++;
        } while (dir.y < 0.04 && tries < 8);
        if (dir.y < 0.04) dir.y = 0.04 + rand() * 0.3;
        dir.normalize();
      }
      positions[i * 3] = dir.x * rad;
      positions[i * 3 + 1] = dir.y * rad + 4;
      positions[i * 3 + 2] = dir.z * rad;
      const roll = rand();
      const isBand = i >= mainCount;
      sizes[i] = isBand
        ? 1.4 + rand() * 1.2
        : roll < 0.7
          ? 1.9 + rand() * 1.3
          : roll < 0.95
            ? 3.2 + rand() * 1.4
            : 4.8 + rand() * 2.2;
      tmpColor.setHex(STAR_TINTS[Math.floor(rand() * STAR_TINTS.length)]);
      const bright = isBand ? 0.35 + rand() * 0.3 : 0.55 + rand() * 0.45;
      colors[i * 3] = tmpColor.r * bright;
      colors[i * 3 + 1] = tmpColor.g * bright;
      colors[i * 3 + 2] = tmpColor.b * bright;
      twinkle[i * 2] = 0.12 + rand() * 0.45; // 閃爍速度（很慢）
      twinkle[i * 2 + 1] = rand() * Math.PI * 2; // 起始相位
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkle, 2));
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.starMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: `
        attribute float aSize;
        attribute vec2 aTwinkle;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTw;
        void main() {
          vColor = color;
          float tw = 0.7 + 0.3 * sin(uTime * aTwinkle.x + aTwinkle.y);
          tw *= 0.9 + 0.1 * sin(uTime * aTwinkle.x * 1.6 + aTwinkle.y * 1.7);
          vTw = tw;
          gl_PointSize = aSize * uPixelRatio * (0.75 + 0.35 * tw);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vTw;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float core = smoothstep(0.22, 0.0, d);
          float glow = smoothstep(0.5, 0.0, d);
          float a = clamp(core + glow * glow * 0.6, 0.0, 1.0);
          gl_FragColor = vec4(vColor * (0.7 + 0.6 * vTw), a * uOpacity * vTw);
        }
      `,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.starField = new THREE.Points(starGeo, this.starMaterial);
    this.starField.frustumCulled = false;
    const starMat = this.starMaterial;
    this.starField.onBeforeRender = () => {
      starMat.uniforms.uOpacity.value = starMat.opacity;
    };
    // 星空繞著傾斜的軸慢慢轉（像真的北極星方向），不是整片平平地轉
    this.starPivot = new THREE.Group();
    this.starPivot.rotation.set(0.42, 0, 0.18);
    this.starPivot.add(this.starField);
    this.scene.add(this.starPivot);

    // 流星：偶爾劃過天空
    const meteorGeo = new THREE.PlaneGeometry(7, 0.16);
    meteorGeo.translate(-3.5, 0, 0);
    const meteorColors = new Float32Array(meteorGeo.attributes.position.count * 3);
    const mp = meteorGeo.attributes.position;
    for (let i = 0; i < mp.count; i++) {
      const k = 1 + mp.getX(i) / 7; // 頭亮、尾巴淡
      meteorColors[i * 3] = k;
      meteorColors[i * 3 + 1] = k;
      meteorColors[i * 3 + 2] = k;
    }
    meteorGeo.setAttribute('color', new THREE.BufferAttribute(meteorColors, 3));
    this.meteor = new THREE.Mesh(
      meteorGeo,
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      })
    );
    this.meteor.visible = false;
    this.meteor.frustumCulled = false;
    this.scene.add(this.meteor);
  },
  /** 每幀：星星閃爍、星空慢慢轉、偶爾一顆流星 */
  updateStarSky(this: ParkEngine, dt: number): void {
    this.skyTime += dt;
    this.starMaterial.uniforms.uTime.value = this.skyTime;
    this.starPivot.rotation.y += dt * 0.0015;

    const meteorMat = this.meteor.material as THREE.MeshBasicMaterial;
    if (this.meteorLife > 0) {
      this.meteorLife -= dt;
      const t = 1 - this.meteorLife / this.meteorDuration;
      this.meteor.position.addScaledVector(this.meteorVel, dt);
      meteorMat.opacity = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * this.starMaterial.opacity;
      // 面向鏡頭，長邊對著飛行方向
      const zAxis = this.camera.position.clone().sub(this.meteor.position).normalize();
      const xAxis = this.meteorVel.clone().addScaledVector(zAxis, -this.meteorVel.dot(zAxis)).normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis);
      this.meteor.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
      if (this.meteorLife <= 0) {
        this.meteor.visible = false;
        meteorMat.opacity = 0;
      }
      return;
    }
    if (!this.starField.visible || this.starMaterial.opacity < 0.35) return;
    this.meteorTimer -= dt;
    if (this.meteorTimer > 0) return;
    this.meteorTimer = 30 + Math.random() * 45;
    // 在天空高處隨機找一點，往斜下方劃過
    const ang = Math.random() * Math.PI * 2;
    const elev = 0.35 + Math.random() * 0.45;
    const r = 70;
    const start = new THREE.Vector3(
      Math.cos(ang) * Math.cos(elev) * r,
      Math.sin(elev) * r + 4,
      Math.sin(ang) * Math.cos(elev) * r
    );
    const side = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    this.meteorVel.copy(side).multiplyScalar(26 + Math.random() * 14).add(new THREE.Vector3(0, -(9 + Math.random() * 8), 0));
    this.meteor.position.copy(start);
    this.meteorDuration = 0.75 + Math.random() * 0.5;
    this.meteorLife = this.meteorDuration;
    this.meteor.visible = true;
  },
};

export type SceneSetupMethods = typeof sceneSetupMethods;
