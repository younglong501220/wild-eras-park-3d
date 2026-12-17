// @ts-nocheck
// 萬獸紀元樂園新增的 7 種動物（孟加拉虎、灰狼、無尾熊、環尾狐猴、大紅鶴、尼羅鱷、加州海獅）。
// 沿用 proceduralAnimals.ts 的程式捏製工具，風格與其他動物一致。
// 約定：模型正面朝 +z，地面在 y = 0。
import * as THREE from 'three';

import {
  EYE_AMBER_MAT,
  EYE_PUPIL_MAT,
  NOSE_DARK_MAT,
  REAL_TEX,
  addRealisticEyes,
  createOrganicTorsoGeo,
  getCachedCapsuleGeo,
  makeCurvedTube,
  makeRealisticLegPivot,
  makeRealisticTex,
  makeScaledSphere,
} from './proceduralAnimals';

const TEX = {
  tigerCoat: makeRealisticTex(128, (ctx, s) => {
    ctx.fillStyle = '#e07a1f';
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#1b130c';
    for (let i = 0; i < 9; i++) {
      const x = (i / 9) * s + Math.random() * 4;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 6, s * 0.3, x - 6, s * 0.6, x + 3, s);
      ctx.lineTo(x + 7, s);
      ctx.bezierCurveTo(x + 1, s * 0.6, x + 11, s * 0.3, x + 5, 0);
      ctx.closePath();
      ctx.fill();
    }
  }),
  wolfFur: makeRealisticTex(128, (ctx, s) => {
    ctx.fillStyle = '#8a8d91';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(40, 42, 46, 0.3)' : 'rgba(220, 222, 224, 0.22)';
      ctx.fillRect(Math.random() * s, Math.random() * s, 1.4, 4 + Math.random() * 5);
    }
  }),
  koalaFur: makeRealisticTex(128, (ctx, s) => {
    ctx.fillStyle = '#9ca3a8';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(60,64,70,0.18)';
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  }),
  crocScale: makeRealisticTex(128, (ctx, s) => {
    ctx.fillStyle = '#4b5a2a';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 10) {
      for (let x = (y / 10) % 2 === 0 ? 0 : 6; x < s; x += 12) {
        ctx.fillStyle = 'rgba(30, 38, 16, 0.55)';
        ctx.fillRect(x, y, 10, 8);
        ctx.fillStyle = 'rgba(120, 140, 70, 0.25)';
        ctx.fillRect(x + 2, y + 2, 5, 3);
      }
    }
  }),
};

function animalRoot() {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  return { root, bodyGroup };
}

// 孟加拉虎：獅子的身形，去掉鬃毛，加上虎紋與白色臉頰
export function buildTigerModel() {
  const { root, bodyGroup } = animalRoot();
  const coatMat = new THREE.MeshStandardMaterial({ map: TEX.tigerCoat, color: 0xffffff, roughness: 0.8 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8f1e4, roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b130c, roughness: 0.8 });

  const torso = new THREE.Mesh(
    createOrganicTorsoGeo([[0.0, 0.02], [0.12, 0.25], [0.36, 0.28], [0.6, 0.27], [0.84, 0.3], [0.97, 0.22], [1.0, 0.02]], 1.06, 16),
    coatMat
  );
  torso.position.set(0, 0.58, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const belly = makeScaledSphere(0.21, 0.13, 0.38, whiteMat);
  belly.position.set(0, 0.43, 0);
  bodyGroup.add(belly);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.74, 0.6);
  headGroup.add(makeScaledSphere(0.22, 0.2, 0.22, coatMat, 14, 12));
  [-0.11, 0.11].forEach((cx) => {
    const cheek = makeScaledSphere(0.1, 0.08, 0.09, whiteMat, 10, 8);
    cheek.position.set(cx, -0.07, 0.14);
    headGroup.add(cheek);
  });
  const muzzle = makeScaledSphere(0.11, 0.08, 0.12, whiteMat, 12, 10);
  muzzle.position.set(0, -0.06, 0.19);
  headGroup.add(muzzle);
  const nose = makeScaledSphere(0.05, 0.035, 0.04, NOSE_DARK_MAT, 10, 8);
  nose.position.set(0, -0.02, 0.3);
  headGroup.add(nose);
  addRealisticEyes(headGroup, [[-0.09, 0.05, 0.18], [0.09, 0.05, 0.18]], 0.034, 0.023, EYE_AMBER_MAT);
  [-0.15, 0.15].forEach((ex) => {
    const ear = makeScaledSphere(0.065, 0.07, 0.04, coatMat, 10, 8);
    ear.position.set(ex, 0.17, -0.03);
    headGroup.add(ear);
    const inner = makeScaledSphere(0.035, 0.04, 0.02, whiteMat, 8, 6);
    inner.position.set(ex, 0.17, 0.0);
    headGroup.add(inner);
  });
  bodyGroup.add(headGroup);

  const legs = [
    makeRealisticLegPivot(-0.17, 0.48, 0.32, 0.24, 0.22, 0.1, 0.075, 0.065, coatMat, whiteMat),
    makeRealisticLegPivot(0.17, 0.48, 0.32, 0.24, 0.22, 0.1, 0.075, 0.065, coatMat, whiteMat),
    makeRealisticLegPivot(-0.17, 0.48, -0.34, 0.25, 0.21, 0.105, 0.072, 0.062, coatMat, whiteMat, { upperTilt: -0.1, lowerTilt: 0.1 }),
    makeRealisticLegPivot(0.17, 0.48, -0.34, 0.25, 0.21, 0.105, 0.072, 0.062, coatMat, whiteMat, { upperTilt: -0.1, lowerTilt: 0.1 }),
  ];
  legs.forEach((l) => bodyGroup.add(l));

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.62, -0.5);
  tailPivot.add(
    makeCurvedTube(
      [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.12, -0.24), new THREE.Vector3(0, -0.06, -0.46), new THREE.Vector3(0, 0.08, -0.6)],
      0.038,
      coatMat,
      8,
      12
    )
  );
  const tip = makeScaledSphere(0.045, 0.045, 0.07, darkMat, 8, 6);
  tip.position.set(0, 0.09, -0.62);
  tailPivot.add(tip);
  bodyGroup.add(tailPivot);

  return { root, bodyGroup, legs, extraPart: tailPivot, extraType: 'tail' };
}

// 北美灰狼：修長身形、尖耳長吻與蓬鬆尾巴
export function buildWolfModel() {
  const { root, bodyGroup } = animalRoot();
  const furMat = new THREE.MeshStandardMaterial({ map: TEX.wolfFur, color: 0xffffff, roughness: 0.9 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.9 });

  const torso = new THREE.Mesh(
    createOrganicTorsoGeo([[0.0, 0.02], [0.14, 0.2], [0.4, 0.22], [0.66, 0.24], [0.86, 0.27], [0.97, 0.2], [1.0, 0.02]], 0.92, 16),
    furMat
  );
  torso.position.set(0, 0.6, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const chest = makeScaledSphere(0.17, 0.2, 0.16, lightMat, 12, 10);
  chest.position.set(0, 0.52, 0.34);
  bodyGroup.add(chest);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.8, 0.54);
  headGroup.add(makeScaledSphere(0.17, 0.16, 0.18, furMat, 14, 12));
  const snout = new THREE.Mesh(getCachedCapsuleGeo(0.06, 0.09, 0.2, 12), lightMat);
  snout.rotation.x = Math.PI * 0.52;
  snout.position.set(0, -0.05, 0.18);
  headGroup.add(snout);
  const nose = makeScaledSphere(0.04, 0.03, 0.035, NOSE_DARK_MAT, 10, 8);
  nose.position.set(0, -0.03, 0.31);
  headGroup.add(nose);
  addRealisticEyes(headGroup, [[-0.075, 0.04, 0.13], [0.075, 0.04, 0.13]], 0.026, 0.018, EYE_AMBER_MAT);
  [-0.09, 0.09].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 8), furMat);
    ear.position.set(ex, 0.18, -0.02);
    ear.rotation.z = ex > 0 ? -0.18 : 0.18;
    ear.castShadow = true;
    headGroup.add(ear);
  });
  bodyGroup.add(headGroup);

  const legs = [
    makeRealisticLegPivot(-0.13, 0.5, 0.3, 0.25, 0.24, 0.075, 0.055, 0.045, furMat, lightMat),
    makeRealisticLegPivot(0.13, 0.5, 0.3, 0.25, 0.24, 0.075, 0.055, 0.045, furMat, lightMat),
    makeRealisticLegPivot(-0.13, 0.5, -0.3, 0.26, 0.23, 0.085, 0.055, 0.045, furMat, lightMat, { upperTilt: -0.12, lowerTilt: 0.12 }),
    makeRealisticLegPivot(0.13, 0.5, -0.3, 0.26, 0.23, 0.085, 0.055, 0.045, furMat, lightMat, { upperTilt: -0.12, lowerTilt: 0.12 }),
  ];
  legs.forEach((l) => bodyGroup.add(l));

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.66, -0.44);
  const tail = makeScaledSphere(0.09, 0.09, 0.26, furMat, 12, 10);
  tail.position.set(0, -0.12, -0.2);
  tail.rotation.x = -0.7;
  tailPivot.add(tail);
  const tailTip = makeScaledSphere(0.06, 0.06, 0.08, lightMat, 8, 6);
  tailTip.position.set(0, -0.26, -0.36);
  tailPivot.add(tailTip);
  bodyGroup.add(tailPivot);

  return { root, bodyGroup, legs, extraPart: tailPivot, extraType: 'tail' };
}

// 澳洲無尾熊：圓滾身體、毛茸茸大耳朵與大黑鼻子
export function buildKoalaModel() {
  const { root, bodyGroup } = animalRoot();
  const furMat = new THREE.MeshStandardMaterial({ map: TEX.koalaFur, color: 0xffffff, roughness: 0.92 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f0ec, roughness: 0.92 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x22201f, roughness: 0.4 });

  const body = makeScaledSphere(0.3, 0.34, 0.28, furMat, 16, 12);
  body.position.set(0, 0.42, -0.04);
  bodyGroup.add(body);
  const belly = makeScaledSphere(0.2, 0.24, 0.12, whiteMat, 12, 10);
  belly.position.set(0, 0.4, 0.17);
  bodyGroup.add(belly);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.8, 0.06);
  headGroup.add(makeScaledSphere(0.24, 0.21, 0.21, furMat, 16, 12));
  const nose = makeScaledSphere(0.07, 0.09, 0.06, noseMat, 12, 10);
  nose.position.set(0, -0.03, 0.2);
  headGroup.add(nose);
  addRealisticEyes(headGroup, [[-0.1, 0.04, 0.17], [0.1, 0.04, 0.17]], 0.024, 0.017, EYE_PUPIL_MAT);
  [-0.22, 0.22].forEach((ex) => {
    const ear = makeScaledSphere(0.12, 0.12, 0.05, furMat, 12, 10);
    ear.position.set(ex, 0.12, -0.02);
    headGroup.add(ear);
    const tuft = makeScaledSphere(0.09, 0.09, 0.03, whiteMat, 10, 8);
    tuft.position.set(ex * 1.02, 0.12, 0.02);
    headGroup.add(tuft);
  });
  bodyGroup.add(headGroup);

  const legs = [
    makeRealisticLegPivot(-0.17, 0.3, 0.14, 0.14, 0.12, 0.08, 0.07, 0.06, furMat, noseMat, { footType: 'claws', footZ: 0.04 }),
    makeRealisticLegPivot(0.17, 0.3, 0.14, 0.14, 0.12, 0.08, 0.07, 0.06, furMat, noseMat, { footType: 'claws', footZ: 0.04 }),
    makeRealisticLegPivot(-0.17, 0.3, -0.18, 0.14, 0.12, 0.09, 0.07, 0.06, furMat, noseMat, { footType: 'claws', footZ: 0.04 }),
    makeRealisticLegPivot(0.17, 0.3, -0.18, 0.14, 0.12, 0.09, 0.07, 0.06, furMat, noseMat, { footType: 'claws', footZ: 0.04 }),
  ];
  legs.forEach((l) => bodyGroup.add(l));

  return { root, bodyGroup, legs, extraPart: headGroup, extraType: 'idle' };
}

// 環尾狐猴：灰色身體、白臉黑眼圈與黑白相間的長尾巴
export function buildLemurModel() {
  const { root, bodyGroup } = animalRoot();
  const greyMat = new THREE.MeshStandardMaterial({ color: 0x8f8b88, roughness: 0.88 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.88 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x1c1b1b, roughness: 0.85 });

  const torso = new THREE.Mesh(
    createOrganicTorsoGeo([[0.0, 0.02], [0.15, 0.15], [0.45, 0.17], [0.8, 0.16], [0.97, 0.11], [1.0, 0.02]], 0.62, 14),
    greyMat
  );
  torso.position.set(0, 0.42, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);
  const belly = makeScaledSphere(0.11, 0.08, 0.22, whiteMat, 10, 8);
  belly.position.set(0, 0.33, 0.02);
  bodyGroup.add(belly);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0.36);
  headGroup.add(makeScaledSphere(0.13, 0.12, 0.13, whiteMat, 14, 12));
  const cap = makeScaledSphere(0.12, 0.07, 0.11, greyMat, 12, 10);
  cap.position.set(0, 0.07, -0.02);
  headGroup.add(cap);
  const snout = new THREE.Mesh(getCachedCapsuleGeo(0.035, 0.06, 0.12, 10), blackMat);
  snout.rotation.x = Math.PI * 0.52;
  snout.position.set(0, -0.03, 0.13);
  headGroup.add(snout);
  [-0.055, 0.055].forEach((ex) => {
    const patch = makeScaledSphere(0.045, 0.04, 0.02, blackMat, 10, 8);
    patch.position.set(ex, 0.02, 0.11);
    headGroup.add(patch);
  });
  addRealisticEyes(headGroup, [[-0.055, 0.025, 0.125], [0.055, 0.025, 0.125]], 0.022, 0.016, EYE_AMBER_MAT);
  [-0.09, 0.09].forEach((ex) => {
    const ear = makeScaledSphere(0.035, 0.05, 0.02, whiteMat, 8, 6);
    ear.position.set(ex, 0.1, -0.03);
    headGroup.add(ear);
  });
  bodyGroup.add(headGroup);

  const legs = [
    makeRealisticLegPivot(-0.09, 0.34, 0.2, 0.17, 0.15, 0.05, 0.04, 0.035, greyMat, blackMat),
    makeRealisticLegPivot(0.09, 0.34, 0.2, 0.17, 0.15, 0.05, 0.04, 0.035, greyMat, blackMat),
    makeRealisticLegPivot(-0.09, 0.34, -0.2, 0.18, 0.15, 0.06, 0.045, 0.035, greyMat, blackMat, { upperTilt: -0.16, lowerTilt: 0.16 }),
    makeRealisticLegPivot(0.09, 0.34, -0.2, 0.18, 0.15, 0.06, 0.045, 0.035, greyMat, blackMat, { upperTilt: -0.16, lowerTilt: 0.16 }),
  ];
  legs.forEach((l) => bodyGroup.add(l));

  // 黑白相間、向上捲起的長尾巴
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.44, -0.3);
  const rings = 14;
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const ring = makeScaledSphere(0.045 - t * 0.012, 0.045 - t * 0.012, 0.05, i % 2 === 0 ? blackMat : whiteMat, 10, 8);
    const ang = t * Math.PI * 0.85;
    ring.position.set(0, Math.sin(ang) * 0.5, -Math.sin(ang * 0.6) * 0.42 - t * 0.08);
    tailPivot.add(ring);
  }
  bodyGroup.add(tailPivot);

  return { root, bodyGroup, legs, extraPart: tailPivot, extraType: 'tail' };
}

// 大紅鶴：粉紅身體、S 形長頸、彎嘴與細長雙腿
export function buildFlamingoModel() {
  const { root, bodyGroup } = animalRoot();
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf58aa6, roughness: 0.7 });
  const deepPinkMat = new THREE.MeshStandardMaterial({ color: 0xe25b82, roughness: 0.65 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xe77f98, roughness: 0.6 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.5 });
  const paleMat = new THREE.MeshStandardMaterial({ color: 0xf5e1c8, roughness: 0.6 });

  const body = makeScaledSphere(0.2, 0.17, 0.3, pinkMat, 16, 12);
  body.position.set(0, 0.92, -0.02);
  body.rotation.x = 0.15;
  bodyGroup.add(body);
  const tailFeathers = makeScaledSphere(0.12, 0.08, 0.14, deepPinkMat, 10, 8);
  tailFeathers.position.set(0, 0.96, -0.3);
  tailFeathers.rotation.x = -0.4;
  bodyGroup.add(tailFeathers);

  const wingsGroup = new THREE.Group();
  [-1, 1].forEach((side) => {
    const wing = makeScaledSphere(0.05, 0.13, 0.26, deepPinkMat, 10, 8);
    wing.position.set(side * 0.17, 0.95, -0.05);
    wing.rotation.z = side * 0.15;
    wingsGroup.add(wing);
  });
  bodyGroup.add(wingsGroup);

  const neck = makeCurvedTube(
    [
      new THREE.Vector3(0, 1.0, 0.2),
      new THREE.Vector3(0, 1.22, 0.3),
      new THREE.Vector3(0, 1.36, 0.18),
      new THREE.Vector3(0, 1.52, 0.22),
      new THREE.Vector3(0, 1.62, 0.32),
    ],
    0.045,
    pinkMat,
    8,
    18
  );
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.64, 0.34);
  headGroup.add(makeScaledSphere(0.075, 0.07, 0.085, pinkMat, 12, 10));
  const beak = makeCurvedTube(
    [new THREE.Vector3(0, -0.01, 0.06), new THREE.Vector3(0, -0.02, 0.14), new THREE.Vector3(0, -0.09, 0.19)],
    0.028,
    paleMat,
    8,
    10
  );
  headGroup.add(beak);
  const beakTip = makeScaledSphere(0.026, 0.035, 0.026, blackMat, 8, 6);
  beakTip.position.set(0, -0.11, 0.19);
  headGroup.add(beakTip);
  addRealisticEyes(headGroup, [[-0.05, 0.02, 0.045], [0.05, 0.02, 0.045]], 0.016, 0.011, EYE_AMBER_MAT);
  bodyGroup.add(headGroup);

  const legs = [
    makeRealisticLegPivot(-0.06, 0.82, 0.0, 0.42, 0.38, 0.025, 0.022, 0.018, legMat, legMat, { footType: 'claws', footZ: 0.05, upperTilt: 0.02, lowerTilt: -0.02 }),
    makeRealisticLegPivot(0.06, 0.82, 0.0, 0.42, 0.38, 0.025, 0.022, 0.018, legMat, legMat, { footType: 'claws', footZ: 0.05, upperTilt: 0.02, lowerTilt: -0.02 }),
  ];
  legs.forEach((l) => bodyGroup.add(l));

  return { root, bodyGroup, legs, extraPart: wingsGroup, extraType: 'waddle' };
}

// 尼羅鱷：低矮長身、長吻、鱗甲背脊與粗長尾巴
export function buildCrocodileModel() {
  const { root, bodyGroup } = animalRoot();
  const scaleMat = new THREE.MeshStandardMaterial({ map: TEX.crocScale, color: 0xffffff, roughness: 0.75 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xc9c08a, roughness: 0.85 });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xf6f1df, roughness: 0.5 });

  const torso = new THREE.Mesh(
    createOrganicTorsoGeo([[0.0, 0.04], [0.15, 0.17], [0.45, 0.21], [0.75, 0.2], [0.95, 0.14], [1.0, 0.06]], 0.95, 16),
    scaleMat
  );
  torso.scale.set(1.25, 0.55, 1.0);
  torso.position.set(0, 0.2, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);
  const belly = makeScaledSphere(0.22, 0.05, 0.42, bellyMat, 12, 8);
  belly.position.set(0, 0.12, 0);
  bodyGroup.add(belly);

  // 背部鱗甲
  for (let i = 0; i < 8; i++) {
    [-0.07, 0.07].forEach((sx) => {
      const scute = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 4), scaleMat);
      scute.position.set(sx, 0.31, 0.36 - i * 0.1);
      bodyGroup.add(scute);
    });
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.22, 0.5);
  const skull = makeScaledSphere(0.15, 0.09, 0.14, scaleMat, 12, 10);
  headGroup.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.42), scaleMat);
  jaw.position.set(0, -0.02, 0.3);
  jaw.castShadow = true;
  headGroup.add(jaw);
  for (let i = 0; i < 5; i++) {
    [-0.095, 0.095].forEach((sx) => {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 4), toothMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(sx, -0.06, 0.16 + i * 0.07);
      headGroup.add(tooth);
    });
  }
  [-0.07, 0.07].forEach((ex) => {
    const brow = makeScaledSphere(0.045, 0.04, 0.05, scaleMat, 10, 8);
    brow.position.set(ex, 0.06, 0.06);
    headGroup.add(brow);
  });
  addRealisticEyes(headGroup, [[-0.07, 0.08, 0.09], [0.07, 0.08, 0.09]], 0.022, 0.016, EYE_AMBER_MAT);
  bodyGroup.add(headGroup);

  const legOpts = { footType: 'claws', footZ: 0.06, upperTilt: 0.5, lowerTilt: -0.4 };
  const makeLeg = (x, z) => {
    const leg = makeRealisticLegPivot(x, 0.2, z, 0.1, 0.1, 0.06, 0.05, 0.04, scaleMat, scaleMat, legOpts);
    leg.rotation.z = x > 0 ? -0.6 : 0.6;
    return leg;
  };
  const legs = [makeLeg(-0.24, 0.3), makeLeg(0.24, 0.3), makeLeg(-0.24, -0.28), makeLeg(0.24, -0.28)];
  legs.forEach((l) => bodyGroup.add(l));

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.2, -0.46);
  const segs = 7;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const seg = makeScaledSphere(0.17 * (1 - t * 0.85), 0.09 * (1 - t * 0.6), 0.12, scaleMat, 10, 8);
    seg.position.set(0, -t * 0.08, -i * 0.15);
    tailPivot.add(seg);
  }
  bodyGroup.add(tailPivot);

  return { root, bodyGroup, legs, extraPart: tailPivot, extraType: 'tail' };
}

// 加州海獅：流線身體、昂起的頭與前後鰭
export function buildSeaLionModel() {
  const { root, bodyGroup } = animalRoot();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.35, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x3d2a1d, roughness: 0.4 });

  const torso = new THREE.Mesh(
    createOrganicTorsoGeo([[0.0, 0.03], [0.2, 0.15], [0.5, 0.24], [0.78, 0.25], [0.95, 0.18], [1.0, 0.06]], 1.0, 16),
    skinMat
  );
  torso.position.set(0, 0.34, -0.05);
  torso.rotation.x = -0.35;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.74, 0.38);
  headGroup.add(makeScaledSphere(0.13, 0.12, 0.15, skinMat, 14, 12));
  const snout = makeScaledSphere(0.07, 0.06, 0.09, skinMat, 10, 8);
  snout.position.set(0, -0.03, 0.15);
  headGroup.add(snout);
  const nose = makeScaledSphere(0.035, 0.025, 0.025, NOSE_DARK_MAT, 8, 6);
  nose.position.set(0, -0.01, 0.23);
  headGroup.add(nose);
  addRealisticEyes(headGroup, [[-0.065, 0.04, 0.11], [0.065, 0.04, 0.11]], 0.026, 0.02, EYE_PUPIL_MAT);
  bodyGroup.add(headGroup);

  // 前鰭（擺動用）
  const flippers = new THREE.Group();
  [-1, 1].forEach((side) => {
    const flipper = makeScaledSphere(0.05, 0.03, 0.16, darkMat, 10, 8);
    flipper.position.set(side * 0.22, 0.12, 0.2);
    flipper.rotation.set(0.2, side * 0.6, side * 0.3);
    flippers.add(flipper);
  });
  bodyGroup.add(flippers);
  // 後鰭
  [-1, 1].forEach((side) => {
    const rear = makeScaledSphere(0.06, 0.025, 0.13, darkMat, 10, 8);
    rear.position.set(side * 0.1, 0.04, -0.58);
    rear.rotation.y = side * 0.5;
    bodyGroup.add(rear);
  });

  return { root, bodyGroup, legs: [], extraPart: flippers, extraType: 'flipper' };
}

