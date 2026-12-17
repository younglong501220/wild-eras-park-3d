// @ts-nocheck
// 動物立體模型：移植自 real-zoo-kingdom-3d 的程式捏製模型（同一位作者的原創作品），改成模組並更新到 three 0.187。
import * as THREE from 'three';

const maxAniso = 4;
      const contactShadowTexture = (() => {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
        g.addColorStop(0, 'rgba(15, 23, 30, 0.42)');
        g.addColorStop(1, 'rgba(15, 23, 30, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(c);
      })();

      function createContactShadow(radius = 0.55) {
        const mat = new THREE.MeshBasicMaterial({
          map: contactShadowTexture,
          transparent: true,
          depthWrite: false,
          opacity: 0.78
        });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
        m.rotation.x = -Math.PI / 2;
        m.position.y = 0.015;
        return m;
      }

      // ==========================================
      // 8.5 仿真動物與人物程序化解剖幾何與毛皮貼圖庫
      // ==========================================
      const _geomCache = new Map();

      function getCachedCapsuleGeo(rTop, rBot, len, segs = 12) {
        const key = `cap_${rTop.toFixed(3)}_${rBot.toFixed(3)}_${len.toFixed(3)}_${segs}`;
        if (_geomCache.has(key)) return _geomCache.get(key);
        const pts = [];
        const half = Math.max(0.01, len * 0.5);
        const steps = 5;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * (Math.PI * 0.5);
          pts.push(new THREE.Vector2(Math.sin(a) * rBot, -half - Math.cos(a) * rBot * 0.85));
        }
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * (Math.PI * 0.5);
          pts.push(new THREE.Vector2(Math.cos(a) * rTop, half + Math.sin(a) * rTop * 0.85));
        }
        const geo = new THREE.LatheGeometry(pts, segs);
        geo.computeVertexNormals();
        _geomCache.set(key, geo);
        return geo;
      }

      function getCachedSphereGeo(segsW = 14, segsH = 11) {
        const key = `sph_${segsW}_${segsH}`;
        if (_geomCache.has(key)) return _geomCache.get(key);
        const geo = new THREE.SphereGeometry(1, segsW, segsH);
        _geomCache.set(key, geo);
        return geo;
      }

      function createOrganicTorsoGeo(profile, length, radialSegs = 16) {
        // profile: array of [t (0..1 tail->chest), radius]
        const pts = profile.map(([t, r]) => new THREE.Vector2(Math.max(0.0001, r), (t - 0.5) * length));
        const geo = new THREE.LatheGeometry(pts, radialSegs);
        geo.rotateX(Math.PI / 2);
        geo.computeVertexNormals();
        return geo;
      }

      function makeScaledSphere(rx, ry, rz, mat, segsW = 14, segsH = 11) {
        const m = new THREE.Mesh(getCachedSphereGeo(segsW, segsH), mat);
        m.scale.set(rx, ry, rz);
        m.castShadow = true;
        return m;
      }

      function makeRealisticTex(size, drawFn) {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        drawFn(ctx, size);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
      }

      const REAL_TEX = {
        lionFur: makeRealisticTex(128, (ctx, s) => {
          ctx.fillStyle = '#d99b38';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 650; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(166, 108, 30, 0.24)' : 'rgba(246, 206, 118, 0.2)';
            const x = Math.random() * s;
            const y = Math.random() * s;
            ctx.fillRect(x, y, 1.5, 5 + Math.random() * 5);
          }
        }),
        lionMane: makeRealisticTex(128, (ctx, s) => {
          ctx.fillStyle = '#5c3118';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 800; i++) {
            ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 20, 9, 0.35)' : 'rgba(148, 86, 38, 0.28)';
            const x = Math.random() * s;
            const y = Math.random() * s;
            ctx.fillRect(x, y, 2, 7 + Math.random() * 7);
          }
        }),
        giraffeCoat: makeRealisticTex(128, (ctx, s) => {
          ctx.fillStyle = '#f5dfb2';
          ctx.fillRect(0, 0, s, s);
          const spots = [
            [18, 18, 16], [58, 16, 18], [102, 22, 15],
            [36, 54, 19], [84, 52, 17], [116, 60, 14],
            [14, 92, 17], [56, 94, 18], [100, 96, 16],
            [32, 120, 14], [78, 122, 15]
          ];
          spots.forEach(([x, y, r]) => {
            ctx.fillStyle = '#8b4a1e';
            ctx.beginPath();
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * Math.PI * 2 + (x % 3) * 0.2;
              const rr = r * (0.78 + ((k + x) % 3) * 0.12);
              const px = x + Math.cos(a) * rr;
              const py = y + Math.sin(a) * rr;
              if (k === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.fill();
          });
        }),
        zebraCoat: makeRealisticTex(128, (ctx, s) => {
          ctx.fillStyle = '#f3f1eb';
          ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = '#1f2328';
          for (let x = 0; x < s; x += 16) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.bezierCurveTo(x + 6, s * 0.33, x - 5, s * 0.66, x + 2, s);
            ctx.lineTo(x + 9, s);
            ctx.bezierCurveTo(x + 2, s * 0.66, x + 13, s * 0.33, x + 7, 0);
            ctx.closePath();
            ctx.fill();
          }
        }),
        elephantSkin: makeRealisticTex(128, (ctx, s) => {
          ctx.fillStyle = '#7d848c';
          ctx.fillRect(0, 0, s, s);
          for (let y = 3; y < s; y += 6) {
            ctx.strokeStyle = y % 12 === 3 ? 'rgba(55, 60, 68, 0.32)' : 'rgba(165, 172, 180, 0.22)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.bezierCurveTo(s * 0.3, y + 2, s * 0.7, y - 2, s, y + 1);
            ctx.stroke();
          }
        }),
        camelFur: makeRealisticTex(128, (ctx, s) => {
          ctx.fillStyle = '#cfa063';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 600; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(160, 112, 54, 0.22)' : 'rgba(232, 194, 138, 0.22)';
            ctx.fillRect(Math.random() * s, Math.random() * s, 2.5, 3);
          }
        }),
        polarFur: makeRealisticTex(128, (ctx, s) => {
          ctx.fillStyle = '#f4f5f0';
          ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 550; i++) {
            ctx.fillStyle = i % 2 === 0 ? 'rgba(216, 224, 232, 0.35)' : 'rgba(255, 255, 255, 0.45)';
            ctx.fillRect(Math.random() * s, Math.random() * s, 1.5, 4);
          }
        }),
        trexScale: makeRealisticTex(128, (ctx, s) => {
          ctx.fillStyle = '#475e38';
          ctx.fillRect(0, 0, s, s);
          for (let y = 0; y < s; y += 8) {
            for (let x = 0; x < s; x += 8) {
              const offset = (y / 8) % 2 === 0 ? 0 : 4;
              ctx.fillStyle = (x + y) % 16 === 0 ? '#364a2a' : '#587246';
              ctx.beginPath();
              ctx.arc(x + offset, y, 3.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }),
        peacockFeather: (() => {
          const tex = makeRealisticTex(128, (ctx, s) => {
            ctx.clearRect(0, 0, s, s);
            // Feather barbs gradient
            const grad = ctx.createLinearGradient(0, s, 0, 0);
            grad.addColorStop(0, '#0a7a63');
            grad.addColorStop(0.65, '#10b981');
            grad.addColorStop(1, '#34d399');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(s * 0.5, s);
            ctx.quadraticCurveTo(s * 0.08, s * 0.42, s * 0.5, s * 0.04);
            ctx.quadraticCurveTo(s * 0.92, s * 0.42, s * 0.5, s);
            ctx.fill();
            // Golden fringe
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.ellipse(s * 0.5, s * 0.28, 22, 24, 0, 0, Math.PI * 2);
            ctx.stroke();
            // Emerald ring
            ctx.fillStyle = '#059669';
            ctx.beginPath();
            ctx.ellipse(s * 0.5, s * 0.28, 19, 21, 0, 0, Math.PI * 2);
            ctx.fill();
            // Iridescent turquoise ring
            ctx.fillStyle = '#06b6d4';
            ctx.beginPath();
            ctx.ellipse(s * 0.5, s * 0.28, 13, 15, 0, 0, Math.PI * 2);
            ctx.fill();
            // Deep royal sapphire core
            ctx.fillStyle = '#1e3a8a';
            ctx.beginPath();
            ctx.ellipse(s * 0.5, s * 0.29, 7.5, 9, 0, 0, Math.PI * 2);
            ctx.fill();
          });
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          return tex;
        })()
      };

      const EYE_SCLERA_MAT = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
      const EYE_PUPIL_MAT = new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.1, metalness: 0.1 });
      const EYE_AMBER_MAT = new THREE.MeshStandardMaterial({ color: 0xc87d1a, roughness: 0.18 });
      const NOSE_DARK_MAT = new THREE.MeshStandardMaterial({ color: 0x1f1918, roughness: 0.35 });

      function addRealisticEyes(parent, eyeOffsets, rSclera, rIris, irisMat = EYE_PUPIL_MAT) {
        eyeOffsets.forEach(([ex, ey, ez]) => {
          const sclera = makeScaledSphere(rSclera, rSclera * 0.92, rSclera * 0.85, EYE_SCLERA_MAT, 10, 8);
          sclera.position.set(ex, ey, ez);
          sclera.castShadow = false;
          parent.add(sclera);

          const iris = makeScaledSphere(rIris, rIris, rIris * 0.75, irisMat, 10, 8);
          iris.position.set(ex + Math.sign(ex) * rSclera * 0.28, ey, ez + rSclera * 0.56);
          iris.castShadow = false;
          parent.add(iris);

          if (irisMat !== EYE_PUPIL_MAT) {
            const pupil = makeScaledSphere(rIris * 0.56, rIris * 0.75, rIris * 0.55, EYE_PUPIL_MAT, 8, 6);
            pupil.position.set(ex + Math.sign(ex) * rSclera * 0.34, ey, ez + rSclera * 0.78);
            pupil.castShadow = false;
            parent.add(pupil);
          }
        });
      }

      function makeRealisticLegPivot(lx, ly, lz, upperLen, lowerLen, rHip, rKnee, rAnkle, upperMat, footMat, opts = {}) {
        const pivot = new THREE.Group();
        pivot.position.set(lx, ly, lz);

        const upper = new THREE.Mesh(getCachedCapsuleGeo(rHip, rKnee, upperLen, 10), upperMat);
        upper.position.y = -upperLen * 0.5;
        upper.rotation.x = opts.upperTilt || 0.08;
        upper.castShadow = true;
        pivot.add(upper);

        const kneeZ = Math.sin(upper.rotation.x) * upperLen * 0.45;
        const knee = makeScaledSphere(rKnee * 1.04, rKnee * 1.04, rKnee * 1.04, upperMat, 8, 8);
        knee.position.set(0, -upperLen * 0.96, -kneeZ);
        pivot.add(knee);

        const lowerMat = opts.lowerMat || upperMat;
        const lower = new THREE.Mesh(getCachedCapsuleGeo(rKnee * 0.92, rAnkle, lowerLen, 10), lowerMat);
        lower.position.set(0, -upperLen - lowerLen * 0.42, -kneeZ);
        lower.rotation.x = opts.lowerTilt || -0.06;
        lower.castShadow = true;
        pivot.add(lower);

        const footY = -ly + (opts.footHeight || 0.045);
        const footZ = opts.footZ || 0.03;
        if (opts.footType === 'hoof') {
          const hoof = new THREE.Mesh(
            new THREE.CylinderGeometry(rAnkle * 1.05, rAnkle * 1.32, 0.09, 10),
            footMat
          );
          hoof.position.set(0, footY, footZ * 0.5);
          hoof.castShadow = true;
          pivot.add(hoof);
        } else if (opts.footType === 'claws') {
          const pad = makeScaledSphere(rAnkle * 1.35, 0.05, rAnkle * 1.8, footMat, 10, 8);
          pad.position.set(0, footY, footZ);
          pivot.add(pad);
          [-0.06, 0, 0.06].forEach((cx, idx) => {
            const toe = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 6), footMat);
            toe.rotation.x = Math.PI * 0.48;
            toe.position.set(cx, footY - 0.01, footZ + 0.11 + (idx === 1 ? 0.02 : 0));
            pivot.add(toe);
          });
        } else {
          const paw = makeScaledSphere(rAnkle * 1.35, 0.055, rAnkle * 1.75, footMat, 10, 8);
          paw.position.set(0, footY, footZ);
          pivot.add(paw);
        }

        return pivot;
      }

      function makeCurvedTube(points, radius, mat, radialSegs = 8, tubularSegs = 12) {
        const curve = new THREE.CatmullRomCurve3(points);
        const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        return mesh;
      }

      function buildLionModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const furMat = new THREE.MeshStandardMaterial({ map: REAL_TEX.lionFur, color: 0xf4c97a, roughness: 0.82 });
        const creamMat = new THREE.MeshStandardMaterial({ color: 0xf6deb0, roughness: 0.85 });
        const maneDark = new THREE.MeshStandardMaterial({ map: REAL_TEX.lionMane, color: 0x6f3e1e, roughness: 0.94 });
        const maneMid = new THREE.MeshStandardMaterial({ map: REAL_TEX.lionMane, color: 0x915429, roughness: 0.9 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.12, 0.25], [0.35, 0.27], [0.58, 0.25], [0.82, 0.31], [0.96, 0.24], [1.0, 0.02]
        ], 0.98, 16);
        const torso = new THREE.Mesh(torsoGeo, furMat);
        torso.scale.set(0.92, 1.02, 1.0);
        torso.position.set(0, 0.58, 0);
        torso.castShadow = true;
        bodyGroup.add(torso);

        const belly = makeScaledSphere(0.22, 0.14, 0.34, creamMat);
        belly.position.set(0, 0.42, -0.02);
        bodyGroup.add(belly);

        // 層次感立體鬃毛圍領
        const maneGroup = new THREE.Group();
        maneGroup.position.set(0, 0.72, 0.44);
        const maneCore = makeScaledSphere(0.32, 0.34, 0.26, maneDark, 14, 12);
        maneGroup.add(maneCore);
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const tuft = makeScaledSphere(0.14, 0.15, 0.14, i % 2 === 0 ? maneDark : maneMid, 10, 8);
          tuft.position.set(Math.cos(ang) * 0.24, Math.sin(ang) * 0.25, -0.02 + Math.sin(ang * 2) * 0.04);
          maneGroup.add(tuft);
        }
        const chestMane = makeScaledSphere(0.24, 0.24, 0.18, maneMid, 12, 10);
        chestMane.position.set(0, -0.18, 0.04);
        maneGroup.add(chestMane);
        bodyGroup.add(maneGroup);

        // 貓科頭顱與吻部
        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.76, 0.66);
        const cranium = makeScaledSphere(0.23, 0.21, 0.24, furMat, 14, 12);
        headGroup.add(cranium);

        const muzzle = makeScaledSphere(0.13, 0.1, 0.15, creamMat, 12, 10);
        muzzle.position.set(0, -0.06, 0.2);
        headGroup.add(muzzle);

        const nose = makeScaledSphere(0.055, 0.04, 0.045, NOSE_DARK_MAT, 10, 8);
        nose.position.set(0, -0.02, 0.33);
        headGroup.add(nose);

        addRealisticEyes(headGroup, [[-0.1, 0.04, 0.19], [0.1, 0.04, 0.19]], 0.036, 0.024, EYE_AMBER_MAT);

        [-0.17, 0.17].forEach(ex => {
          const ear = makeScaledSphere(0.07, 0.075, 0.045, furMat, 10, 8);
          ear.position.set(ex, 0.18, -0.04);
          ear.rotation.z = ex > 0 ? -0.35 : 0.35;
          headGroup.add(ear);
        });
        bodyGroup.add(headGroup);

        const legs = [
          makeRealisticLegPivot(-0.18, 0.48, 0.3, 0.24, 0.22, 0.1, 0.075, 0.062, furMat, creamMat),
          makeRealisticLegPivot(0.18, 0.48, 0.3, 0.24, 0.22, 0.1, 0.075, 0.062, furMat, creamMat),
          makeRealisticLegPivot(-0.18, 0.48, -0.32, 0.25, 0.21, 0.105, 0.072, 0.06, furMat, creamMat, { upperTilt: -0.1, lowerTilt: 0.1 }),
          makeRealisticLegPivot(0.18, 0.48, -0.32, 0.25, 0.21, 0.105, 0.072, 0.06, furMat, creamMat, { upperTilt: -0.1, lowerTilt: 0.1 })
        ];
        legs.forEach(l => bodyGroup.add(l));

        const tailPivot = new THREE.Group();
        tailPivot.position.set(0, 0.62, -0.46);
        const tailTube = makeCurvedTube([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.1, -0.22),
          new THREE.Vector3(0, -0.02, -0.42),
          new THREE.Vector3(0, 0.1, -0.52)
        ], 0.035, furMat, 8, 10);
        tailPivot.add(tailTube);
        const tailTuft = makeScaledSphere(0.065, 0.065, 0.1, maneDark, 10, 8);
        tailTuft.position.set(0, 0.12, -0.55);
        tailPivot.add(tailTuft);
        bodyGroup.add(tailPivot);

        return { root, bodyGroup, legs, extraPart: tailPivot, extraType: 'tail' };
      }

      // 2) 長頸鹿 🦒（真實網紋毛皮、斜背輪廓與優雅長頸）
      function buildGiraffeModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const coatMat = new THREE.MeshStandardMaterial({ map: REAL_TEX.giraffeCoat, color: 0xffffff, roughness: 0.8 });
        const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4e3bd, roughness: 0.82 });
        const maneMat = new THREE.MeshStandardMaterial({ color: 0x6d3b1a, roughness: 0.9 });
        const hoofMat = new THREE.MeshStandardMaterial({ color: 0x2c2420, roughness: 0.5 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.14, 0.23], [0.45, 0.26], [0.82, 0.3], [0.96, 0.24], [1.0, 0.02]
        ], 0.92, 16);
        const torso = new THREE.Mesh(torsoGeo, coatMat);
        torso.scale.set(0.84, 1.0, 1.0);
        torso.position.set(0, 0.98, 0);
        torso.rotation.x = -0.22; // 長頸鹿自然斜背
        torso.castShadow = true;
        bodyGroup.add(torso);

        const neckPivot = new THREE.Group();
        neckPivot.position.set(0, 1.12, 0.34);

        const neck = new THREE.Mesh(getCachedCapsuleGeo(0.085, 0.15, 1.12, 12), coatMat);
        neck.position.set(0, 0.56, 0.1);
        neck.rotation.x = 0.18;
        neck.castShadow = true;
        neckPivot.add(neck);

        // 頸背短鬃
        for (let i = 0; i < 8; i++) {
          const ridge = makeScaledSphere(0.032, 0.075, 0.04, maneMat, 6, 6);
          ridge.position.set(0, 0.14 + i * 0.125, -0.02 + i * 0.022);
          neckPivot.add(ridge);
        }

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.18, 0.24);
        const cranium = makeScaledSphere(0.115, 0.11, 0.15, coatMat, 12, 10);
        headGroup.add(cranium);
        const snout = new THREE.Mesh(getCachedCapsuleGeo(0.055, 0.085, 0.2, 10), creamMat);
        snout.rotation.x = Math.PI * 0.56;
        snout.position.set(0, -0.04, 0.18);
        snout.castShadow = true;
        headGroup.add(snout);

        const nose = makeScaledSphere(0.05, 0.04, 0.045, NOSE_DARK_MAT, 8, 6);
        nose.position.set(0, -0.055, 0.29);
        headGroup.add(nose);

        addRealisticEyes(headGroup, [[-0.085, 0.03, 0.08], [0.085, 0.03, 0.08]], 0.032, 0.022, EYE_PUPIL_MAT);

        [-0.048, 0.048].forEach(hx => {
          const ossicone = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.16, 8), coatMat);
          ossicone.position.set(hx, 0.16, -0.03);
          headGroup.add(ossicone);
          const knob = makeScaledSphere(0.028, 0.028, 0.028, maneMat, 8, 6);
          knob.position.set(hx, 0.24, -0.03);
          headGroup.add(knob);
        });

        [-0.12, 0.12].forEach(ex => {
          const ear = makeScaledSphere(0.075, 0.035, 0.04, creamMat, 8, 6);
          ear.position.set(ex, 0.08, -0.08);
          ear.rotation.z = ex > 0 ? 0.35 : -0.35;
          headGroup.add(ear);
        });

        neckPivot.add(headGroup);
        bodyGroup.add(neckPivot);

        const legs = [
          makeRealisticLegPivot(-0.16, 0.84, 0.28, 0.42, 0.4, 0.075, 0.048, 0.04, coatMat, hoofMat, { footType: 'hoof' }),
          makeRealisticLegPivot(0.16, 0.84, 0.28, 0.42, 0.4, 0.075, 0.048, 0.04, coatMat, hoofMat, { footType: 'hoof' }),
          makeRealisticLegPivot(-0.16, 0.76, -0.3, 0.38, 0.36, 0.08, 0.048, 0.038, coatMat, hoofMat, { footType: 'hoof', upperTilt: -0.08, lowerTilt: 0.08 }),
          makeRealisticLegPivot(0.16, 0.76, -0.3, 0.38, 0.36, 0.08, 0.048, 0.038, coatMat, hoofMat, { footType: 'hoof', upperTilt: -0.08, lowerTilt: 0.08 })
        ];
        legs.forEach(l => bodyGroup.add(l));

        const tail = makeCurvedTube([
          new THREE.Vector3(0, 0.88, -0.44),
          new THREE.Vector3(0, 0.65, -0.5),
          new THREE.Vector3(0, 0.44, -0.52)
        ], 0.022, creamMat, 6, 8);
        bodyGroup.add(tail);

        return { root, bodyGroup, legs, extraPart: neckPivot, extraType: 'neck' };
      }

      // 3) 斑馬 🦓（馬科流線軀幹、波浪黑白條紋貼圖與馬蹄）
      function buildZebraModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const stripeMat = new THREE.MeshStandardMaterial({ map: REAL_TEX.zebraCoat, color: 0xffffff, roughness: 0.75 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.8 });
        const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.45 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.15, 0.25], [0.45, 0.27], [0.8, 0.28], [0.95, 0.22], [1.0, 0.02]
        ], 0.96, 16);
        const torso = new THREE.Mesh(torsoGeo, stripeMat);
        torso.scale.set(0.86, 1.0, 1.0);
        torso.position.set(0, 0.72, 0);
        torso.castShadow = true;
        bodyGroup.add(torso);

        const neck = new THREE.Mesh(getCachedCapsuleGeo(0.1, 0.16, 0.46, 12), stripeMat);
        neck.position.set(0, 0.98, 0.38);
        neck.rotation.x = 0.45;
        neck.castShadow = true;
        bodyGroup.add(neck);

        // 直立刷狀鬃毛
        for (let i = 0; i < 6; i++) {
          const tuft = makeScaledSphere(0.036, 0.085, 0.05, i % 2 === 0 ? darkMat : stripeMat, 6, 6);
          tuft.position.set(0, 0.88 + i * 0.075, 0.24 + i * 0.038);
          tuft.rotation.x = -0.35;
          bodyGroup.add(tuft);
        }

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.18, 0.56);
        const cranium = makeScaledSphere(0.125, 0.12, 0.16, stripeMat, 12, 10);
        headGroup.add(cranium);
        const muzzle = new THREE.Mesh(getCachedCapsuleGeo(0.065, 0.095, 0.24, 10), stripeMat);
        muzzle.rotation.x = Math.PI * 0.58;
        muzzle.position.set(0, -0.06, 0.18);
        headGroup.add(muzzle);
        const nose = makeScaledSphere(0.065, 0.055, 0.06, darkMat, 10, 8);
        nose.position.set(0, -0.09, 0.31);
        headGroup.add(nose);

        addRealisticEyes(headGroup, [[-0.095, 0.03, 0.07], [0.095, 0.03, 0.07]], 0.03, 0.02, EYE_PUPIL_MAT);

        [-0.08, 0.08].forEach(ex => {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 8), stripeMat);
          ear.position.set(ex, 0.16, -0.06);
          ear.rotation.z = ex > 0 ? -0.18 : 0.18;
          headGroup.add(ear);
        });
        bodyGroup.add(headGroup);

        const legs = [
          makeRealisticLegPivot(-0.16, 0.58, 0.3, 0.29, 0.27, 0.078, 0.052, 0.044, stripeMat, hoofMat, { footType: 'hoof' }),
          makeRealisticLegPivot(0.16, 0.58, 0.3, 0.29, 0.27, 0.078, 0.052, 0.044, stripeMat, hoofMat, { footType: 'hoof' }),
          makeRealisticLegPivot(-0.16, 0.58, -0.32, 0.3, 0.26, 0.085, 0.052, 0.044, stripeMat, hoofMat, { footType: 'hoof', upperTilt: -0.08, lowerTilt: 0.08 }),
          makeRealisticLegPivot(0.16, 0.58, -0.32, 0.3, 0.26, 0.085, 0.052, 0.044, stripeMat, hoofMat, { footType: 'hoof', upperTilt: -0.08, lowerTilt: 0.08 })
        ];
        legs.forEach(l => bodyGroup.add(l));

        const tailPivot = new THREE.Group();
        tailPivot.position.set(0, 0.78, -0.45);
        const tailMesh = makeCurvedTube([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.16, -0.1),
          new THREE.Vector3(0, -0.36, -0.12)
        ], 0.036, darkMat, 8, 8);
        tailPivot.add(tailMesh);
        bodyGroup.add(tailPivot);

        return { root, bodyGroup, legs, extraPart: tailPivot, extraType: 'tail' };
      }

      // 4) 熊貓 🐼（圓潤熊科比例、柔順黑肩帶與經典眼圈）
      function buildPandaModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const whiteMat = new THREE.MeshStandardMaterial({ map: REAL_TEX.polarFur, color: 0xfbfaf6, roughness: 0.88 });
        const blackMat = new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.88 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.16, 0.3], [0.46, 0.33], [0.78, 0.3], [0.95, 0.24], [1.0, 0.02]
        ], 0.86, 16);
        const torso = new THREE.Mesh(torsoGeo, whiteMat);
        torso.scale.set(0.98, 0.96, 1.0);
        torso.position.set(0, 0.52, -0.02);
        torso.castShadow = true;
        bodyGroup.add(torso);

        // 黑色肩帶環繞前胸
        const saddle = makeScaledSphere(0.32, 0.28, 0.2, blackMat, 14, 12);
        saddle.position.set(0, 0.54, 0.21);
        bodyGroup.add(saddle);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.78, 0.46);
        const cranium = makeScaledSphere(0.26, 0.24, 0.24, whiteMat, 16, 12);
        headGroup.add(cranium);
        const muzzle = makeScaledSphere(0.13, 0.1, 0.12, whiteMat, 12, 10);
        muzzle.position.set(0, -0.07, 0.19);
        headGroup.add(muzzle);
        const nose = makeScaledSphere(0.052, 0.036, 0.04, blackMat, 10, 8);
        nose.position.set(0, -0.03, 0.3);
        headGroup.add(nose);

        [-0.19, 0.19].forEach(ex => {
          const ear = makeScaledSphere(0.085, 0.085, 0.05, blackMat, 10, 8);
          ear.position.set(ex, 0.22, -0.02);
          headGroup.add(ear);

          const patch = makeScaledSphere(0.072, 0.088, 0.035, blackMat, 10, 8);
          patch.position.set(ex * 0.56, 0.03, 0.21);
          patch.rotation.z = ex > 0 ? -0.32 : 0.32;
          headGroup.add(patch);
        });
        addRealisticEyes(headGroup, [[-0.1, 0.035, 0.215], [0.1, 0.035, 0.215]], 0.025, 0.017, EYE_PUPIL_MAT);
        bodyGroup.add(headGroup);

        const legs = [
          makeRealisticLegPivot(-0.2, 0.38, 0.24, 0.2, 0.16, 0.115, 0.095, 0.085, blackMat, blackMat),
          makeRealisticLegPivot(0.2, 0.38, 0.24, 0.2, 0.16, 0.115, 0.095, 0.085, blackMat, blackMat),
          makeRealisticLegPivot(-0.2, 0.38, -0.26, 0.2, 0.16, 0.12, 0.095, 0.085, blackMat, blackMat, { upperTilt: -0.06, lowerTilt: 0.06 }),
          makeRealisticLegPivot(0.2, 0.38, -0.26, 0.2, 0.16, 0.12, 0.095, 0.085, blackMat, blackMat, { upperTilt: -0.06, lowerTilt: 0.06 })
        ];
        legs.forEach(l => bodyGroup.add(l));

        const tail = makeScaledSphere(0.065, 0.065, 0.065, blackMat, 8, 8);
        tail.position.set(0, 0.5, -0.46);
        bodyGroup.add(tail);

        return { root, bodyGroup, legs, extraPart: null, extraType: 'waddle' };
      }

      // 5) 大象 🐘（厚重皺褶皮膚、弧形扇耳、柔和彎曲長鼻與象牙）
      function buildElephantModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const skinMat = new THREE.MeshStandardMaterial({ map: REAL_TEX.elephantSkin, color: 0xffffff, roughness: 0.88 });
        const earMat = new THREE.MeshStandardMaterial({ map: REAL_TEX.elephantSkin, color: 0xe6e8eb, roughness: 0.9, side: THREE.DoubleSide });
        const tuskMat = new THREE.MeshStandardMaterial({ color: 0xfaf3dd, roughness: 0.32 });
        const nailMat = new THREE.MeshStandardMaterial({ color: 0xd6d2c4, roughness: 0.65 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.03], [0.15, 0.36], [0.45, 0.44], [0.78, 0.45], [0.95, 0.34], [1.0, 0.03]
        ], 1.18, 16);
        const torso = new THREE.Mesh(torsoGeo, skinMat);
        torso.scale.set(0.96, 1.04, 1.0);
        torso.position.set(0, 0.82, -0.05);
        torso.castShadow = true;
        bodyGroup.add(torso);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.96, 0.6);
        const cranium = makeScaledSphere(0.32, 0.34, 0.31, skinMat, 16, 12);
        headGroup.add(cranium);
        const brow = makeScaledSphere(0.24, 0.16, 0.16, skinMat, 12, 10);
        brow.position.set(0, 0.12, 0.16);
        headGroup.add(brow);

        // 自然弧形扇耳 (ExtrudeGeometry)
        const earShape = new THREE.Shape();
        earShape.moveTo(0, 0.24);
        earShape.quadraticCurveTo(0.42, 0.32, 0.44, -0.06);
        earShape.quadraticCurveTo(0.38, -0.36, 0.06, -0.32);
        earShape.quadraticCurveTo(-0.02, -0.1, 0, 0.24);
        const earGeo = new THREE.ExtrudeGeometry(earShape, {
          depth: 0.03,
          bevelEnabled: true,
          bevelThickness: 0.015,
          bevelSize: 0.015,
          bevelSegments: 2
        });
        const earL = new THREE.Mesh(earGeo, earMat);
        earL.position.set(-0.24, 0.02, -0.05);
        earL.rotation.y = Math.PI - 0.32;
        earL.castShadow = true;
        headGroup.add(earL);

        const earR = new THREE.Mesh(earGeo, earMat);
        earR.position.set(0.24, 0.02, -0.05);
        earR.rotation.y = 0.32;
        earR.castShadow = true;
        headGroup.add(earR);

        // 柔軟 J 形長鼻
        const trunkPivot = new THREE.Group();
        trunkPivot.position.set(0, -0.06, 0.28);
        const trunkUpper = makeCurvedTube([
          new THREE.Vector3(0, 0.06, -0.02),
          new THREE.Vector3(0, -0.14, 0.12),
          new THREE.Vector3(0, -0.38, 0.14),
          new THREE.Vector3(0, -0.54, 0.24),
          new THREE.Vector3(0, -0.48, 0.35)
        ], 0.088, skinMat, 10, 14);
        trunkPivot.add(trunkUpper);
        const tip = makeScaledSphere(0.062, 0.058, 0.065, skinMat, 10, 8);
        tip.position.set(0, -0.47, 0.36);
        trunkPivot.add(tip);
        headGroup.add(trunkPivot);

        // 彎曲象牙
        [-1, 1].forEach(side => {
          const tusk = makeCurvedTube([
            new THREE.Vector3(side * 0.15, -0.14, 0.22),
            new THREE.Vector3(side * 0.18, -0.2, 0.38),
            new THREE.Vector3(side * 0.16, -0.12, 0.54)
          ], 0.036, tuskMat, 8, 10);
          headGroup.add(tusk);
        });

        addRealisticEyes(headGroup, [[-0.22, 0.06, 0.2], [0.22, 0.06, 0.2]], 0.036, 0.024, EYE_PUPIL_MAT);
        bodyGroup.add(headGroup);

        const legs = [
          makeRealisticLegPivot(-0.25, 0.54, 0.32, 0.28, 0.24, 0.14, 0.125, 0.12, skinMat, nailMat),
          makeRealisticLegPivot(0.25, 0.54, 0.32, 0.28, 0.24, 0.14, 0.125, 0.12, skinMat, nailMat),
          makeRealisticLegPivot(-0.25, 0.54, -0.38, 0.28, 0.24, 0.145, 0.125, 0.12, skinMat, nailMat),
          makeRealisticLegPivot(0.25, 0.54, -0.38, 0.28, 0.24, 0.145, 0.125, 0.12, skinMat, nailMat)
        ];
        legs.forEach(l => bodyGroup.add(l));

        const tail = makeCurvedTube([
          new THREE.Vector3(0, 0.78, -0.62),
          new THREE.Vector3(0, 0.54, -0.68),
          new THREE.Vector3(0, 0.34, -0.66)
        ], 0.024, skinMat, 6, 8);
        bodyGroup.add(tail);

        return { root, bodyGroup, legs, extraPart: trunkPivot, extraType: 'trunk' };
      }

      // 6) 駱駝 🐪（雙圓潤駝峰、U 形長頸與沙漠寬肉墊足）
      function buildCamelModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const furMat = new THREE.MeshStandardMaterial({ map: REAL_TEX.camelFur, color: 0xffffff, roughness: 0.88 });
        const woolMat = new THREE.MeshStandardMaterial({ color: 0xa4713c, roughness: 0.94 });
        const padMat = new THREE.MeshStandardMaterial({ color: 0x5c4430, roughness: 0.85 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.16, 0.24], [0.5, 0.28], [0.85, 0.26], [0.97, 0.2], [1.0, 0.02]
        ], 0.96, 16);
        const torso = new THREE.Mesh(torsoGeo, furMat);
        torso.scale.set(0.88, 1.0, 1.0);
        torso.position.set(0, 0.78, 0);
        torso.castShadow = true;
        bodyGroup.add(torso);

        [-0.2, 0.18].forEach(hz => {
          const hump = makeScaledSphere(0.18, 0.22, 0.19, woolMat, 12, 10);
          hump.position.set(0, 1.04, hz);
          bodyGroup.add(hump);
        });

        const neckPivot = new THREE.Group();
        neckPivot.position.set(0, 0.78, 0.42);
        const neckCurve = makeCurvedTube([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.06, 0.18),
          new THREE.Vector3(0, 0.14, 0.34),
          new THREE.Vector3(0, 0.44, 0.36)
        ], 0.105, furMat, 10, 12);
        neckPivot.add(neckCurve);

        const throatRuff = makeScaledSphere(0.13, 0.16, 0.13, woolMat, 10, 8);
        throatRuff.position.set(0, 0.02, 0.2);
        neckPivot.add(throatRuff);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.48, 0.38);
        const cranium = makeScaledSphere(0.125, 0.115, 0.15, furMat, 12, 10);
        headGroup.add(cranium);
        const snout = new THREE.Mesh(getCachedCapsuleGeo(0.068, 0.09, 0.22, 10), furMat);
        snout.rotation.x = Math.PI * 0.54;
        snout.position.set(0, -0.04, 0.17);
        headGroup.add(snout);

        addRealisticEyes(headGroup, [[-0.095, 0.035, 0.08], [0.095, 0.035, 0.08]], 0.03, 0.02, EYE_PUPIL_MAT);

        [-0.1, 0.1].forEach(ex => {
          const ear = makeScaledSphere(0.04, 0.055, 0.035, furMat, 8, 6);
          ear.position.set(ex, 0.11, -0.06);
          headGroup.add(ear);
        });
        neckPivot.add(headGroup);
        bodyGroup.add(neckPivot);

        const legs = [
          makeRealisticLegPivot(-0.18, 0.64, 0.3, 0.32, 0.3, 0.085, 0.055, 0.048, furMat, padMat),
          makeRealisticLegPivot(0.18, 0.64, 0.3, 0.32, 0.3, 0.085, 0.055, 0.048, furMat, padMat),
          makeRealisticLegPivot(-0.18, 0.64, -0.32, 0.32, 0.3, 0.09, 0.055, 0.048, furMat, padMat, { upperTilt: -0.08, lowerTilt: 0.08 }),
          makeRealisticLegPivot(0.18, 0.64, -0.32, 0.32, 0.3, 0.09, 0.055, 0.048, furMat, padMat, { upperTilt: -0.08, lowerTilt: 0.08 })
        ];
        legs.forEach(l => bodyGroup.add(l));

        return { root, bodyGroup, legs, extraPart: neckPivot, extraType: 'neck' };
      }

      // 7) 袋鼠 🦘（流線梨形軀體、健壯後足與粗壯平衡長尾）
      function buildKangarooModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const furMat = new THREE.MeshStandardMaterial({ color: 0xc27842, roughness: 0.84 });
        const bellyMat = new THREE.MeshStandardMaterial({ color: 0xf2d9b8, roughness: 0.86 });
        const clawMat = new THREE.MeshStandardMaterial({ color: 0x3a2e28, roughness: 0.6 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.18, 0.24], [0.46, 0.22], [0.78, 0.16], [0.95, 0.12], [1.0, 0.02]
        ], 0.74, 14);
        const torso = new THREE.Mesh(torsoGeo, furMat);
        torso.position.set(0, 0.56, 0.02);
        torso.rotation.x = -Math.PI * 0.34; // 前傾直立
        torso.castShadow = true;
        bodyGroup.add(torso);

        const pouch = makeScaledSphere(0.16, 0.2, 0.12, bellyMat, 12, 10);
        pouch.position.set(0, 0.48, 0.13);
        bodyGroup.add(pouch);

        const neck = new THREE.Mesh(getCachedCapsuleGeo(0.08, 0.11, 0.22, 10), furMat);
        neck.position.set(0, 0.88, 0.16);
        neck.rotation.x = 0.22;
        bodyGroup.add(neck);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.02, 0.22);
        const cranium = makeScaledSphere(0.11, 0.11, 0.14, furMat, 12, 10);
        headGroup.add(cranium);
        const snout = new THREE.Mesh(getCachedCapsuleGeo(0.048, 0.075, 0.17, 10), furMat);
        snout.rotation.x = Math.PI * 0.52;
        snout.position.set(0, -0.02, 0.14);
        headGroup.add(snout);
        const nose = makeScaledSphere(0.032, 0.028, 0.032, NOSE_DARK_MAT, 8, 6);
        nose.position.set(0, -0.01, 0.24);
        headGroup.add(nose);

        addRealisticEyes(headGroup, [[-0.08, 0.03, 0.08], [0.08, 0.03, 0.08]], 0.028, 0.02, EYE_PUPIL_MAT);

        [-0.07, 0.07].forEach(ex => {
          const ear = makeScaledSphere(0.038, 0.13, 0.028, furMat, 10, 8);
          ear.position.set(ex, 0.17, -0.04);
          ear.rotation.z = ex > 0 ? -0.18 : 0.18;
          headGroup.add(ear);
        });
        bodyGroup.add(headGroup);

        // 胸前小前爪
        [-0.14, 0.14].forEach(ax => {
          const arm = new THREE.Mesh(getCachedCapsuleGeo(0.04, 0.03, 0.2, 8), furMat);
          arm.position.set(ax, 0.68, 0.18);
          arm.rotation.x = 0.85;
          bodyGroup.add(arm);
        });

        // 粗壯弧形長尾
        const tail = makeCurvedTube([
          new THREE.Vector3(0, 0.34, -0.16),
          new THREE.Vector3(0, 0.18, -0.44),
          new THREE.Vector3(0, 0.1, -0.72)
        ], 0.072, furMat, 8, 12);
        bodyGroup.add(tail);

        const legs = [
          makeRealisticLegPivot(-0.15, 0.36, 0.02, 0.22, 0.18, 0.095, 0.055, 0.045, furMat, clawMat, { upperTilt: -0.45, lowerTilt: 0.42, footZ: 0.12 }),
          makeRealisticLegPivot(0.15, 0.36, 0.02, 0.22, 0.18, 0.095, 0.055, 0.045, furMat, clawMat, { upperTilt: -0.45, lowerTilt: 0.42, footZ: 0.12 })
        ];
        legs.forEach(l => bodyGroup.add(l));

        return { root, bodyGroup, legs, extraPart: null, extraType: 'hop' };
      }

      // 8) 企鵝 🐧（流線水滴身軀、弧形鰭狀雙翼與蹼足）
      function buildPenguinModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const slateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
        const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });

        const bodyGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.16, 0.21], [0.46, 0.24], [0.76, 0.19], [0.95, 0.12], [1.0, 0.02]
        ], 0.72, 16);
        const body = new THREE.Mesh(bodyGeo, slateMat);
        body.position.set(0, 0.48, 0);
        body.rotation.x = -Math.PI / 2;
        body.castShadow = true;
        bodyGroup.add(body);

        const belly = makeScaledSphere(0.18, 0.27, 0.13, whiteMat, 14, 12);
        belly.position.set(0, 0.46, 0.12);
        bodyGroup.add(belly);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.88, 0.02);
        const cranium = makeScaledSphere(0.16, 0.155, 0.17, slateMat, 14, 12);
        headGroup.add(cranium);

        // 企鵝眼周白紋與流線喙
        [-0.08, 0.08].forEach(ex => {
          const cheek = makeScaledSphere(0.058, 0.065, 0.04, whiteMat, 10, 8);
          cheek.position.set(ex, -0.02, 0.11);
          headGroup.add(cheek);
        });
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.2, 10), slateMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, -0.02, 0.22);
        headGroup.add(beak);
        const beakStripe = makeScaledSphere(0.032, 0.015, 0.06, orangeMat, 8, 6);
        beakStripe.position.set(0, -0.032, 0.2);
        headGroup.add(beakStripe);

        addRealisticEyes(headGroup, [[-0.08, 0.02, 0.12], [0.08, 0.02, 0.12]], 0.024, 0.016, EYE_PUPIL_MAT);
        bodyGroup.add(headGroup);

        const wingsGroup = new THREE.Group();
        [-1, 1].forEach(side => {
          const flipper = makeScaledSphere(0.035, 0.22, 0.085, slateMat, 10, 8);
          flipper.position.set(side * 0.22, 0.52, 0.0);
          flipper.rotation.z = side * -0.18;
          wingsGroup.add(flipper);
        });
        bodyGroup.add(wingsGroup);

        const legs = [
          makeRealisticLegPivot(-0.1, 0.16, 0.04, 0.08, 0.08, 0.055, 0.045, 0.04, orangeMat, orangeMat, { footType: 'claws', footZ: 0.06 }),
          makeRealisticLegPivot(0.1, 0.16, 0.04, 0.08, 0.08, 0.055, 0.045, 0.04, orangeMat, orangeMat, { footType: 'claws', footZ: 0.06 })
        ];
        legs.forEach(l => bodyGroup.add(l));

        return { root, bodyGroup, legs, extraPart: wingsGroup, extraType: 'waddle' };
      }

      // 9) 北極熊 🐻‍❄️（厚實肩峰、修長北極熊吻部與寬雪地熊掌）
      function buildPolarBearModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const furMat = new THREE.MeshStandardMaterial({ map: REAL_TEX.polarFur, color: 0xffffff, roughness: 0.85 });
        const padMat = new THREE.MeshStandardMaterial({ color: 0xdbe2e8, roughness: 0.88 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.16, 0.31], [0.48, 0.34], [0.8, 0.35], [0.96, 0.26], [1.0, 0.02]
        ], 1.08, 16);
        const torso = new THREE.Mesh(torsoGeo, furMat);
        torso.scale.set(0.95, 1.0, 1.0);
        torso.position.set(0, 0.64, 0);
        torso.castShadow = true;
        bodyGroup.add(torso);

        const neck = new THREE.Mesh(getCachedCapsuleGeo(0.17, 0.22, 0.28, 12), furMat);
        neck.position.set(0, 0.74, 0.46);
        neck.rotation.x = Math.PI * 0.4;
        bodyGroup.add(neck);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.82, 0.66);
        const cranium = makeScaledSphere(0.19, 0.18, 0.2, furMat, 14, 12);
        headGroup.add(cranium);
        const snout = new THREE.Mesh(getCachedCapsuleGeo(0.085, 0.115, 0.22, 12), furMat);
        snout.rotation.x = Math.PI * 0.54;
        snout.position.set(0, -0.04, 0.2);
        headGroup.add(snout);
        const nose = makeScaledSphere(0.052, 0.042, 0.045, NOSE_DARK_MAT, 10, 8);
        nose.position.set(0, -0.03, 0.33);
        headGroup.add(nose);

        addRealisticEyes(headGroup, [[-0.11, 0.045, 0.15], [0.11, 0.045, 0.15]], 0.028, 0.02, EYE_PUPIL_MAT);

        [-0.14, 0.14].forEach(ex => {
          const ear = makeScaledSphere(0.055, 0.055, 0.035, furMat, 8, 6);
          ear.position.set(ex, 0.17, -0.02);
          headGroup.add(ear);
        });
        bodyGroup.add(headGroup);

        const legs = [
          makeRealisticLegPivot(-0.22, 0.44, 0.32, 0.24, 0.2, 0.13, 0.105, 0.095, furMat, padMat),
          makeRealisticLegPivot(0.22, 0.44, 0.32, 0.24, 0.2, 0.13, 0.105, 0.095, furMat, padMat),
          makeRealisticLegPivot(-0.22, 0.44, -0.34, 0.24, 0.2, 0.135, 0.105, 0.095, furMat, padMat),
          makeRealisticLegPivot(0.22, 0.44, -0.34, 0.24, 0.2, 0.135, 0.105, 0.095, furMat, padMat)
        ];
        legs.forEach(l => bodyGroup.add(l));

        const tail = makeScaledSphere(0.075, 0.075, 0.08, furMat, 8, 8);
        tail.position.set(0, 0.72, -0.54);
        bodyGroup.add(tail);

        return { root, bodyGroup, legs, extraPart: null, extraType: 'idle' };
      }

      // 10) 孔雀 🦚 (Lv.2 稀有 — 虹彩藍胸羽、眼紋尾羽屏)
      function buildPeacockModel() {
        const root = new THREE.Group();
        const bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        const cobaltMat = new THREE.MeshStandardMaterial({ color: 0x0b5ed7, roughness: 0.32, metalness: 0.28 });
        const wingMat = new THREE.MeshStandardMaterial({ color: 0x117a65, roughness: 0.45, metalness: 0.18 });
        const featherMat = new THREE.MeshStandardMaterial({
          map: REAL_TEX.peacockFeather,
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.45,
          metalness: 0.15,
          side: THREE.DoubleSide
        });
        const crestGold = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.25 });
        const beakMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45 });
        const legMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 });

        const torsoGeo = createOrganicTorsoGeo([
          [0.0, 0.02], [0.22, 0.14], [0.6, 0.18], [0.9, 0.15], [1.0, 0.02]
        ], 0.56, 14);
        const torso = new THREE.Mesh(torsoGeo, cobaltMat);
        torso.position.set(0, 0.44, 0);
        torso.rotation.x = -0.22;
        torso.castShadow = true;
        bodyGroup.add(torso);

        [-0.14, 0.14].forEach(wx => {
          const wing = makeScaledSphere(0.055, 0.12, 0.22, wingMat, 10, 8);
          wing.position.set(wx, 0.46, -0.04);
          wing.rotation.z = wx > 0 ? -0.15 : 0.15;
          bodyGroup.add(wing);
        });

        const neck = makeCurvedTube([
          new THREE.Vector3(0, 0.5, 0.22),
          new THREE.Vector3(0, 0.72, 0.29),
          new THREE.Vector3(0, 0.94, 0.25)
        ], 0.055, cobaltMat, 10, 10);
        bodyGroup.add(neck);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 0.96, 0.26);
        const cranium = makeScaledSphere(0.085, 0.08, 0.1, cobaltMat, 12, 10);
        headGroup.add(cranium);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 8), beakMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, -0.01, 0.14);
        headGroup.add(beak);
        addRealisticEyes(headGroup, [[-0.06, 0.015, 0.05], [0.06, 0.015, 0.05]], 0.022, 0.015, EYE_PUPIL_MAT);

        [-0.04, 0, 0.04].forEach((cx, i) => {
          const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 5), legMat);
          pin.position.set(cx, 0.12, -0.02);
          pin.rotation.z = -cx * 4;
          headGroup.add(pin);
          const tip = makeScaledSphere(0.018, 0.018, 0.018, crestGold, 6, 6);
          tip.position.set(cx * 1.4, 0.19 + (i === 1 ? 0.02 : 0), -0.02);
          headGroup.add(tip);
        });
        bodyGroup.add(headGroup);

        // 真實扇形孔雀尾羽屏
        const tailFan = new THREE.Group();
        tailFan.position.set(0, 0.44, -0.24);
        const featherGeo = new THREE.PlaneGeometry(0.28, 0.95);
        const angles = [-1.05, -0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78, 1.05];
        angles.forEach((ang, idx) => {
          const pPivot = new THREE.Group();
          pPivot.rotation.z = ang;
          const fMesh = new THREE.Mesh(featherGeo, featherMat);
          const lenScale = 0.8 + (1 - Math.abs(ang) / 1.2) * 0.28;
          fMesh.scale.set(1, lenScale, 1);
          fMesh.position.set(0, 0.48 * lenScale, (idx % 2 === 0 ? 0.015 : -0.015));
          fMesh.castShadow = true;
          pPivot.add(fMesh);
          tailFan.add(pPivot);
        });
        tailFan.rotation.x = -0.26;
        bodyGroup.add(tailFan);

        const legs = [
          makeRealisticLegPivot(-0.09, 0.32, 0.02, 0.16, 0.15, 0.04, 0.024, 0.02, legMat, legMat, { footType: 'claws' }),
          makeRealisticLegPivot(0.09, 0.32, 0.02, 0.16, 0.15, 0.04, 0.024, 0.02, legMat, legMat, { footType: 'claws' })
        ];
        legs.forEach(l => bodyGroup.add(l));

        return { root, bodyGroup, legs, extraPart: tailFan, extraType: 'peacockTail' };
      }

export {
  createContactShadow,
  getCachedCapsuleGeo,
  createOrganicTorsoGeo,
  makeScaledSphere,
  makeRealisticTex,
  REAL_TEX,
  EYE_PUPIL_MAT,
  EYE_AMBER_MAT,
  NOSE_DARK_MAT,
  addRealisticEyes,
  makeRealisticLegPivot,
  makeCurvedTube,
  buildLionModel,
  buildGiraffeModel,
  buildZebraModel,
  buildPandaModel,
  buildElephantModel,
  buildCamelModel,
  buildKangarooModel,
  buildPenguinModel,
  buildPolarBearModel,
  buildPeacockModel,
};
