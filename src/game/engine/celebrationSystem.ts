import * as THREE from 'three';

import { HALF_WORLD } from '../config';
import {
  CELEBRATION_BOOST_SECONDS,
  CELEBRATION_CONFIGS,
  CELEBRATION_COOLDOWN_SECONDS,
  CELEBRATION_MIN_VISITORS,
  CELEBRATION_SAT_BONUS,
  CelebrationKind,
  CelebrationSnapshot,
} from '../celebration';
import type { ParkEngine } from '../ParkEngine';

// ---------------------------------------------------------------------------
// 煙火
// ---------------------------------------------------------------------------

const FIREWORK_PALETTES: number[][] = [
  [0xff4d6d, 0xffb3c1],
  [0x4dd2ff, 0xc2f0ff],
  [0xffd23f, 0xfff3b0],
  [0x9b5de5, 0xf15bb5],
  [0x00f5a0, 0xb8ffe8],
  [0xff8c42, 0xffd23f],
  [0x3a86ff, 0xff006e],
];

interface Rocket {
  head: THREE.Mesh;
  trail: THREE.Line;
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
  life: number;
  palette: number[];
  style: BurstStyle;
}

type BurstStyle = 'peony' | 'ring' | 'willow' | 'double';

interface Burst {
  points: THREE.Points;
  vel: Float32Array;
  age: number;
  life: number;
  gravity: number;
  drag: number;
}

interface FireworksFx {
  kind: 'fireworks';
  group: THREE.Group;
  rockets: Rocket[];
  bursts: Burst[];
  nextLaunch: number;
  headGeo: THREE.SphereGeometry;
  headMat: THREE.MeshBasicMaterial;
}

// ---------------------------------------------------------------------------
// 氣球和彩帶
// ---------------------------------------------------------------------------

const BALLOON_COLORS = [0xff4d6d, 0xffd23f, 0x4dd2ff, 0x00c896, 0x9b5de5, 0xff8c42, 0xf15bb5, 0xffffff];
const BALLOON_COUNT = 48;
const STREAMER_COUNT = 180;

interface Balloon {
  pos: THREE.Vector3;
  vy: number;
  phase: number;
  sway: number;
  startAt: number;
  alive: boolean;
}

interface Streamer {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  age: number;
  life: number;
  alive: boolean;
}

interface BalloonsFx {
  kind: 'balloons';
  group: THREE.Group;
  balloons: Balloon[];
  balloonMesh: THREE.InstancedMesh;
  stringMesh: THREE.InstancedMesh;
  streamers: Streamer[];
  streamerMesh: THREE.InstancedMesh;
  nextPop: number;
  popsDone: number;
}

export type CelebrationFx = FireworksFx | BalloonsFx;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

/** 圓形、邊緣柔和的光點貼圖（煙火火花用），整個遊戲共用一張 */
let glowTexture: THREE.CanvasTexture | null = null;
function getGlowTexture(): THREE.CanvasTexture {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

export const celebrationSystemMethods = {
  /** 白天放氣球彩帶，黃昏和晚上放煙火 */
  getCelebrationKind(this: ParkEngine): CelebrationKind {
    const phase = this.getDayPhase(this.dayProgress);
    return phase === 'morning' || phase === 'afternoon' ? 'balloons' : 'fireworks';
  },

  getCelebrationSnapshot(this: ParkEngine): CelebrationSnapshot {
    const kind = this.celebrationActive ?? this.getCelebrationKind();
    return {
      kind,
      crowdReady: this.getVisitorHeadcount() >= CELEBRATION_MIN_VISITORS,
      visitors: this.getVisitorHeadcount(),
      active: this.celebrationActive !== null,
      cooldownLeft: Math.ceil(this.celebrationCooldown),
      cost: CELEBRATION_CONFIGS[kind].cost,
      boostLeft: Math.ceil(this.celebrationBoost),
    };
  },

  /** 加在遊客滿意度上的慶祝加成 */
  getCelebrationSatBonus(this: ParkEngine): number {
    return this.celebrationActive !== null || this.celebrationBoost > 0 ? CELEBRATION_SAT_BONUS : 0;
  },

  startCelebration(this: ParkEngine): boolean {
    if (this.celebrationActive) return false;
    const kind = this.getCelebrationKind();
    const cfg = CELEBRATION_CONFIGS[kind];
    if (this.getVisitorHeadcount() < CELEBRATION_MIN_VISITORS) {
      this.callbacks.onToast(`遊客要有 ${CELEBRATION_MIN_VISITORS} 位以上才能${cfg.button}`, 'warn');
      return false;
    }
    if (this.celebrationCooldown > 0) {
      this.callbacks.onToast(`${cfg.name}還在準備，${Math.ceil(this.celebrationCooldown)} 秒後可以再放`, 'warn');
      return false;
    }
    if (this.money < cfg.cost) {
      this.callbacks.onToast(`資金不足！${cfg.name}要 $${cfg.cost}`, 'error');
      return false;
    }
    this.money -= cfg.cost;
    this.currentFinance.eventCost += cfg.cost;
    this.celebrationActive = kind;
    this.celebrationTime = 0;
    this.celebrationTips = 0;
    this.celebrationCheerTimer = 0.6;
    for (const v of this.visitors) v.excitement = Math.min(100, (v.excitement ?? 50) + 15);

    this.disposeCelebrationFx();
    this.celebrationFx = kind === 'fireworks' ? this.createFireworksFx() : this.createBalloonsFx();
    this.scene.add(this.celebrationFx.group);
    if (kind === 'balloons') this.soundEffects.playPartyHorn();
    this.addDiary('party', `${cfg.icon} 遊客 ${this.getVisitorHeadcount()} 位的時候，園區放了${cfg.name}`);
    this.callbacks.onToast(`${cfg.icon} ${cfg.name}開始了！`, 'success');
    this.recalcMetrics();
    return true;
  },

  updateCelebration(this: ParkEngine, dt: number): void {
    const step = Math.min(dt, 0.05);
    if (this.celebrationCooldown > 0) this.celebrationCooldown = Math.max(0, this.celebrationCooldown - dt);
    if (this.celebrationBoost > 0) {
      this.celebrationBoost = Math.max(0, this.celebrationBoost - dt);
      if (this.celebrationBoost === 0) this.recalcMetrics();
    }
    const kind = this.celebrationActive;
    const fx = this.celebrationFx;
    if (!kind || !fx) return;
    const cfg = CELEBRATION_CONFIGS[kind];
    this.celebrationTime += step;

    // 遊客歡呼、打賞
    this.celebrationCheerTimer -= step;
    if (this.celebrationCheerTimer <= 0 && this.visitors.length > 0 && this.celebrationTime < cfg.duration) {
      this.celebrationCheerTimer = rand(0.7, 1.3);
      const v = this.visitors[Math.floor(Math.random() * this.visitors.length)];
      const tip = Math.round(rand(cfg.tipMin, cfg.tipMax));
      this.money += tip;
      this.currentFinance.shopRevenue += tip;
      this.recordRevenue(tip);
      this.celebrationTips += tip;
      this.spawnPopup(v.mesh.position, cfg.cheers[Math.floor(Math.random() * cfg.cheers.length)], 'shop');
    }

    const finished = fx.kind === 'fireworks' ? this.updateFireworksFx(fx, step) : this.updateBalloonsFx(fx, step);
    if (finished) {
      this.disposeCelebrationFx();
      this.celebrationActive = null;
      this.celebrationCooldown = CELEBRATION_COOLDOWN_SECONDS;
      this.celebrationBoost = CELEBRATION_BOOST_SECONDS;
      this.recalcMetrics();
      this.callbacks.onToast(
        `${cfg.icon} ${cfg.name}結束：遊客打賞 $${this.celebrationTips}，滿意度 +${CELEBRATION_SAT_BONUS} 持續 ${CELEBRATION_BOOST_SECONDS} 秒`,
        'success'
      );
    }
  },

  disposeCelebrationFx(this: ParkEngine): void {
    const fx = this.celebrationFx;
    if (!fx) return;
    this.scene.remove(fx.group);
    fx.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    if (fx.kind === 'fireworks') {
      fx.headGeo.dispose();
      fx.headMat.dispose();
    }
    this.celebrationFx = null;
  },

  /** 取一個畫面上半部的天空點（不管鏡頭怎麼轉，煙火都看得到） */
  pickSkyPoint(this: ParkEngine, minY: number, ndcYMin: number, ndcYMax: number): THREE.Vector3 {
    const ndc = new THREE.Vector3(rand(-0.6, 0.6), rand(ndcYMin, ndcYMax), 0.5).unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    const camDist =
      this.cameraMode === 'first_person' ? rand(24, 34) : this.camera.position.distanceTo(this.controls.target) * rand(0.7, 0.95);
    const p = this.camera.position.clone().addScaledVector(dir, camDist);
    p.x = THREE.MathUtils.clamp(p.x, -HALF_WORLD - 6, HALF_WORLD + 6);
    p.z = THREE.MathUtils.clamp(p.z, -HALF_WORLD - 6, HALF_WORLD + 6);
    p.y = Math.max(minY, Math.min(p.y, 34));
    return p;
  },

  // ------------------------------------------------------------- 煙火
  createFireworksFx(this: ParkEngine): FireworksFx {
    const group = new THREE.Group();
    group.name = 'celebration-fireworks';
    return {
      kind: 'fireworks',
      group,
      rockets: [],
      bursts: [],
      nextLaunch: 0.2,
      headGeo: new THREE.SphereGeometry(0.14, 6, 4),
      headMat: new THREE.MeshBasicMaterial({ color: 0xfff1c2, fog: false }),
    };
  },

  launchRocket(this: ParkEngine, fx: FireworksFx): void {
    const to = this.pickSkyPoint(9, 0.3, 0.8);
    const from = new THREE.Vector3(to.x + rand(-1.5, 1.5), 0.4, to.z + rand(-1.5, 1.5));
    const head = new THREE.Mesh(fx.headGeo, fx.headMat);
    head.position.copy(from);
    const trailGeo = new THREE.BufferGeometry().setFromPoints([from.clone(), from.clone()]);
    const trail = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    fx.group.add(head, trail);
    const styles: BurstStyle[] = ['peony', 'peony', 'ring', 'willow', 'double'];
    fx.rockets.push({
      head,
      trail,
      from,
      to,
      age: 0,
      life: rand(0.85, 1.15),
      palette: FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)],
      style: styles[Math.floor(Math.random() * styles.length)],
    });
    this.soundEffects.playFireworkLaunch();
  },

  explodeRocket(this: ParkEngine, fx: FireworksFx, r: Rocket): void {
    const count = r.style === 'willow' ? 90 : r.style === 'double' ? 130 : 110;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const speed = r.style === 'willow' ? 6.5 : rand(7.5, 9.5);
    // 圓環面向鏡頭，才看得出是圓的（側面看會變成一條線）
    const ringAxis = this.camera.position.clone().sub(r.to).normalize();
    ringAxis.x += rand(-0.3, 0.3);
    ringAxis.y += rand(-0.3, 0.3);
    ringAxis.normalize();
    const ringRef = Math.abs(ringAxis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const ringU = ringRef.cross(ringAxis).normalize();
    const ringV = ringAxis.clone().cross(ringU).normalize();
    for (let i = 0; i < count; i++) {
      pos[i * 3] = r.to.x;
      pos[i * 3 + 1] = r.to.y;
      pos[i * 3 + 2] = r.to.z;
      let dx: number, dy: number, dz: number;
      let sp = speed;
      if (r.style === 'ring') {
        const a = (i / count) * Math.PI * 2;
        dx = Math.cos(a) * ringU.x + Math.sin(a) * ringV.x;
        dy = Math.cos(a) * ringU.y + Math.sin(a) * ringV.y;
        dz = Math.cos(a) * ringU.z + Math.sin(a) * ringV.z;
      } else {
        // 球面上均勻分布
        const u = Math.random() * 2 - 1;
        const th = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(1 - u * u);
        dx = rr * Math.cos(th);
        dy = u;
        dz = rr * Math.sin(th);
        if (r.style === 'double' && i % 2 === 1) sp *= 0.5;
        else sp *= rand(0.85, 1.05);
      }
      vel[i * 3] = dx * sp;
      vel[i * 3 + 1] = dy * sp;
      vel[i * 3 + 2] = dz * sp;
      const hex = r.style === 'willow' ? 0xffc766 : r.palette[r.style === 'double' ? i % 2 : Math.random() < 0.8 ? 0 : 1];
      _c.setHex(hex);
      col[i * 3] = _c.r;
      col[i * 3 + 1] = _c.g;
      col[i * 3 + 2] = _c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: r.style === 'willow' ? 0.85 : 1.05,
      map: getGlowTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
      fog: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    fx.group.add(points);
    fx.bursts.push({
      points,
      vel,
      age: 0,
      life: r.style === 'willow' ? 2.8 : rand(1.7, 2.1),
      gravity: r.style === 'willow' ? 4.2 : 2.6,
      drag: r.style === 'willow' ? 2.2 : 1.7,
    });
    this.soundEffects.playFireworkBurst(this.camera.position.distanceTo(r.to));
  },

  /** 回傳 true 代表整場放完了 */
  updateFireworksFx(this: ParkEngine, fx: FireworksFx, dt: number): boolean {
    const duration = CELEBRATION_CONFIGS.fireworks.duration;
    const launchUntil = duration - 3;
    const t = this.celebrationTime;
    if (t < launchUntil) {
      fx.nextLaunch -= dt;
      if (fx.nextLaunch <= 0) {
        this.launchRocket(fx);
        // 最後幾秒是大結局，一次發很多
        const finale = t > launchUntil - 3;
        if (finale && Math.random() < 0.5) this.launchRocket(fx);
        fx.nextLaunch = finale ? rand(0.18, 0.32) : rand(0.5, 0.95);
      }
    }

    for (let i = fx.rockets.length - 1; i >= 0; i--) {
      const r = fx.rockets[i];
      r.age += dt;
      const k = Math.min(1, r.age / r.life);
      const e = 1 - (1 - k) * (1 - k); // 越飛越慢
      r.head.position.lerpVectors(r.from, r.to, e);
      r.head.position.x += Math.sin(r.age * 18) * 0.05;
      const tailK = Math.max(0, e - 0.12);
      _p.lerpVectors(r.from, r.to, tailK);
      const attr = r.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.setXYZ(0, _p.x, _p.y, _p.z);
      attr.setXYZ(1, r.head.position.x, r.head.position.y, r.head.position.z);
      attr.needsUpdate = true;
      if (k >= 1) {
        fx.group.remove(r.head, r.trail);
        r.trail.geometry.dispose();
        (r.trail.material as THREE.Material).dispose();
        fx.rockets.splice(i, 1);
        this.explodeRocket(fx, r);
      }
    }

    for (let i = fx.bursts.length - 1; i >= 0; i--) {
      const b = fx.bursts[i];
      b.age += dt;
      const attr = b.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const damp = Math.exp(-b.drag * dt);
      for (let j = 0; j < arr.length; j += 3) {
        b.vel[j] *= damp;
        b.vel[j + 1] = b.vel[j + 1] * damp - b.gravity * dt;
        b.vel[j + 2] *= damp;
        arr[j] += b.vel[j] * dt;
        arr[j + 1] += b.vel[j + 1] * dt;
        arr[j + 2] += b.vel[j + 2] * dt;
      }
      attr.needsUpdate = true;
      const k = b.age / b.life;
      const mat = b.points.material as THREE.PointsMaterial;
      // 最後一段閃爍淡出
      mat.opacity = k < 0.6 ? 1 : Math.max(0, (1 - k) / 0.4) * (0.6 + 0.4 * Math.sin(b.age * 40));
      if (k >= 1) {
        fx.group.remove(b.points);
        b.points.geometry.dispose();
        mat.dispose();
        fx.bursts.splice(i, 1);
      }
    }

    return t >= launchUntil && fx.rockets.length === 0 && fx.bursts.length === 0;
  },

  // ------------------------------------------------------------- 氣球和彩帶
  createBalloonsFx(this: ParkEngine): BalloonsFx {
    const group = new THREE.Group();
    group.name = 'celebration-balloons';

    const balloonGeo = new THREE.SphereGeometry(0.42, 14, 10);
    const balloonMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.05 });
    const balloonMesh = new THREE.InstancedMesh(balloonGeo, balloonMat, BALLOON_COUNT);
    const stringGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.3, 3);
    const stringMesh = new THREE.InstancedMesh(stringGeo, new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }), BALLOON_COUNT);
    balloonMesh.frustumCulled = false;
    stringMesh.frustumCulled = false;

    // 氣球從遊客手上和主街上飛起來
    const balloons: Balloon[] = [];
    for (let i = 0; i < BALLOON_COUNT; i++) {
      let x: number;
      let z: number;
      const v = this.visitors.length > 0 && i % 3 !== 2 ? this.visitors[Math.floor(Math.random() * this.visitors.length)] : null;
      if (v) {
        x = v.mesh.position.x + rand(-0.4, 0.4);
        z = v.mesh.position.z + rand(-0.4, 0.4);
      } else {
        x = rand(-2, 2);
        z = rand(-HALF_WORLD + 4, HALF_WORLD - 2);
      }
      balloons.push({
        pos: new THREE.Vector3(x, 1.7, z),
        vy: rand(1.5, 2.6),
        phase: rand(0, Math.PI * 2),
        sway: rand(0.25, 0.6),
        startAt: rand(0, 6),
        alive: true,
      });
      balloonMesh.setColorAt(i, _c.setHex(BALLOON_COLORS[i % BALLOON_COLORS.length]));
      balloonMesh.setMatrixAt(i, HIDDEN);
      stringMesh.setMatrixAt(i, HIDDEN);
    }
    if (balloonMesh.instanceColor) balloonMesh.instanceColor.needsUpdate = true;

    const streamerGeo = new THREE.PlaneGeometry(0.14, 0.62);
    const streamerMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const streamerMesh = new THREE.InstancedMesh(streamerGeo, streamerMat, STREAMER_COUNT);
    streamerMesh.frustumCulled = false;
    const streamers: Streamer[] = [];
    for (let i = 0; i < STREAMER_COUNT; i++) {
      streamers.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        spin: new THREE.Vector3(),
        age: 0,
        life: 0,
        alive: false,
      });
      streamerMesh.setColorAt(i, _c.setHex(BALLOON_COLORS[(i * 5) % BALLOON_COLORS.length]));
      streamerMesh.setMatrixAt(i, HIDDEN);
    }
    if (streamerMesh.instanceColor) streamerMesh.instanceColor.needsUpdate = true;

    group.add(balloonMesh, stringMesh, streamerMesh);
    return { kind: 'balloons', group, balloons, balloonMesh, stringMesh, streamers, streamerMesh, nextPop: 0.3, popsDone: 0 };
  },

  /** 彩帶砲：在天空一個點炸出一團彩帶 */
  popStreamers(this: ParkEngine, fx: BalloonsFx): void {
    const center = this.pickSkyPoint(7, 0.15, 0.55);
    const per = Math.floor(STREAMER_COUNT / 4);
    const start = (fx.popsDone % 4) * per;
    for (let i = start; i < start + per; i++) {
      const s = fx.streamers[i];
      s.alive = true;
      s.age = 0;
      s.life = rand(7, 10);
      s.pos.copy(center);
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(1 - u * u);
      const sp = rand(3.5, 6.5);
      s.vel.set(rr * Math.cos(th) * sp, Math.abs(u) * sp * 0.8 + 1, rr * Math.sin(th) * sp);
      s.rot.set(rand(0, 6), rand(0, 6), rand(0, 6));
      s.spin.set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    }
    fx.popsDone++;
    this.soundEffects.playFireworkBurst(90);
  },

  updateBalloonsFx(this: ParkEngine, fx: BalloonsFx, dt: number): boolean {
    const t = this.celebrationTime;
    const duration = CELEBRATION_CONFIGS.balloons.duration;

    if (fx.popsDone < 4) {
      fx.nextPop -= dt;
      if (fx.nextPop <= 0) {
        this.popStreamers(fx);
        fx.nextPop = rand(2.2, 3.2);
      }
    }

    let anyAlive = false;
    const fp = this.cameraMode === 'first_person';
    for (let i = 0; i < fx.balloons.length; i++) {
      const b = fx.balloons[i];
      if (!b.alive || t < b.startAt) {
        if (b.alive) anyAlive = true;
        continue;
      }
      const age = t - b.startAt;
      b.pos.y += b.vy * dt;
      const swayX = Math.sin(age * 1.3 + b.phase) * b.sway;
      const swayZ = Math.cos(age * 1.1 + b.phase) * b.sway * 0.6;
      if (b.pos.y > 42) {
        b.alive = false;
        fx.balloonMesh.setMatrixAt(i, HIDDEN);
        fx.stringMesh.setMatrixAt(i, HIDDEN);
        continue;
      }
      anyAlive = true;
      // 遊客視角時，太靠近鏡頭的氣球先不畫，免得繩子擋住畫面
      if (fp && Math.hypot(b.pos.x - this.camera.position.x, b.pos.z - this.camera.position.z) < 1.6) {
        fx.balloonMesh.setMatrixAt(i, HIDDEN);
        fx.stringMesh.setMatrixAt(i, HIDDEN);
        continue;
      }
      const grow = Math.min(1, age * 3);
      _p.set(b.pos.x + swayX, b.pos.y, b.pos.z + swayZ);
      _q.setFromEuler(new THREE.Euler(swayZ * 0.15, 0, -swayX * 0.15));
      _s.set(grow, grow * 1.18, grow);
      fx.balloonMesh.setMatrixAt(i, _m.compose(_p, _q, _s));
      _p.y -= 0.42 * 1.18 * grow + 0.62;
      _s.set(grow, grow, grow);
      fx.stringMesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    fx.balloonMesh.instanceMatrix.needsUpdate = true;
    fx.stringMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < fx.streamers.length; i++) {
      const s = fx.streamers[i];
      if (!s.alive) continue;
      s.age += dt;
      // 空氣阻力很大，很快就慢慢飄下來
      const damp = Math.exp(-2.4 * dt);
      s.vel.x *= damp;
      s.vel.z *= damp;
      s.vel.y = Math.max(-1.3, s.vel.y * damp - 3 * dt);
      s.pos.addScaledVector(s.vel, dt);
      s.pos.x += Math.sin(s.age * 3 + i) * 0.4 * dt;
      s.rot.x += s.spin.x * dt;
      s.rot.y += s.spin.y * dt;
      s.rot.z += s.spin.z * dt;
      if (s.age >= s.life || s.pos.y < 0.15) {
        s.alive = false;
        fx.streamerMesh.setMatrixAt(i, HIDDEN);
        continue;
      }
      anyAlive = true;
      const shrink = Math.min(1, (s.life - s.age) / 0.8);
      _q.setFromEuler(s.rot);
      _s.set(shrink, shrink, shrink);
      fx.streamerMesh.setMatrixAt(i, _m.compose(s.pos, _q, _s));
    }
    fx.streamerMesh.instanceMatrix.needsUpdate = true;

    return t >= duration && (!anyAlive || t >= duration + 8);
  },
};

export type CelebrationSystemMethods = typeof celebrationSystemMethods;
