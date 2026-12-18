import * as THREE from 'three';
import type { WeatherType } from './types';

/**
 * 白天天空的小風景：偶爾飛過的鳥群和飛機（飛機會拉出一條白色的飛機雲）
 * 全部用程式畫，不需要外部素材。
 */

interface Bird {
  root: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
  offset: THREE.Vector3;
  phase: number;
  flapSpeed: number;
}

interface Flock {
  group: THREE.Group;
  birds: Bird[];
  vel: THREE.Vector3;
  life: number;
  t: number;
}

interface Plane {
  group: THREE.Group;
  vel: THREE.Vector3;
  life: number;
  t: number;
  blink: THREE.Mesh[];
  trail: THREE.Mesh;
  trailMat: THREE.MeshBasicMaterial;
}

const PATH_HALF = 72;

function makeBird(mat: THREE.Material): Bird {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 4), mat);
  body.scale.set(0.8, 0.7, 2.2);
  root.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), mat);
  head.position.set(0, 0.04, 0.24);
  root.add(head);
  const wingGeo = new THREE.BufferGeometry();
  // 一片三角形翅膀（往右伸），左翅膀用鏡像
  wingGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 0, 0.12, 0, 0, -0.12, 0.55, 0, -0.08]), 3)
  );
  wingGeo.computeVertexNormals();
  const wingR = new THREE.Mesh(wingGeo, mat);
  const wingL = new THREE.Mesh(wingGeo, mat);
  wingL.scale.x = -1;
  root.add(wingR, wingL);
  return { root, wingL, wingR, offset: new THREE.Vector3(), phase: 0, flapSpeed: 9 };
}

export class SkyTraffic {
  private scene: THREE.Scene;
  private birdMat: THREE.MeshLambertMaterial;
  private flock: Flock | null = null;
  private plane: Plane | null = null;
  private flockTimer = 12 + Math.random() * 15;
  private planeTimer = 35 + Math.random() * 30;
  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.birdMat = new THREE.MeshLambertMaterial({ color: 0x1f2937, side: THREE.DoubleSide });
    this.mats.push(this.birdMat);
  }

  /** dayProgress：0-1 的一天時間；只在白天（約早上 6 點半到傍晚 7 點）出現 */
  update(dt: number, dayProgress: number, weather: WeatherType): void {
    const isDay = dayProgress > 0.27 && dayProgress < 0.8;
    if (this.flock) this.updateFlock(dt);
    else if (isDay && weather !== 'rainy') {
      this.flockTimer -= dt;
      if (this.flockTimer <= 0) {
        this.flockTimer = 25 + Math.random() * 35;
        this.spawnFlock();
      }
    }
    if (this.plane) this.updatePlane(dt);
    else if (isDay && weather === 'sunny') {
      this.planeTimer -= dt;
      if (this.planeTimer <= 0) {
        this.planeTimer = 70 + Math.random() * 60;
        this.spawnPlane();
      }
    }
  }

  private randomPath(height: number, speed: number): { start: THREE.Vector3; vel: THREE.Vector3; heading: number } {
    const heading = Math.random() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const side = new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar((Math.random() - 0.5) * 36);
    const start = dir.clone().multiplyScalar(-PATH_HALF).add(side);
    start.y = height;
    return { start, vel: dir.multiplyScalar(speed), heading };
  }

  spawnFlock(): void {
    if (this.flock) return;
    const count = 6 + Math.floor(Math.random() * 7);
    const speed = 6.5 + Math.random() * 2.5;
    const { start, vel, heading } = this.randomPath(15 + Math.random() * 9, speed);
    const group = new THREE.Group();
    group.position.copy(start);
    group.rotation.y = heading;
    const birds: Bird[] = [];
    const vShape = Math.random() < 0.6;
    for (let i = 0; i < count; i++) {
      const b = makeBird(this.birdMat);
      if (vShape) {
        const row = Math.ceil(i / 2);
        const sideSign = i % 2 === 0 ? 1 : -1;
        b.offset.set(i === 0 ? 0 : sideSign * row * 0.9, (Math.random() - 0.5) * 0.3, -row * 0.8);
      } else {
        b.offset.set((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 5);
      }
      b.phase = Math.random() * Math.PI * 2;
      b.flapSpeed = 8 + Math.random() * 3;
      const s = 0.9 + Math.random() * 0.3;
      b.root.scale.setScalar(s);
      b.root.position.copy(b.offset);
      group.add(b.root);
      birds.push(b);
      this.geos.push(
        (b.root.children[0] as THREE.Mesh).geometry,
        (b.root.children[1] as THREE.Mesh).geometry,
        (b.root.children[2] as THREE.Mesh).geometry
      );
    }
    this.scene.add(group);
    this.flock = { group, birds, vel, life: (PATH_HALF * 2) / speed, t: 0 };
  }

  private updateFlock(dt: number): void {
    const f = this.flock!;
    f.t += dt;
    f.group.position.addScaledVector(f.vel, dt);
    for (const b of f.birds) {
      // 拍幾下翅膀、滑翔一下，看起來比較自然
      const glide = Math.sin(f.t * 0.7 + b.phase) > 0.55;
      const flap = glide ? 0.12 : Math.sin(f.t * b.flapSpeed + b.phase) * 0.7;
      b.wingR.rotation.z = flap;
      b.wingL.rotation.z = -flap;
      b.root.position.set(
        b.offset.x + Math.sin(f.t * 0.9 + b.phase) * 0.25,
        b.offset.y + Math.sin(f.t * 1.3 + b.phase) * 0.2,
        b.offset.z
      );
    }
    if (f.t >= f.life) {
      this.scene.remove(f.group);
      for (const b of f.birds) {
        for (const c of b.root.children) (c as THREE.Mesh).geometry.dispose();
      }
      this.geos = [];
      this.flock = null;
    }
  }

  spawnPlane(): void {
    if (this.plane) return;
    const speed = 12 + Math.random() * 4;
    const { start, vel, heading } = this.randomPath(30 + Math.random() * 6, speed);
    const group = new THREE.Group();
    group.position.copy(start);
    group.rotation.y = heading;
    const white = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
    const accent = new THREE.MeshLambertMaterial({ color: 0x2563eb });
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 3.6, 10), white);
    fuselage.rotation.x = Math.PI / 2;
    group.add(fuselage);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 6), white);
    nose.position.z = 1.8;
    nose.scale.z = 1.4;
    group.add(nose);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.26, 1.2, 10), accent);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.z = -0.4;
    group.add(stripe);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 0.75), white);
    wing.position.set(0, -0.06, 0.15);
    group.add(wing);
    const tailWing = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.4), white);
    tailWing.position.set(0, 0.05, -1.6);
    group.add(tailWing);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.75, 0.55), accent);
    fin.position.set(0, 0.42, -1.6);
    group.add(fin);
    const blinkRed = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    blinkRed.position.set(-2.1, -0.04, 0.15);
    const blinkGreen = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    blinkGreen.position.set(2.1, -0.04, 0.15);
    group.add(blinkRed, blinkGreen);

    // 飛機雲：機尾後面一條慢慢變淡的白帶
    const trailGeo = new THREE.PlaneGeometry(0.35, 1, 1, 8);
    trailGeo.rotateX(-Math.PI / 2);
    trailGeo.translate(0, 0, -0.5);
    const tp = trailGeo.attributes.position;
    const colors = new Float32Array(tp.count * 3);
    for (let i = 0; i < tp.count; i++) {
      const k = 1 + tp.getZ(i); // 機尾 1，尾端 0
      colors[i * 3] = k;
      colors[i * 3 + 1] = k;
      colors[i * 3 + 2] = k;
    }
    trailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const trail = new THREE.Mesh(trailGeo, trailMat);
    trail.position.set(0, 0, -1.9);
    trail.scale.z = 0.01;
    group.add(trail);

    this.scene.add(group);
    this.plane = { group, vel, life: (PATH_HALF * 2) / speed, t: 0, blink: [blinkRed, blinkGreen], trail, trailMat };
  }

  private updatePlane(dt: number): void {
    const p = this.plane!;
    p.t += dt;
    p.group.position.addScaledVector(p.vel, dt);
    const on = Math.floor(p.t * 1.5) % 2 === 0;
    for (const m of p.blink) m.visible = on;
    p.trail.scale.z = Math.min(26, p.t * 6);
    p.trail.scale.x = 1 + Math.min(2, p.t * 0.12);
    if (p.t >= p.life) {
      this.scene.remove(p.group);
      p.group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
      this.plane = null;
    }
  }

  dispose(): void {
    if (this.flock) this.scene.remove(this.flock.group);
    if (this.plane) this.scene.remove(this.plane.group);
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}
