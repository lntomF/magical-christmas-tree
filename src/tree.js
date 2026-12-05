import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, MORPH_GLSL, morphCPU, THEMES } from './core.js';

export const TREE = { bottom: 1.15, top: 13.4, radius: 5.4, starY: 14.2 };
const TIERS = 7;

export function envelope(t) {
  const local = t * TIERS - Math.floor(t * TIERS);
  return TREE.radius * Math.pow(Math.max(0, 1 - t), 0.78) * (1 + 0.14 * Math.pow(1 - local, 1.35));
}

function scatterPoint(rand, out, minR = 7.5, maxR = 18.5) {
  const r = minR + Math.pow(rand(), 0.72) * (Math.min(maxR, 18.5) - minR);
  const th = rand() * Math.PI * 2;
  const ph = Math.acos(2 * rand() - 1);
  return out.set(r * Math.sin(ph) * Math.cos(th), 7.2 + r * Math.cos(ph) * 0.62, r * Math.sin(ph) * Math.sin(th));
}

function starShape(outer, inner) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI * 0.5;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s.closePath();
}

function makeCanvasTex(size, draw, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatY !== 1) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, repeatY);
  }
  return tex;
}

export function createTree({ pxScale, isMobile = false }) {
  const rand = mulberry32(20251225);
  const group = new THREE.Group();

  // 1. Branch skeleton
  const branches = [];
  for (let tier = 0; tier < TIERS; tier++) {
    const count = Math.round(14 - tier * 1.35);
    for (let i = 0; i < count; i++) {
      const t = Math.min(0.96, tier / TIERS + (rand() - 0.35) * (0.65 / TIERS));
      const len = envelope(t) * (0.86 + rand() * 0.24);
      branches.push({
        t,
        y: THREE.MathUtils.lerp(TREE.bottom, TREE.top - 0.5, t),
        len,
        angle: tier * 0.48 + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.28,
        droop: (0.16 + (1 - t) * 0.36) * len * 0.22,
      });
    }
  }

  const mkCloud = (tp, sp, meta, mSz, uniforms, vertexShader, fragmentShader, additive = true) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(tp, 3));
    g.setAttribute('aScatter', new THREE.BufferAttribute(sp, 3));
    g.setAttribute('aMeta', new THREE.BufferAttribute(meta, mSz));
    return new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, ...(additive ? { blending: THREE.AdditiveBlending } : {}),
      uniforms, vertexShader, fragmentShader,
    }));
  };

  // 2. Pine foliage (GPU points, tuned for mobile)
  const fN = isMobile ? 22000 : 38000;
  const fSizeBoost = isMobile ? 1.16 : 1;
  const fTp = new Float32Array(fN * 3);
  const fSp = new Float32Array(fN * 3);
  const fCol = new Float32Array(fN * 3);
  const fMeta = new Float32Array(fN * 2); // size, seed
  const tmp = new THREE.Vector3();
  const cDeep = new THREE.Color('#092919');
  const cMid = new THREE.Color('#134b2b');
  const cTip = new THREE.Color('#236b3c');
  const cFrost = new THREE.Color('#9fc4d8');
  const cGold = new THREE.Color('#4f6b29');
  const col = new THREE.Color();

  for (let i = 0; i < fN; i++) {
    let t = 0;
    if (rand() < 0.76) {
      const br = branches[(rand() * branches.length) | 0];
      const s = 0.14 + Math.pow(rand(), 0.72) * 0.86;
      const r = br.len * s;
      const lat = (rand() - 0.5) * (0.35 + s * 0.95) * (1 - br.t * 0.5);
      tmp.set(
        Math.cos(br.angle) * r - Math.sin(br.angle) * lat + (rand() - 0.5) * 0.22,
        br.y - br.droop * s * s + (rand() - 0.5) * 0.15 + (rand() - 0.5) * (0.28 + s * 0.35),
        Math.sin(br.angle) * r + Math.cos(br.angle) * lat + (rand() - 0.5) * 0.22,
      );
      t = br.t;
      col.copy(cDeep).lerp(cMid, s * 0.85).lerp(cTip, Math.max(0, s - 0.45) * 1.4);
      if (s > 0.78 && rand() < 0.28) col.lerp(cFrost, 0.45 + rand() * 0.35);
      if (rand() < 0.08) col.lerp(cGold, 0.35);
    } else {
      t = Math.pow(rand(), 1.18);
      const r = envelope(t) * 0.72 * Math.sqrt(rand());
      const a = rand() * Math.PI * 2;
      tmp.set(Math.cos(a) * r, THREE.MathUtils.lerp(TREE.bottom, TREE.top, t) + (rand() - 0.5) * 0.3, Math.sin(a) * r);
      col.copy(cDeep).lerp(cMid, rand() * 0.5);
    }
    fTp[i * 3] = tmp.x; fTp[i * 3 + 1] = tmp.y; fTp[i * 3 + 2] = tmp.z;
    scatterPoint(rand, tmp, 7.5, 18.5);
    fSp[i * 3] = tmp.x; fSp[i * 3 + 1] = tmp.y; fSp[i * 3 + 2] = tmp.z;
    const sh = 0.8 + rand() * 0.45;
    fCol[i * 3] = col.r * sh; fCol[i * 3 + 1] = col.g * sh; fCol[i * 3 + 2] = col.b * sh;
    fMeta[i * 2] = (0.14 + rand() * 0.19) * (1 - t * 0.22) * fSizeBoost;
    fMeta[i * 2 + 1] = rand();
  }
  const foliage = mkCloud(
    fTp, fSp, fMeta, 2,
    { uForm: { value: 0 }, uTime: { value: 0 }, uPxScale: pxScale },
    `attribute vec3 aScatter, aColor; attribute vec2 aMeta; uniform float uForm, uTime, uPxScale; varying vec3 vC; varying float vF; ${MORPH_GLSL}
     void main(){ vec4 mv = modelViewMatrix * vec4(morphPos(position, aScatter, aMeta.y, uForm, uTime), 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aMeta.x * uPxScale / max(1.0, -mv.z), 1.5, 18.0); vC = aColor; vF = uForm; }`,
    'varying vec3 vC; varying float vF; void main(){ vec2 u=gl_PointCoord-.5; float d2=dot(u,u)*4.; if(d2>1.)discard; gl_FragColor=vec4(mix(vC*1.45,vC,vF), smoothstep(1.,.03,d2)*.92); }',
    false,
  );
  foliage.geometry.setAttribute('aColor', new THREE.BufferAttribute(fCol, 3));

  // 3. Fairy lights (additive points)
  const lN = isMobile ? 1000 : 1600, lTp = new Float32Array(lN * 3), lSp = new Float32Array(lN * 3), lMeta = new Float32Array(lN * 2);
  for (let i = 0; i < lN; i++) {
    const t = Math.pow(rand(), 1.15) * 0.96, r = envelope(t) * (0.86 + rand() * 0.15), a = t * Math.PI * 16 + rand() * 0.7;
    lTp[i * 3] = Math.cos(a) * r; lTp[i * 3 + 1] = THREE.MathUtils.lerp(TREE.bottom + 0.15, TREE.top - 0.25, t) + Math.sin(a * 3.5) * 0.14; lTp[i * 3 + 2] = Math.sin(a) * r;
    scatterPoint(rand, tmp, 6.5, 18.5); lSp[i * 3] = tmp.x; lSp[i * 3 + 1] = tmp.y; lSp[i * 3 + 2] = tmp.z;
    lMeta[i * 2] = rand(); lMeta[i * 2 + 1] = (rand() * 4) | 0;
  }
  const lights = mkCloud(
    lTp, lSp, lMeta, 2,
    { uForm: { value: 0 }, uTime: { value: 0 }, uPxScale: pxScale, uCols: { value: THEMES[0].lights.map((c) => new THREE.Color(c)) } },
    `attribute vec3 aScatter; attribute vec2 aMeta; uniform float uForm, uTime, uPxScale; uniform vec3 uCols[4]; varying vec3 vC; varying float vTw; ${MORPH_GLSL}
     void main(){ vec4 mv = modelViewMatrix * vec4(morphPos(position, aScatter, aMeta.x, uForm, uTime), 1.0); gl_Position = projectionMatrix * mv; vTw = .52 + .48 * sin(uTime * (2.2 + aMeta.x * 3.8) + aMeta.x * 40.); vC = uCols[int(clamp(aMeta.y, 0., 3.))]; gl_PointSize = clamp((.25 + .14 * vTw) * uPxScale / max(1.0, -mv.z), 2.5, 24.0); }`,
    'varying vec3 vC; varying float vTw; void main(){ vec2 u=gl_PointCoord-.5; float d2=dot(u,u)*4.; if(d2>1.)discard; float i=(exp(-d2*7.5)*1.45+pow(max(0.,1.-d2),1.5)*.6)*(.45+.75*vTw); gl_FragColor=vec4(vC*i,i); }',
  );

  // 4. Dual comet spiral ribbons (additive points)
  const sN = isMobile ? 1500 : 2400, sTp = new Float32Array(sN * 3), sSp = new Float32Array(sN * 3), sMeta = new Float32Array(sN * 3);
  for (let i = 0; i < sN; i++) {
    const p = i / sN, strand = i & 1, t = p * 0.96, a = p * Math.PI * 10.5 + strand * Math.PI + (rand() - 0.5) * 0.18, r = envelope(t) * 1.05 + (rand() - 0.5) * 0.25;
    sTp[i * 3] = Math.cos(a) * r; sTp[i * 3 + 1] = THREE.MathUtils.lerp(TREE.bottom + 0.15, TREE.top - 0.15, t) + (rand() - 0.5) * 0.14; sTp[i * 3 + 2] = Math.sin(a) * r;
    scatterPoint(rand, tmp, 9, 18.5); sSp[i * 3] = tmp.x; sSp[i * 3 + 1] = tmp.y; sSp[i * 3 + 2] = tmp.z;
    sMeta[i * 3] = rand(); sMeta[i * 3 + 1] = strand; sMeta[i * 3 + 2] = p;
  }
  const spiral = mkCloud(
    sTp, sSp, sMeta, 3,
    { uForm: { value: 0 }, uTime: { value: 0 }, uPxScale: pxScale, uColA: { value: new THREE.Color(THEMES[0].spiral[0]) }, uColB: { value: new THREE.Color(THEMES[0].spiral[1]) } },
    `attribute vec3 aScatter, aMeta; uniform float uForm, uTime, uPxScale; uniform vec3 uColA, uColB; varying vec3 vC; varying float vP; ${MORPH_GLSL}
     void main(){ vec4 mv = modelViewMatrix * vec4(morphPos(position, aScatter, aMeta.x, uForm, uTime), 1.0); gl_Position = projectionMatrix * mv; vP = .45 + .75 * pow(fract(aMeta.z - uTime * .24 + aMeta.y * .5), 3.); vC = mix(uColA, uColB, aMeta.y); gl_PointSize = clamp((.15 + .14 * vP) * uPxScale / max(1.0, -mv.z), 1.8, 16.0); }`,
    'varying vec3 vC; varying float vP; void main(){ vec2 u=gl_PointCoord-.5; float d2=dot(u,u)*4.; if(d2>1.)discard; float a=pow(1.-d2,1.2)*vP; gl_FragColor=vec4(vC*a*1.15,a); }',
  );

  // 5. Top glowing star
  const starGroup = new THREE.Group();
  starGroup.position.set(0, TREE.starY, 0);
  const starGeo = new THREE.ExtrudeGeometry(starShape(0.82, 0.34), { depth: 0.2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 }).center();
  const starMat = new THREE.MeshStandardMaterial({ color: THEMES[0].star, emissive: THEMES[0].star, emissiveIntensity: 1.85, metalness: 0.85, roughness: 0.18 });
  const glowTex = makeCanvasTex(256, (ctx) => {
    const grd = ctx.createRadialGradient(128, 128, 2, 128, 128, 120);
    grd.addColorStop(0, 'rgba(255,250,225,1)'); grd.addColorStop(0.18, 'rgba(255,215,120,.85)');
    grd.addColorStop(0.5, 'rgba(255,170,60,.25)'); grd.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 256, 256);
    ctx.translate(128, 128);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      const sp = ctx.createLinearGradient(-115, 0, 115, 0);
      sp.addColorStop(0, 'rgba(255,230,160,0)'); sp.addColorStop(0.5, i & 1 ? 'rgba(255,225,150,.35)' : 'rgba(255,245,210,.75)'); sp.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = sp; ctx.fillRect(-115, i & 1 ? -1.5 : -3, 230, i & 1 ? 3 : 6);
    }
  });
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: THEMES[0].star, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 });
  starGroup.add(new THREE.Mesh(starGeo, starMat), new THREE.Sprite(glowMat));
  starGroup.children[1].scale.set(4.8, 4.8, 1);

  // 6. Ornaments + instanced gifts (40x fewer gift draw calls!)
  const makeRecs = (n, tMin, tSpan, rMin, rSpan, sMin, sSpan) => Array.from({ length: n }, () => {
    const t = tMin + Math.pow(rand(), 1.1) * tSpan;
    const a = rand() * Math.PI * 2;
    const r = envelope(t) * (rMin + rand() * rSpan);
    return {
      tp: new THREE.Vector3(Math.cos(a) * r, THREE.MathUtils.lerp(TREE.bottom + 0.25, TREE.top - 0.55, t), Math.sin(a) * r),
      sp: scatterPoint(rand, new THREE.Vector3(), 8, 18.5),
      seed: rand(), sx: sMin + rand() * sSpan, sy: 0, sz: 0,
      colorSlot: (rand() * 5) | 0, baseYaw: -a + Math.PI * 0.5,
      rotAxis: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
      rotSpeed: 0.6 + rand() * 1.4,
    };
  });

  const baubles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.88, roughness: 0.16, envMapIntensity: 1.35 }), 170);
  const baubleRecs = makeRecs(170, 0.04, 0.9, 0.78, 0.2, 0.75, 0.55);

  const caneTex = makeCanvasTex(128, (ctx) => {
    ctx.fillStyle = '#f4f0ea'; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#bd1524';
    for (let i = -128; i < 256; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 16, 0); ctx.lineTo(i + 144, 128); ctx.lineTo(i + 128, 128); ctx.fill();
    }
  }, 5);
  const canes = new THREE.InstancedMesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.34, 0), new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0.08, 0.28, 0), new THREE.Vector3(0.22, 0.26, 0), new THREE.Vector3(0.24, 0.14, 0)]), 18, 0.055, 8, false),
    new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.3, metalness: 0.15 }),
    32,
  );
  const caneRecs = makeRecs(32, 0.08, 0.78, 0.86, 0.1, 0.9, 0.3);

  const minis = new THREE.InstancedMesh(
    new THREE.ExtrudeGeometry(starShape(0.22, 0.09), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 }).center(),
    new THREE.MeshStandardMaterial({ color: '#ffd36b', emissive: '#ffaa33', emissiveIntensity: 0.6, metalness: 0.9, roughness: 0.2 }),
    48,
  );
  const miniRecs = makeRecs(48, 0.1, 0.84, 0.88, 0.1, 0.8, 0.45);

  // Gifts: 2 InstancedMeshes (16 boxes + 16 merged ribbon/bows)
  const giftTex = makeCanvasTex(128, (ctx) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = 'rgba(255,235,175,0.42)';
    for (let i = 0; i < 128; i += 24) ctx.fillRect(i, 0, 8, 128);
  });
  const giftBoxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ map: giftTex, roughness: 0.55, metalness: 0.1 }), 16);
  const rA = new THREE.BoxGeometry(1.03, 1.03, 0.13);
  const rB = new THREE.BoxGeometry(0.13, 1.03, 1.03);
  const b1 = new THREE.TorusGeometry(0.11, 0.032, 8, 14).rotateY(Math.PI * 0.25).translate(-0.08, 0.56, 0);
  const b2 = new THREE.TorusGeometry(0.11, 0.032, 8, 14).rotateY(-Math.PI * 0.25).translate(0.08, 0.56, 0);
  const giftRibbons = new THREE.InstancedMesh(mergeGeometries([rA, rB, b1, b2]), new THREE.MeshStandardMaterial({ color: '#f0c869', roughness: 0.25, metalness: 0.8 }), 16);
  [rA, rB, b1, b2].forEach((g) => g.dispose());

  const giftColors = ['#a81824', '#1b6644', '#245294', '#982c4d'].map((h) => new THREE.Color(h));
  const giftRecs = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const r = 2.0 + rand() * 3.1;
    const h = 0.45 + rand() * 0.5;
    giftBoxes.setColorAt(i, giftColors[i % giftColors.length]);
    return {
      tp: new THREE.Vector3(Math.cos(a) * r, h * 0.5 + 0.02, Math.sin(a) * r),
      sp: scatterPoint(rand, new THREE.Vector3(), 10, 18.5),
      seed: rand(), sx: 0.65 + rand() * 0.55, sy: h, sz: 0.65 + rand() * 0.55,
      baseYaw: rand() * Math.PI * 2,
      rotAxis: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
      rotSpeed: 0.45 + rand() * 0.9,
    };
  });
  if (giftBoxes.instanceColor) giftBoxes.instanceColor.needsUpdate = true;

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.62, 3.6, 12).translate(0, 1.8, 0),
    new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.95, metalness: 0.02 }),
  );

  group.add(trunk, foliage, lights, spiral, starGroup, baubles, canes, minis, giftBoxes, giftRibbons);

  let form = 0;
  let targetForm = 0;
  let settled = false;

  const targetStar = new THREE.Color(THEMES[0].star);
  const targetSpA = new THREE.Color(THEMES[0].spiral[0]);
  const targetSpB = new THREE.Color(THEMES[0].spiral[1]);
  const targetLights = THEMES[0].lights.map((c) => new THREE.Color(c));
  const targetOrns = THEMES[0].ornaments.map((c) => new THREE.Color(c));
  const curOrns = targetOrns.map((c) => c.clone());

  const dummy = new THREE.Object3D();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const baseQuat = new THREE.Quaternion();
  const euler = new THREE.Euler();

  function applyBaubleColors() {
    for (let i = 0; i < baubleRecs.length; i++) baubles.setColorAt(i, curOrns[baubleRecs[i].colorSlot]);
    if (baubles.instanceColor) baubles.instanceColor.needsUpdate = true;
  }
  applyBaubleColors();

  function updateInstanced(time) {
    for (const [mesh, recs, kind] of [[baubles, baubleRecs, 0], [canes, caneRecs, 1], [minis, miniRecs, 1]]) {
      for (let i = 0; i < recs.length; i++) {
        const rec = recs[i];
        const e = morphCPU(tmpPos, rec.tp, rec.sp, rec.seed, form, time);
        dummy.position.copy(tmpPos);
        if (kind === 0) {
          dummy.quaternion.setFromAxisAngle(rec.rotAxis, time * rec.rotSpeed * (1 - e));
        } else {
          baseQuat.setFromEuler(euler.set(0, rec.baseYaw, 0));
          dummy.quaternion.copy(baseQuat).slerp(tmpQuat.setFromAxisAngle(rec.rotAxis, time * rec.rotSpeed), 1 - e);
        }
        dummy.scale.setScalar(rec.sx * THREE.MathUtils.lerp(0.85, 1, e));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < giftRecs.length; i++) {
      const rec = giftRecs[i];
      const e = morphCPU(tmpPos, rec.tp, rec.sp, rec.seed, form, time);
      dummy.position.copy(tmpPos);
      baseQuat.setFromEuler(euler.set(0, rec.baseYaw, 0));
      dummy.quaternion.copy(baseQuat).slerp(tmpQuat.setFromAxisAngle(rec.rotAxis, time * rec.rotSpeed), 1 - e);
      const s = THREE.MathUtils.lerp(0.75, 1, e);
      dummy.scale.set(rec.sx * s, rec.sy * s, rec.sz * s);
      dummy.updateMatrix();
      giftBoxes.setMatrixAt(i, dummy.matrix);
      giftRibbons.setMatrixAt(i, dummy.matrix);
    }
    giftBoxes.instanceMatrix.needsUpdate = true;
    giftRibbons.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    starGroup,
    get form() { return form; },
    get targetForm() { return targetForm; },
    setTargetForm(v) {
      const nv = THREE.MathUtils.clamp(v, 0, 1);
      if (nv !== targetForm) settled = false;
      targetForm = nv;
    },
    setFormImmediate(v) {
      form = targetForm = THREE.MathUtils.clamp(v, 0, 1);
      settled = false;
      updateInstanced(0);
      if (form === 1) settled = true;
    },
    setTheme(theme) {
      targetStar.set(theme.star);
      targetSpA.set(theme.spiral[0]);
      targetSpB.set(theme.spiral[1]);
      theme.lights.forEach((c, i) => targetLights[i].set(c));
      theme.ornaments.forEach((c, i) => targetOrns[i].set(c));
    },
    update(dt, time) {
      form += (targetForm - form) * (1 - Math.exp(-dt * 2.8));
      if (targetForm === 1 && form > 0.9995) form = 1;

      foliage.material.uniforms.uForm.value = lights.material.uniforms.uForm.value = spiral.material.uniforms.uForm.value = form;
      foliage.material.uniforms.uTime.value = lights.material.uniforms.uTime.value = spiral.material.uniforms.uTime.value = time;

      const ck = 1 - Math.exp(-dt * 3.5);
      starMat.color.lerp(targetStar, ck);
      starMat.emissive.lerp(targetStar, ck);
      glowMat.color.lerp(targetStar, ck);
      spiral.material.uniforms.uColA.value.lerp(targetSpA, ck);
      spiral.material.uniforms.uColB.value.lerp(targetSpB, ck);
      for (let i = 0; i < 4; i++) lights.material.uniforms.uCols.value[i].lerp(targetLights[i], ck);

      let ornChanged = false;
      for (let i = 0; i < 5; i++) {
        const c = curOrns[i], t = targetOrns[i];
        if (Math.abs(c.r - t.r) + Math.abs(c.g - t.g) + Math.abs(c.b - t.b) > 1e-4) {
          c.lerp(t, ck);
          ornChanged = true;
        }
      }
      if (ornChanged) applyBaubleColors();

      const trunkScale = THREE.MathUtils.smoothstep(form, 0.35, 0.95);
      trunk.scale.setScalar(trunkScale);
      trunk.visible = trunkScale > 0.01;

      const starVis = THREE.MathUtils.smoothstep(form, 0.45, 0.98);
      starGroup.scale.setScalar(Math.max(0.001, starVis * (1 + 0.08 * Math.sin(time * 2.6))));
      starGroup.position.y = THREE.MathUtils.lerp(TREE.starY + 3.5, TREE.starY, starVis);
      glowMat.opacity = starVis * (0.8 + 0.15 * Math.sin(time * 3.2));

      // Skip all 266 CPU ornament/gift matrix transforms once resting cleanly in TREE state
      if (!settled) {
        updateInstanced(time);
        if (form === 1 && targetForm === 1) settled = true;
      }
    },
  };
}
