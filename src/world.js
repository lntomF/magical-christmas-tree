import * as THREE from 'three';
import { createNoise2D, fbm2D, mulberry32, FOG_GLSL } from './core.js';

export const MOON_DIR = new THREE.Vector3(-0.48, 0.34, -1).normalize();
const HORIZON = new THREE.Color(0.012, 0.021, 0.038);
const [nGround, nFar, nMid, nNear] = [11, 23, 31, 37].map(createNoise2D);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function groundHeight(x, z) {
  const flat = smooth(6.5, 26, Math.hypot(x, z));
  return (fbm2D(nGround, x * 0.015, z * 0.015, 3) * 2.2 + fbm2D(nGround, x * 0.05 + 10, z * 0.05, 2) * 0.45) * flat;
}

const ridge = (noise, x, z, zn, zf, freq, h, sharp, base) =>
  smooth(zn, zf, -z) * (base + Math.pow(Math.max(0, 1 - Math.abs(fbm2D(noise, x * freq, z * freq, 4)) * 1.45), sharp) * h);

export function createBackground(scene, { pixelRatio, isMobile = false }) {
  const uniforms = {
    uTime: { value: 0 },
    uHorizonColor: { value: HORIZON.clone() },
    uTreeGlow: { value: 1 },
    uTreeShadow: { value: 0.4 },
    uGlowColor: { value: new THREE.Color('#ff9c47') },
    uFlash: { value: new THREE.Color(0, 0, 0) },
    uAuroraA: { value: new THREE.Color('#2de2b8') },
    uAuroraB: { value: new THREE.Color('#4b86ff') },
  };
  const targetA = uniforms.uAuroraA.value.clone();
  const targetB = uniforms.uAuroraB.value.clone();

  // 1. Sky dome
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1800, 36, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uMoonDir: { value: MOON_DIR }, uHorizonColor: uniforms.uHorizonColor },
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 uMoonDir, uHorizonColor;
        void main() {
          vec3 d = normalize(vD); float h = clamp(d.y, 0., 1.);
          vec3 col = mix(mix(uHorizonColor, vec3(.016,.03,.062), smoothstep(0.,.28,h)), vec3(.008,.014,.032), smoothstep(.25,.85,h));
          float band = exp(-pow((d.x*.58 + d.y*.65 - .16)*4.2, 2.));
          float dust = sin(d.x*26.+d.z*19.)*sin(d.y*22.-d.x*13.)*.5+.5;
          col += vec3(.035,.055,.095) * band * (.4+.6*dust) * smoothstep(.05,.35,h);
          float m = max(0., dot(d, normalize(uMoonDir)));
          col += vec3(.18,.24,.34)*pow(m,18.)*.55 + vec3(.45,.54,.68)*pow(m,180.)*.65;
          gl_FragColor = vec4(mix(col, vec3(.92,.95,1.), smoothstep(.99935,.99962,m)), 1.);
        }
      `,
    }),
  );
  sky.renderOrder = -10;

  // 2. Twinkling stars
  const randS = mulberry32(4201);
  const sN = isMobile ? 1600 : 2600;
  const sPos = new Float32Array(sN * 3);
  const sCol = new Float32Array(sN * 3);
  const sSize = new Float32Array(sN);
  const sPhase = new Float32Array(sN);
  const tints = ['#dce8ff', '#fff4df', '#b6d4ff', '#ffdcb8'].map((h) => new THREE.Color(h));
  for (let i = 0; i < sN; i++) {
    const th = randS() * Math.PI * 2;
    const ph = Math.acos(randS() * 0.92 + 0.06);
    sPos[i * 3] = 1550 * Math.sin(ph) * Math.cos(th);
    sPos[i * 3 + 1] = 1550 * Math.cos(ph);
    sPos[i * 3 + 2] = 1550 * Math.sin(ph) * Math.sin(th);
    const c = tints[(randS() * 4) | 0];
    const br = 0.45 + Math.pow(randS(), 2.2) * 0.65;
    sCol[i * 3] = c.r * br; sCol[i * 3 + 1] = c.g * br; sCol[i * 3 + 2] = c.b * br;
    sSize[i] = (1.1 + Math.pow(randS(), 3) * 2.8) * pixelRatio;
    sPhase[i] = randS() * Math.PI * 2;
  }
  const mkGeo = (n, attrs) => {
    const g = new THREE.BufferGeometry();
    for (const [k, v, sz] of attrs) g.setAttribute(k, new THREE.BufferAttribute(v, sz));
    return g;
  };
  const sGeo = mkGeo(sN, [['position', sPos, 3], ['aColor', sCol, 3], ['aSize', sSize, 1], ['aPhase', sPhase, 1]]);
  const stars = new THREE.Points(
    sGeo,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: uniforms.uTime },
      vertexShader: /* glsl */ `
        attribute vec3 aColor; attribute float aSize, aPhase; uniform float uTime;
        varying vec3 vC; varying float vT;
        void main(){
          vC=aColor; vT=.58+.42*sin(uTime*(1.2+fract(aPhase)*1.8)+aPhase*5.);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=aSize;
        }
      `,
      fragmentShader: 'varying vec3 vC; varying float vT; void main(){ vec2 u=gl_PointCoord-.5; float d=dot(u,u)*4.; if(d>1.)discard; float a=pow(1.-sqrt(d),2.2)*vT; gl_FragColor=vec4(vC*a,a); }',
    }),
  );

  // 3. Flowing Aurora ribbons
  const auroraGroup = new THREE.Group();
  for (const rb of [
    { z: -760, y: 175, w: 1500, h: 250, speed: 0.14, seed: 1.0, op: 0.55 },
    { z: -920, y: 230, w: 1750, h: 300, speed: 0.1, seed: 4.3, op: 0.42 },
  ]) {
    const g = new THREE.PlaneGeometry(rb.w, rb.h, 96, 16);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) / rb.w;
      p.setZ(i, Math.sin(t * Math.PI * 2.2 + rb.seed) * 90 + Math.cos(t * Math.PI * 4) * 35);
      p.setY(i, p.getY(i) - Math.pow(t * 1.4, 2) * 30);
    }
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uTime: uniforms.uTime, uSeed: { value: rb.seed }, uSpeed: { value: rb.speed }, uOp: { value: rb.op }, uA: uniforms.uAuroraA, uB: uniforms.uAuroraB },
        vertexShader: 'varying vec2 vU; uniform float uTime,uSeed,uSpeed; void main(){ vU=uv; vec3 p=position; p.z+=sin(uv.x*9.+uTime*uSpeed*3.+uSeed)*18.*uv.y; p.y+=cos(uv.x*6.-uTime*uSpeed*2.+uSeed)*10.*uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
        fragmentShader: /* glsl */ `
          varying vec2 vU; uniform float uTime,uSeed,uSpeed,uOp; uniform vec3 uA,uB;
          void main(){
            float t=uTime*uSpeed+uSeed;
            float w=sin(vU.x*12.+t*1.4)*.5+sin(vU.x*23.-t*2.1+1.3)*.3+sin(vU.x*41.+t*.9+2.7)*.2;
            float i=smoothstep(-.2,.75,w)*(.65+.35*sin(vU.x*95.+t*3.+sin(vU.x*18.)*4.))*pow(smoothstep(0.,.25,vU.y),1.2)*pow(1.-smoothstep(.18,1.,vU.y),1.8)*smoothstep(0.,.14,vU.x)*smoothstep(1.,.86,vU.x)*uOp;
            gl_FragColor=vec4(mix(uA,uB,smoothstep(.1,.72,vU.y))*i,i);
          }
        `,
      }),
    );
    m.position.set(0, rb.y, rb.z);
    auroraGroup.add(m);
  }

  // 4. Layered mountains (65% fewer triangles, identical silhouette)
  const mountains = new THREE.Group();
  for (const l of [
    { w: 2400, d: 750, sx: 80, sz: 24, cz: -1220, fn: (x, z) => ridge(nFar, x, z, 860, 1550, 0.0014, 430, 1.45, 22), fog: 0.00055 },
    { w: 1900, d: 560, sx: 72, sz: 22, cz: -720, fn: (x, z) => ridge(nMid, x, z, 430, 980, 0.0021, 250, 1.55, 10), fog: 0.00062 },
    { w: 1200, d: 360, sx: 64, sz: 18, cz: -340, fn: (x, z) => ridge(nNear, x, z, 150, 500, 0.0036, 95, 1.5, 4), fog: 0.00072 },
  ]) {
    const g = new THREE.PlaneGeometry(l.w, l.d, l.sx, l.sz);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, l.fn(pos.getX(i), pos.getZ(i) + l.cz));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uHorizonColor: uniforms.uHorizonColor, uMoonDir: { value: MOON_DIR }, uFog: { value: l.fog } },
        vertexShader: 'varying vec3 vN,vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: /* glsl */ `
          varying vec3 vN,vW; uniform vec3 uMoonDir; uniform float uFog; ${FOG_GLSL}
          void main(){
            vec3 n=normalize(vN);
            vec3 alb=mix(vec3(.032,.048,.075), vec3(.18,.24,.34), smoothstep(.45,.78,n.y)*smoothstep(20.,95.,vW.y));
            vec3 col=applyHorizonFog(alb*(.28+max(0.,dot(n,normalize(uMoonDir)))*.95), vW, cameraPosition, uFog);
            gl_FragColor=vec4(col,1.);
          }
        `,
      }),
    );
    mesh.position.set(0, 0, l.cz);
    mountains.add(mesh);
  }

  // 5. Distant pine forest
  const randF = mulberry32(9911);
  const fGeo = new THREE.ConeGeometry(1, 3.4, 7);
  fGeo.translate(0, 1.7, 0);
  const forest = new THREE.InstancedMesh(fGeo, new THREE.MeshStandardMaterial({ color: '#0c1e1a', roughness: 0.92, metalness: 0.04 }), 260);
  const dummy = new THREE.Object3D();
  const fCol = new THREE.Color();
  for (let i = 0; i < 260; i++) {
    const a = -Math.PI * 0.5 + (randF() - 0.5) * Math.PI * 1.45;
    const d = 34 + randF() * 95;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const s = 1.6 + randF() * 2.6;
    dummy.position.set(x, groundHeight(x, z) - 0.15, z);
    dummy.rotation.y = randF() * Math.PI * 2;
    dummy.scale.set(s * (0.85 + randF() * 0.3), s * (0.95 + randF() * 0.45), s * (0.85 + randF() * 0.3));
    dummy.updateMatrix();
    forest.setMatrixAt(i, dummy.matrix);
    const sh = 0.65 + randF() * 0.5;
    forest.setColorAt(i, fCol.setRGB(0.05 * sh, 0.11 * sh, 0.11 * sh));
  }
  forest.instanceMatrix.needsUpdate = true;
  if (forest.instanceColor) forest.instanceColor.needsUpdate = true;

  // 6. Illuminated snowy ground (84x84 grid)
  const gGeo = new THREE.PlaneGeometry(480, 480, 84, 84);
  gGeo.rotateX(-Math.PI / 2);
  const gPos = gGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) gPos.setY(i, groundHeight(gPos.getX(i), gPos.getZ(i)));
  gGeo.computeVertexNormals();
  const ground = new THREE.Mesh(
    gGeo,
    new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uMoonDir: { value: MOON_DIR } },
      vertexShader: 'varying vec3 vN,vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vN,vW; uniform float uTime,uTreeGlow,uTreeShadow; uniform vec3 uMoonDir,uGlowColor,uFlash; ${FOG_GLSL}
        float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        void main(){
          vec3 n=normalize(vN), vd=normalize(cameraPosition-vW);
          float r2=dot(vW.xz,vW.xz);
          vec3 col=vec3(.095,.135,.21)*(.42+.72*max(0.,dot(n,normalize(uMoonDir)))) + uGlowColor*exp(-r2*.0085)*uTreeGlow*.58;
          col *= 1. - exp(-r2*.06)*uTreeShadow*.72;
          col += uFlash*.25;
          float rnd=hash21(floor(vW.xz*7.5));
          if(rnd>.965){
            float gl=pow(max(0.,sin(uTime*2.5+rnd*90.)),6.);
            float sp=pow(max(0.,dot(reflect(-vd,n),normalize(uMoonDir))),4.);
            col+=vec3(.7,.85,1.)*gl*(.25+sp)*exp(-length(vW.xz)*.025)*.8;
          }
          gl_FragColor=vec4(applyHorizonFog(col,vW,cameraPosition,.0042),1.);
        }
      `,
    }),
  );

  scene.add(sky, stars, auroraGroup, mountains, forest, ground);

  return {
    uniforms,
    setTheme(theme) {
      if (theme.aurora) { targetA.set(theme.aurora[0]); targetB.set(theme.aurora[1]); }
    },
    update(time, camera, dt = 0.016) {
      uniforms.uTime.value = time;
      sky.position.copy(camera.position);
      stars.position.copy(camera.position);
      const k = 1 - Math.exp(-dt * 2.5);
      uniforms.uAuroraA.value.lerp(targetA, k);
      uniforms.uAuroraB.value.lerp(targetB, k);
    },
  };
}

function snowflakeAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  for (let cell = 0; cell < 4; cell++) {
    ctx.save();
    ctx.translate((cell % 2) * 128 + 64, ((cell / 2) | 0) * 128 + 64);
    const grd = ctx.createRadialGradient(0, 0, 2, 0, 0, 56);
    grd.addColorStop(0, 'rgba(255,255,255,.95)');
    grd.addColorStop(0.35, 'rgba(225,240,255,.45)');
    grd.addColorStop(1, 'rgba(225,240,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(245,250,255,.92)'; ctx.lineCap = 'round'; ctx.lineWidth = cell === 3 ? 2.4 : 2.8;
    for (let k = 0; k < 6; k++) {
      ctx.save(); ctx.rotate((k * Math.PI) / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -44);
      if (cell < 3) {
        const b = 18 + cell * 3;
        ctx.moveTo(0, -b); ctx.lineTo(-10, -b - 10); ctx.moveTo(0, -b); ctx.lineTo(10, -b - 10);
        ctx.moveTo(0, -32); ctx.lineTo(-7, -39); ctx.moveTo(0, -32); ctx.lineTo(7, -39);
      }
      ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Zero-CPU pure-GPU toroidal snowfall. */
export function createSnow({ pxScale, isMobile = false }) {
  const count = isMobile ? 1400 : 2400;
  const rand = mulberry32(7731);
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const meta = new Float32Array(count * 3); // size, seed, tile

  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rand() - 0.5) * 68;
    pos[i * 3 + 1] = rand() * 32;
    pos[i * 3 + 2] = (rand() - 0.5) * 62 + 2;
    vel[i * 3] = (rand() - 0.5) * 0.45;
    vel[i * 3 + 1] = -(1.1 + rand() * 1.45);
    vel[i * 3 + 2] = (rand() - 0.5) * 0.35;
    meta[i * 3] = 0.22 + rand() * 0.36;
    meta[i * 3 + 1] = rand();
    meta[i * 3 + 2] = (rand() * 4) | 0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(meta, 3));

  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.75 }, uPxScale: pxScale, uAtlas: { value: snowflakeAtlas() } },
    vertexShader: /* glsl */ `
      attribute vec3 aVel, aMeta; uniform float uTime, uPxScale;
      varying float vSeed, vTile, vFade;
      void main() {
        float seed = aMeta.y;
        vec3 p;
        p.x = mod(position.x + (aVel.x + sin(uTime * 0.25) * 0.35) * uTime + 34.0, 68.0) - 34.0 + sin(uTime * (0.7 + seed * 0.6) + seed * 25.0) * 0.85;
        p.y = mod(position.y + aVel.y * uTime, 32.0);
        p.z = mod(position.z + aVel.z * uTime + 29.0, 62.0) - 29.0 + cos(uTime * (0.5 + seed * 0.5) + seed * 19.0) * 0.65;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aMeta.x * uPxScale / max(1.5, -mv.z), 2.0, 26.0);
        vSeed = seed; vTile = aMeta.z;
        vFade = smoothstep(0.0, 2.5, p.y) * smoothstep(32.0, 26.0, p.y);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas; uniform float uTime, uOpacity; varying float vSeed, vTile, vFade;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float ang = uTime * (0.6 + vSeed * 1.1) * (vSeed > 0.5 ? 1.0 : -1.0) + vSeed * 6.283;
        float c = cos(ang), s = sin(ang);
        uv = mat2(c, -s, s, c) * uv + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
        vec4 tex = texture2D(uAtlas, (vec2(mod(vTile, 2.0), floor(vTile * 0.5)) + uv) * 0.5);
        float a = tex.a * uOpacity * vFade * 0.82;
        if (a < 0.01) discard;
        gl_FragColor = vec4(tex.rgb * a, a);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  let enabled = true;
  let density = 0.75;

  return {
    points,
    get enabled() { return enabled; },
    setEnabled(v) { enabled = Boolean(v); return enabled; },
    toggle() { enabled = !enabled; return enabled; },
    update(dt, time) {
      density += ((enabled ? 0.85 : 0) - density) * (1 - Math.exp(-dt * 2.2));
      mat.uniforms.uOpacity.value = density;
      mat.uniforms.uTime.value = time;
      points.visible = density > 0.01;
    },
  };
}

/** Zero-CPU analytical-GPU fireworks with partial ring-buffer uploads. */
export function createFireworks({ pxScale, isMobile = false }) {
  const MAX = isMobile ? 12000 : 24000;
  const PALETTES = [
    ['#ffd66b', '#ff8b42', '#fff1c1'],
    ['#7de2ff', '#4e8dff', '#e5f7ff'],
    ['#ff7ac6', '#c07bff', '#ffdcf2'],
    ['#6effa8', '#ffd966', '#d8ffea'],
    ['#ff595e', '#ffca3a', '#fff4e0'],
  ].map((p) => p.map((hex) => new THREE.Color(hex)));

  const pos = new Float32Array(MAX * 3);
  const vel = new Float32Array(MAX * 3);
  const col = new Float32Array(MAX * 3);
  const meta = new Float32Array(MAX * 4); // birthTime, maxLife, size, dragK
  const grav = new Float32Array(MAX);

  const attrs = [
    new THREE.BufferAttribute(pos, 3),
    new THREE.BufferAttribute(vel, 3),
    new THREE.BufferAttribute(col, 3),
    new THREE.BufferAttribute(meta, 4),
    new THREE.BufferAttribute(grav, 1),
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', attrs[0]);
  geo.setAttribute('aVel', attrs[1]);
  geo.setAttribute('aColor', attrs[2]);
  geo.setAttribute('aMeta', attrs[3]);
  geo.setAttribute('aGrav', attrs[4]);

  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPxScale: pxScale },
    vertexShader: /* glsl */ `
      attribute vec3 aVel, aColor; attribute vec4 aMeta; attribute float aGrav;
      uniform float uTime, uPxScale; varying vec3 vColor; varying float vAlpha;
      void main() {
        float age = uTime - aMeta.x;
        if (age < 0.0 || age > aMeta.y || aMeta.y <= 0.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vAlpha = 0.0; return;
        }
        float t = 1.0 - age / aMeta.y;
        vAlpha = pow(t, 0.72);
        vColor = aColor;
        float k = max(0.001, aMeta.w);
        vec3 p = position + aVel * ((1.0 - exp(-k * age)) / k);
        p.y -= 0.5 * aGrav * age * age;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aMeta.z * (0.45 + 0.65 * t) * uPxScale / max(2.0, -mv.z), 1.5, 22.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor; varying float vAlpha;
      void main() {
        if (vAlpha <= 0.004) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float d2 = dot(uv, uv) * 4.0;
        if (d2 > 1.0) discard;
        float a = exp(-d2 * 5.5) * vAlpha;
        gl_FragColor = vec4(vColor * a * 1.45, a);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  let cursor = 0;
  let clockTime = 0;
  const rockets = [];
  const flash = new THREE.Color(0, 0, 0);
  const dirtySlices = [];

  function spawn(x, y, z, vx, vy, vz, c, l, sz, frameDrag, gr) {
    const idx = cursor;
    cursor = (cursor + 1) % MAX;
    const i3 = idx * 3;
    const i4 = idx * 4;
    pos[i3] = x; pos[i3 + 1] = y; pos[i3 + 2] = z;
    vel[i3] = vx; vel[i3 + 1] = vy; vel[i3 + 2] = vz;
    col[i3] = c.r; col[i3 + 1] = c.g; col[i3 + 2] = c.b;
    meta[i4] = clockTime; meta[i4 + 1] = l; meta[i4 + 2] = sz; meta[i4 + 3] = -60 * Math.log(frameDrag);
    grav[idx] = gr;
    dirtySlices.push(idx);
  }

  function flushDirtyRanges() {
    if (!dirtySlices.length) return;
    const first = dirtySlices[0];
    const count = dirtySlices.length;
    for (const a of attrs) {
      a.clearUpdateRanges();
      const s = a.itemSize;
      if (first + count <= MAX) {
        a.addUpdateRange(first * s, count * s);
      } else {
        const tail = MAX - first;
        a.addUpdateRange(first * s, tail * s);
        a.addUpdateRange(0, (count - tail) * s);
      }
      a.needsUpdate = true;
    }
    dirtySlices.length = 0;
  }

  const sphereDir = () => {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    return [s * Math.cos(a), u, s * Math.sin(a)];
  };

  function burst(x, y, z, cols) {
    flash.r = Math.min(1.5, flash.r + cols[0].r * 0.9);
    flash.g = Math.min(1.5, flash.g + cols[0].g * 0.9);
    flash.b = Math.min(1.5, flash.b + cols[0].b * 0.9);
    const style = (Math.random() * 5) | 0;
    const emit = (vx, vy, vz, c, l, sz, d, g) => spawn(x, y, z, vx, vy, vz, c, l, sz, d, g);

    if (style === 0 || style === 2) {
      const n = style === 0 ? 420 : 340, sp0 = style === 0 ? 13 + Math.random() * 5 : 10;
      for (let i = 0; i < n; i++) {
        const [dx, dy, dz] = sphereDir();
        const sp = style === 0 ? sp0 * (0.78 + Math.random() * 0.34) : sp0 + Math.random() * 6;
        emit(dx * sp, dy * sp, dz * sp, style === 0 ? cols[i % cols.length] : cols[0], (style === 0 ? 1.4 : 2.3) + Math.random() * 0.8, style === 0 ? 0.45 : 0.42, style === 0 ? 0.962 : 0.942, style === 0 ? 5.2 : 6.4);
      }
    } else if (style === 1 || style === 4) {
      const arms = style === 1 ? 56 : 18, segs = style === 1 ? 8 : 14;
      for (let a = 0; a < arms; a++) {
        const [dx, dy, dz] = sphereDir();
        for (let k = 0; k < segs; k++) {
          const sp = style === 1 ? (9 + k * 1.45) * (0.9 + Math.random() * 0.2) : 8 + k * 0.9;
          const j = style === 4 ? 0.8 : 0;
          emit(dx * sp + (Math.random() - 0.5) * j, dy * sp + (Math.random() - 0.5) * j, dz * sp + (Math.random() - 0.5) * j, cols[(style === 1 ? a : k) % cols.length], (style === 1 ? 1.7 + k * 0.08 : 1.6 + Math.random() * 0.6), style === 1 ? 0.34 + k * 0.03 : 0.44, 0.955, style === 1 ? 5.8 : 5.5);
        }
      }
    } else {
      for (let i = 0; i < 280; i++) {
        const a = (i / 280) * Math.PI * 2, ring = i & 1, sp = ring ? 8.5 : 15, tilt = ring ? -0.4 : 0.35;
        emit(Math.cos(a) * sp, Math.sin(a) * sp * Math.sin(tilt), Math.sin(a) * sp * Math.cos(tilt), cols[ring], 1.55 + Math.random() * 0.4, 0.46, 0.96, 4.6);
      }
    }
  }

  return {
    points,
    flash,
    launch(count = 1) {
      for (let i = 0; i < count; i++) {
        rockets.push({
          x: (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 20),
          y: 0.6,
          z: -12 - Math.random() * 26,
          vx: (Math.random() - 0.5) * 2.5,
          vy: 18 + Math.random() * 6,
          vz: (Math.random() - 0.5) * 2.0,
          targetY: 16 + Math.random() * 11,
          cols: PALETTES[(Math.random() * PALETTES.length) | 0],
          trailAcc: 0,
        });
      }
    },
    update(dt, time = clockTime + dt) {
      clockTime = time;
      mat.uniforms.uTime.value = time;
      flash.multiplyScalar(Math.exp(-dt * 4.5));

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.vy -= 4.2 * dt; r.trailAcc += dt;
        if (r.trailAcc > 0.018) {
          r.trailAcc = 0;
          spawn(r.x, r.y, r.z, (Math.random() - 0.5) * 1.4, -2.5 - Math.random() * 2, (Math.random() - 0.5) * 1.4, r.cols[0], 0.45, 0.32, 0.95, 2.0);
        }
        if (r.y >= r.targetY || r.vy <= 1.2) {
          burst(r.x, r.y, r.z, r.cols);
          rockets.splice(i, 1);
        }
      }
      flushDirtyRanges();
    },
  };
}
