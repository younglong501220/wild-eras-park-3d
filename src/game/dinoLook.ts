import * as THREE from 'three';

/**
 * 恐龍寶寶的成長階段與外型
 * - 每個階段長得不一樣：頭的大小、尾巴長短、身上的顏色、剛破殼時頭上的蛋殼
 * - 每一隻恐龍的顏色也會有一點點不同（用牠的編號決定，存檔後也一樣）
 */

export type DinoStageKey = 'hatchling' | 'baby' | 'juvenile' | 'subadult' | 'adult';

export interface DinoStageInfo {
  key: DinoStageKey;
  name: string;
  icon: string;
  /** 從成長度多少開始（0-100） */
  from: number;
  /** 預覽這個階段時用的成長度 */
  preview: number;
  desc: string;
}

export const DINO_STAGES: DinoStageInfo[] = [
  {
    key: 'hatchling',
    name: '剛破殼',
    icon: '🐣',
    from: 0,
    preview: 4,
    desc: '頭上還頂著一片蛋殼，頭和眼睛大大的，尾巴短短的，顏色很淡。',
  },
  {
    key: 'baby',
    name: '寶寶',
    icon: '🍼',
    from: 15,
    preview: 28,
    desc: '蛋殼掉了。頭還是特別大，身體小小的，身上是淺淺的寶寶色。',
  },
  {
    key: 'juvenile',
    name: '小少年',
    icon: '🦎',
    from: 45,
    preview: 60,
    desc: '身體和尾巴拉長，顏色一天比一天深，越來越像大人。',
  },
  {
    key: 'subadult',
    name: '快成年',
    icon: '🦕',
    from: 80,
    preview: 88,
    desc: '和大人一樣大了，但還不能下蛋，也還不能上競技場。',
  },
  {
    key: 'adult',
    name: '成年',
    icon: '🦖',
    from: 100,
    preview: 100,
    desc: '完全長大：可以下蛋，也可以上競技場比賽。',
  },
];

export function getDinoStageIndex(growth: number): number {
  let idx = 0;
  for (let i = 0; i < DINO_STAGES.length; i++) {
    if (growth >= DINO_STAGES[i].from) idx = i;
  }
  return idx;
}

export function getDinoStage(growth: number): DinoStageInfo {
  return DINO_STAGES[getDinoStageIndex(growth)];
}

/** 小恐龍從破殼到成年要幾天（遊戲裡的天，玩家可以在育嬰室調整） */
export const DINO_GROW_DAYS_DEFAULT = 6;
export const DINO_GROW_DAYS_MIN = 6;
export const DINO_GROW_DAYS_MAX = 60;

/** 每秒長多少成長度：前 2/3 的天數長到 80，後 1/3 長到 100 */
export function dinoGrowthPerSecond(growth: number, growDays: number, dayLen: number): number {
  const total = Math.max(1, growDays) * Math.max(1, dayLen);
  return growth < 80 ? 120 / total : 60 / total;
}

/** 餵一次多長多少成長度（大約快半天） */
export function dinoFeedGrowth(growDays: number): number {
  return Math.max(0.5, 50 / Math.max(1, growDays));
}

/** 從現在的成長度長到 target 大約要幾秒（不算餵食） */
export function secondsToGrowth(growth: number, target: number, growDays: number, dayLen: number): number {
  if (growth >= target) return 0;
  const total = Math.max(1, growDays) * Math.max(1, dayLen);
  let sec = 0;
  if (growth < 80) sec += (Math.min(target, 80) - growth) / (120 / total);
  if (target > 80) sec += (target - Math.max(80, growth)) / (60 / total);
  return sec;
}

/** 把遊戲裡的秒數換成「幾天幾小時」（遊戲裡的時間） */
export function formatGameTime(sec: number, dayLen: number): string {
  const hours = (Math.max(0, sec) / Math.max(1, dayLen)) * 24;
  if (hours < 1) return '不到 1 小時';
  if (hours < 24) return `${Math.ceil(hours)} 小時`;
  const d = Math.floor(hours / 24);
  const h = Math.round(hours - d * 24);
  if (h >= 24) return `${d + 1} 天`;
  return h > 0 ? `${d} 天 ${h} 小時` : `${d} 天`;
}

/** 身體大小（成年是 1） */
export function dinoSizeScale(growth: number): number {
  return 0.42 + 0.58 * Math.min(1, Math.max(0, growth) / 80);
}

// ---------------------------------------------------------------------------
// 恐龍蛋的孵化階段
// ---------------------------------------------------------------------------
export interface EggStageInfo {
  name: string;
  icon: string;
  /** 從孵化進度多少開始（0-1） */
  from: number;
  desc: string;
}

export const EGG_STAGES: EggStageInfo[] = [
  { name: '新蛋', icon: '🥚', from: 0, desc: '蛋殼硬硬的，安安靜靜地躺在巢裡。' },
  { name: '寶寶成形', icon: '💗', from: 0.3, desc: '蛋裡的寶寶開始長大，貼近一點聽得到心跳。' },
  { name: '蛋在動', icon: '🌀', from: 0.6, desc: '蛋開始左右搖，蛋殼出現第一道裂縫。' },
  { name: '快破殼', icon: '💥', from: 0.85, desc: '裂縫越來越大，寶寶正在用力敲蛋殼。' },
];

export function getEggStageIndex(progress: number): number {
  let idx = 0;
  for (let i = 0; i < EGG_STAGES.length; i++) {
    if (progress >= EGG_STAGES[i].from) idx = i;
  }
  return idx;
}

// ---------------------------------------------------------------------------
// 3D 外型
// ---------------------------------------------------------------------------
type MatKind = 'skin' | 'pattern';

interface LookMat {
  mat: THREE.MeshStandardMaterial;
  /** 這一隻成年時的顏色（已加上個體差異） */
  adult: THREE.Color;
  kind: MatKind;
}

interface LookState {
  headScaler: THREE.Group | null;
  tailScaler: THREE.Group | null;
  shell: THREE.Object3D | null;
  mats: LookMat[];
  lastGrowth: number;
}

const SKIP_MAT = /eye|iris|pupil|teeth|tooth|claw|hoof|horn|spike|beak|nail|tongue/i;
const PATTERN_MAT = /stripe|spot|ridge|crest|sail|plate|frill|dome|fin|membrane/i;

function mulberry32(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 把某個節點的子物件包進一個可以縮放的群組（動畫仍然控制原本的節點） */
function wrapChildren(node: THREE.Object3D, name: string): THREE.Group {
  const scaler = new THREE.Group();
  scaler.name = name;
  const kids = [...node.children];
  for (const k of kids) scaler.add(k);
  node.add(scaler);
  return scaler;
}

function createShellCap(radius: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const pos = geo.attributes.position;
  // 蛋殼邊緣做成鋸齒狀
  let ring = 0;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i)) < 1e-4) {
      pos.setY(i, ring % 2 === 0 ? -radius * 0.28 : 0);
      ring++;
    }
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0xfff1d6, roughness: 0.55, side: THREE.DoubleSide })
  );
  mesh.castShadow = true;
  mesh.name = 'BabyEggShell';
  return mesh;
}

function initLook(model: THREE.Object3D, seed: number): LookState {
  const rand = mulberry32(seed + 17);
  const skinHue = (rand() - 0.5) * 0.06;
  const skinLight = 1 + (rand() - 0.5) * 0.36;
  const patHue = (rand() - 0.5) * 0.14;
  const patLight = 1 + (rand() - 0.5) * 0.5;

  const mats: LookMat[] = [];
  const cloned = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const swap = (m: THREE.Material): THREE.Material => {
      const std = m as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial || SKIP_MAT.test(std.name || '')) return m;
      let c = cloned.get(m);
      if (!c) {
        c = std.clone();
        cloned.set(m, c);
        const kind: MatKind = PATTERN_MAT.test(std.name || '') ? 'pattern' : 'skin';
        const hsl = { h: 0, s: 0, l: 0 };
        std.color.getHSL(hsl);
        const adult = new THREE.Color().setHSL(
          (hsl.h + (kind === 'pattern' ? patHue : skinHue) + 1) % 1,
          hsl.s,
          Math.min(0.92, hsl.l * (kind === 'pattern' ? patLight : skinLight))
        );
        mats.push({ mat: c, adult, kind });
      }
      return c;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });

  const head = model.getObjectByName('Head');
  const tail = model.getObjectByName('Tail');
  const headScaler = head ? wrapChildren(head, 'BabyHeadScaler') : null;
  const tailScaler = tail ? wrapChildren(tail, 'BabyTailScaler') : null;

  let shell: THREE.Object3D | null = null;
  if (headScaler) {
    model.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(headScaler);
    if (!box.isEmpty()) {
      const size = box.getSize(new THREE.Vector3());
      const top = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
      const ws = headScaler.getWorldScale(new THREE.Vector3());
      const worldR = Math.max(size.x, size.z) * 0.34;
      const localR = worldR / (ws.x || 1);
      top.y -= worldR * 0.32;
      const local = headScaler.worldToLocal(top.clone());
      const cap = createShellCap(localR);
      cap.position.copy(local);
      // 讓蛋殼開口朝下（依照世界座標的上方）
      const q = headScaler.getWorldQuaternion(new THREE.Quaternion()).invert();
      cap.quaternion.copy(q);
      cap.rotateZ(0.25);
      headScaler.add(cap);
      shell = cap;
    }
  }

  const st: LookState = { headScaler, tailScaler, shell, mats, lastGrowth: -1 };
  model.userData.dinoLook = st;
  return st;
}

const _hsl = { h: 0, s: 0, l: 0 };

/**
 * 依照成長度改變恐龍外型（可以重複呼叫，變化很小時會略過）
 * @param model 載入好的 GLTF 模型（SkeletonUtils.clone 出來的那一份）
 * @param seed 這一隻恐龍的編號，用來決定個體差異
 */
export function applyDinoLook(model: THREE.Object3D, growth: number, seed: number): void {
  const st = (model.userData.dinoLook as LookState | undefined) ?? initLook(model, seed);
  const g = Math.max(0, Math.min(100, growth));
  if (st.lastGrowth >= 0 && Math.abs(st.lastGrowth - g) < 0.4) return;
  st.lastGrowth = g;

  // b：1 = 剛破殼，0 = 成長度 80 以上
  const b = 1 - Math.min(1, g / 80);
  if (st.headScaler) st.headScaler.scale.setScalar(1 + 0.7 * b);
  if (st.tailScaler) st.tailScaler.scale.setScalar(1 - 0.35 * b);
  if (st.shell) st.shell.visible = g < DINO_STAGES[1].from;

  for (const m of st.mats) {
    m.adult.getHSL(_hsl);
    const targetL = m.kind === 'pattern' ? 0.6 : 0.5;
    const l = _hsl.l + (Math.max(targetL, _hsl.l) - _hsl.l) * 0.75 * b;
    const s = _hsl.s * (1 - 0.3 * b);
    m.mat.color.setHSL(_hsl.h, s, l);
  }
}

/** 給展示用的模型（createDinosaur 做出來的）設定外型；模型還沒載入完時會先記下來 */
export function setPreviewLook(root: THREE.Object3D, growth: number, seed: number): void {
  root.userData.pendingLook = { growth, seed };
  const model = root.userData.lookModel as THREE.Object3D | undefined;
  if (model) applyDinoLook(model, growth, seed);
}


// ---------------------------------------------------------------------------
// 小恐龍頭上的名牌：讓人一眼看出是哪一種恐龍的寶寶、長到哪個階段
// ---------------------------------------------------------------------------
interface BabyTagState {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  stage: DinoStageKey;
  lastGrowth: number;
}

function drawBabyTag(speciesName: string, stage: DinoStageInfo): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  const r = 30;
  ctx.fillStyle = 'rgba(253, 242, 248, 0.95)';
  ctx.strokeStyle = '#ec4899';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(r + 4, 4);
  ctx.lineTo(252 - r, 4);
  ctx.quadraticCurveTo(252, 4, 252, 4 + r);
  ctx.lineTo(252, 94 - r);
  ctx.quadraticCurveTo(252, 94, 252 - r, 94);
  ctx.lineTo(140, 94);
  ctx.lineTo(128, 108);
  ctx.lineTo(116, 94);
  ctx.lineTo(4 + r, 94);
  ctx.quadraticCurveTo(4, 94, 4, 94 - r);
  ctx.lineTo(4, 4 + r);
  ctx.quadraticCurveTo(4, 4, 4 + r, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#831843';
  ctx.font = 'bold 34px "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
  ctx.fillText(`${stage.icon} ${speciesName}寶寶`, 128, 36, 236);
  ctx.fillStyle = '#be185d';
  ctx.font = 'bold 24px "Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
  ctx.fillText(stage.name, 128, 72, 236);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

/**
 * 更新恐龍寶寶頭上的名牌。成年後名牌拿掉。
 * root 是恐龍整隻的群組（會隨成長縮放），model 是恐龍模型（用來量高度）。
 */
export function updateBabyTag(root: THREE.Object3D, model: THREE.Object3D | undefined, speciesName: string, growth: number): void {
  const st = root.userData.babyTag as BabyTagState | undefined;
  if (growth >= 100) {
    if (st) {
      root.remove(st.sprite);
      st.texture.dispose();
      (st.sprite.material as THREE.SpriteMaterial).dispose();
      root.userData.babyTag = undefined;
    }
    return;
  }
  const stage = getDinoStage(growth);
  let tag = st;
  if (!tag) {
    const texture = drawBabyTag(speciesName, stage);
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 20;
    sprite.center.set(0.5, 0);
    root.add(sprite);
    tag = { sprite, texture, stage: stage.key, lastGrowth: -10 };
    root.userData.babyTag = tag;
  } else if (tag.stage !== stage.key) {
    tag.texture.dispose();
    tag.texture = drawBabyTag(speciesName, stage);
    (tag.sprite.material as THREE.SpriteMaterial).map = tag.texture;
    (tag.sprite.material as THREE.SpriteMaterial).needsUpdate = true;
    tag.stage = stage.key;
  }
  if (Math.abs(tag.lastGrowth - growth) < 1) return;
  tag.lastGrowth = growth;
  // 名牌放在頭頂上方；整隻恐龍會縮放，所以名牌要反過來放大，看起來一樣大
  const s = root.scale.x || 1;
  let top = 2.2;
  if (model) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    if (!box.isEmpty()) top = (box.max.y - root.position.y) / s;
  }
  tag.sprite.position.set(0, top + 0.25 / s, 0);
  tag.sprite.scale.set(1.5 / s, 0.66 / s, 1);
}
