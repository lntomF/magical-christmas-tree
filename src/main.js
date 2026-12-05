import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { THEMES } from './core.js';
import { createBackground, createSnow, createFireworks, MOON_DIR } from './world.js';
import { createTree } from './tree.js';
import { createPhotoCloud } from './photos.js';
import { createMusicController } from './music.js';
import { GestureController, GESTURES } from './gesture.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);

/* ---------------- Renderer, Half-Res Bloom & Environment ---------------- */
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 3000);
const baseCam = new THREE.Vector3(0, 7.6, 25.5);
const lookTarget = new THREE.Vector3(0, 7.0, 0);
camera.position.copy(baseCam);
camera.lookAt(lookTarget);

const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  samples: renderer.capabilities.isWebGL2 ? 4 : 0,
});
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(pixelRatio);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(1, window.innerWidth >> 1), Math.max(1, window.innerHeight >> 1)), 0.5, 0.48, 0.9);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const pxScale = { value: 1 };
const updatePxScale = () => {
  pxScale.value = (window.innerHeight * pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5));
};
updatePxScale();

{
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(
    new THREE.SphereGeometry(12, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h=normalize(vP).y; vec3 c=mix(vec3(.08,.1,.16),vec3(.02,.04,.11),smoothstep(-.2,.8,h)); gl_FragColor=vec4(mix(vec3(.28,.32,.4),c,smoothstep(-.6,-.05,h)),1.); }',
    }),
  ));
  for (const [hex, intensity, x, y, z, r] of [['#ffcb77', 5.5, 4, 3, 5, 1.4], ['#ffd89b', 4, -5, 4, 3, 1.2], ['#9ec4ff', 3.2, -3, 6, -5, 1.6]]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(intensity) }));
    m.position.set(x, y, z);
    envScene.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
}

scene.add(new THREE.HemisphereLight('#7ba6db', '#1b2029', 0.65));
const moonLight = new THREE.DirectionalLight('#bfd6ff', 1.15);
moonLight.position.copy(MOON_DIR).multiplyScalar(40);
const innerGlow = new THREE.PointLight('#ffaa55', 16, 26, 1.6);
innerGlow.position.set(0, 6.2, 0);
scene.add(moonLight, innerGlow);

/* ---------------- Subsystems ---------------- */
const background = createBackground(scene, { pixelRatio });
const tree = createTree({ pxScale });
const photos = createPhotoCloud({ treeGroup: tree.group, camera });
const snow = createSnow({ pxScale });
const fireworks = createFireworks({ pxScale });
scene.add(tree.group, snow.points, fireworks.points);

let mode = 'TREE';
let themeIndex = 0;
let previewDismissed = false;
const show = { on: false, next: 0.4 };

const hud = $('hud');
const toastEl = $('toast');
const camStatusEl = $('cam-status');
const themeChipEl = $('theme-chip');
const gestureIndicatorEl = $('gesture-indicator');
const focusBarEl = $('focus-bar');
const focusCaptionEl = $('focus-caption');
const drawerEl = $('drawer');
const [btnForm, btnFocus, btnSnow, btnFireworks, btnMusic] = ['btn-form', 'btn-focus', 'btn-snow', 'btn-fireworks', 'btn-music'].map($);

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2100);
}

function syncMusicUI() {
  btnMusic.classList.toggle('active', music.isPlaying);
  $('btn-drawer-music').textContent = music.isPlaying ? '⏸ 暂停音乐' : '▶ 播放音乐';
  $('music-track-name').textContent = music.trackName;
}
const music = createMusicController(syncMusicUI);

function updateFocusBar() {
  if (mode === 'FOCUS' && photos.count > 0) {
    photos.clampFocus();
    focusBarEl.hidden = false;
    const cur = photos.getItems()[photos.focusedIndex];
    focusCaptionEl.textContent = `${photos.focusedIndex + 1} / ${photos.count}${cur ? ` · ${cur.caption}` : ''}`;
  } else {
    focusBarEl.hidden = true;
  }
}

function setMode(nextMode, photoIdx = null) {
  mode = nextMode;
  if (mode === 'FOCUS') {
    tree.setTargetForm(0);
    if (typeof photoIdx === 'number' && photoIdx >= 0) photos.focusIndex(photoIdx);
    else if (photos.focusedIndex < 0) photos.focusNext();
  } else {
    tree.setTargetForm(mode === 'TREE' ? 1 : 0);
    photos.unfocus();
  }
  btnForm.classList.toggle('active', mode === 'TREE');
  btnForm.querySelector('span').textContent = mode === 'TREE' ? '树形' : '散开';
  btnFocus.classList.toggle('active', mode === 'FOCUS');
  updateFocusBar();
}

function applyTheme(idx) {
  themeIndex = ((idx % THEMES.length) + THEMES.length) % THEMES.length;
  const t = THEMES[themeIndex];
  tree.setTheme(t);
  background.setTheme(t);
  themeChipEl.querySelector('b').textContent = t.name;
  const sw = themeChipEl.querySelector('.swatch');
  sw.style.background = t.accent;
  sw.style.boxShadow = `0 0 8px ${t.accent}`;
  document.querySelectorAll('.theme-swatch-btn').forEach((el, i) => el.classList.toggle('active', i === themeIndex));
}

const actions = {
  toggleForm() {
    setMode(mode === 'TREE' ? 'SCATTER' : 'TREE');
    showToast(mode === 'TREE' ? '聚成圣诞树' : '星云散开');
  },
  focusOrNext() {
    if (!photos.count) return;
    if (mode !== 'FOCUS') setMode('FOCUS', photos.focusedIndex >= 0 ? photos.focusedIndex : 0);
    else { photos.focusNext(); updateFocusBar(); }
    const cur = photos.getItems()[photos.focusedIndex];
    showToast(`照片 ${photos.focusedIndex + 1} / ${photos.count}${cur ? ` · ${cur.caption}` : ''}`);
  },
  prevPhoto() {
    if (!photos.count) return;
    if (mode !== 'FOCUS') setMode('FOCUS', 0);
    else { photos.focusPrev(); updateFocusBar(); }
    const cur = photos.getItems()[photos.focusedIndex];
    showToast(`照片 ${photos.focusedIndex + 1} / ${photos.count}${cur ? ` · ${cur.caption}` : ''}`);
  },
  exitFocus() {
    if (mode === 'FOCUS') { setMode('SCATTER'); showToast('已退出照片聚焦'); }
  },
  nextTheme() {
    applyTheme(themeIndex + 1);
    showToast(`配色：${THEMES[themeIndex].name}`);
  },
  toggleSnow() {
    const on = snow.toggle();
    btnSnow.classList.toggle('active', on);
    showToast(on ? '飘雪已开启' : '飘雪已暂停');
  },
  toggleFireworks() {
    show.on = !show.on;
    show.next = 0.15;
    btnFireworks.classList.toggle('active', show.on);
    if (show.on) fireworks.launch(2);
    showToast(show.on ? '烟花秀已开启' : '烟花秀已关闭');
  },
  toggleMusic() {
    music.toggle();
    syncMusicUI();
    showToast(music.isPlaying ? `正在播放：${music.trackName}` : '音乐已暂停');
  },
};

/* ---------------- Gesture Control & Preview ---------------- */
let indicatorTimer = null;
const highlightGuide = (code) => document.querySelectorAll('.guide-row').forEach((r) => r.classList.toggle('active', r.dataset.g === code));
function flashIndicator(icon, name) {
  gestureIndicatorEl.querySelector('.g-ico').textContent = icon;
  gestureIndicatorEl.querySelector('.g-name').textContent = name;
  gestureIndicatorEl.classList.add('show');
  clearTimeout(indicatorTimer);
  indicatorTimer = setTimeout(() => gestureIndicatorEl.classList.remove('show'), 1400);
}

function setCamStatus(state, text) {
  camStatusEl.className = `chip ${state}`;
  camStatusEl.querySelector('b').textContent = text;
  if (state === 'ok' && !previewDismissed) {
    gc.setShowPreview(true); $('cam-preview-card').hidden = false; $('toggle-cam-preview').checked = true;
  } else if (state === 'error') {
    gc.setShowPreview(false); $('cam-preview-card').hidden = true; $('toggle-cam-preview').checked = false;
  }
}

const SPIN = 0.2;
const DEAD = 0.06;
const spin = { angle: 0, vel: SPIN, dir: 1, target: SPIN };
const handPos = { x: 0.5, present: false };

const gc = new GestureController({
  video: $('video'),
  previewCanvas: $('cam-preview'),
  onStatus: setCamStatus,
  onGesture(label) {
    const g = GESTURES[label];
    if (g?.name && label !== 'UNKNOWN') flashIndicator(g.icon, g.name);
    if (label === 'FIST') setMode('TREE');
    else if (label === 'OPEN' && (mode === 'FOCUS' || mode === 'TREE')) setMode('SCATTER');
    else if (label === 'PINCH') {
      if (mode !== 'FOCUS') {
        setMode('FOCUS', photos.focusedIndex >= 0 ? photos.focusedIndex : 0);
        const cur = photos.getItems()[photos.focusedIndex];
        showToast(`照片 ${photos.focusedIndex + 1} / ${photos.count}${cur ? ` · ${cur.caption}` : ''}`);
      } else actions.focusOrNext();
    } else if (label === 'ONE') actions.focusOrNext();
    else if (label === 'TWO') actions.nextTheme();
    else if (label === 'ILY') actions.toggleFireworks();
  },
  onCandidate(dominant, stable) {
    const active = dominant && dominant !== 'NONE' && dominant !== 'UNKNOWN' ? dominant : stable;
    if (active && active !== 'NONE' && active !== 'UNKNOWN') {
      highlightGuide(active);
      const g = GESTURES[active];
      if (g) $('cam-live-label').textContent = `${g.icon} ${g.name}`;
    } else {
      highlightGuide('');
      $('cam-live-label').textContent = dominant === 'UNKNOWN' ? '✋ 识别中…' : '手势骨架预览';
    }
  },
  onHand(h) {
    handPos.present = h.present;
    if (h.present) handPos.x = h.x;
    const off = h.present ? h.x - 0.5 : 0;
    const side = Math.abs(off) > DEAD && mode !== 'FOCUS';
    if (side) { spin.dir = Math.sign(off); highlightGuide('GRAB'); }
    spin.target = mode === 'FOCUS' ? 0 : spin.dir * SPIN;
  },
  onSwipe(dir) {
    if (mode !== 'FOCUS') return;
    highlightGuide('ONE');
    flashIndicator(dir === 'left' ? '👈' : '👉', dir === 'left' ? '挥手 · 下一张照片' : '挥手 · 上一张照片');
    if (dir === 'left') actions.focusOrNext(); else actions.prevPhoto();
  },
});

/* ---------------- Pointer, Keyboard & Drawer Wiring ---------------- */
let drag = null;
let downPos = null;
let activePointerId = null;
const ndc = new THREE.Vector2();

canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  activePointerId = e.pointerId;
  drag = { x: e.clientX, t: performance.now() };
  downPos = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== activePointerId) return;
  const now = performance.now();
  const dx = (e.clientX - drag.x) / window.innerWidth;
  spin.angle += dx * 4.2;
  spin.vel = (dx * 4.2) / Math.max(0.001, (now - drag.t) / 1000);
  drag = { x: e.clientX, t: now };
});
const clearDrag = () => { drag = null; downPos = null; activePointerId = null; };
canvas.addEventListener('pointercancel', clearDrag);
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerId !== activePointerId) return;
  const moved = downPos ? Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) : 99;
  clearDrag();
  if (Math.abs(spin.vel) > 0.01) spin.dir = Math.sign(spin.vel);
  spin.target = mode === 'FOCUS' ? 0 : spin.dir * SPIN;
  if (moved < 6) {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    const hitIdx = photos.pickPhoto(ndc, camera);
    if (hitIdx >= 0) {
      if (mode === 'FOCUS' && hitIdx === photos.focusedIndex) actions.focusOrNext();
      else {
        setMode('FOCUS', hitIdx);
        const cur = photos.getItems()[photos.focusedIndex];
        showToast(`照片 ${photos.focusedIndex + 1} / ${photos.count}${cur ? ` · ${cur.caption}` : ''}`);
      }
    } else if (mode === 'FOCUS') actions.exitFocus();
  }
});

window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') { if (e.key === 'Escape') document.activeElement.blur(); return; }
  if (e.repeat) return;
  if (e.code === 'Space') { e.preventDefault(); actions.toggleForm(); }
  else if (e.key === 'f' || e.key === 'F') actions.focusOrNext();
  else if (e.key === 'ArrowRight' && mode === 'FOCUS') actions.focusOrNext();
  else if (e.key === 'ArrowLeft' && mode === 'FOCUS') actions.prevPhoto();
  else if (e.key === 'Escape') drawerEl.classList.contains('open') ? toggleDrawer(false) : actions.exitFocus();
  else if (e.key === '1') actions.nextTheme();
  else if (e.key === '2') actions.toggleSnow();
  else if (e.key === '3') actions.toggleFireworks();
  else if (e.key === 'm' || e.key === 'M') actions.toggleMusic();
  else if (e.key === 'h' || e.key === 'H') hud.classList.toggle('hidden');
});

function toggleDrawer(force) {
  const open = typeof force === 'boolean' ? force : !drawerEl.classList.contains('open');
  drawerEl.classList.toggle('open', open);
  drawerEl.setAttribute('aria-hidden', String(!open));
  document.body.classList.toggle('drawer-open', open);
}

const on = (id, ev, fn) => $(id).addEventListener(ev, fn);
[
  ['btn-form', 'click', actions.toggleForm], ['btn-focus', 'click', actions.focusOrNext],
  ['btn-snow', 'click', actions.toggleSnow], ['btn-fireworks', 'click', actions.toggleFireworks],
  ['btn-music', 'click', actions.toggleMusic], ['theme-chip', 'click', actions.nextTheme],
  ['btn-customize', 'click', () => toggleDrawer(true)], ['btn-close-drawer', 'click', () => toggleDrawer(false)],
  ['btn-prev-photo', 'click', actions.prevPhoto], ['btn-next-photo', 'click', actions.focusOrNext],
  ['btn-exit-focus', 'click', actions.exitFocus], ['btn-drawer-music', 'click', actions.toggleMusic],
  ['btn-reset-photos', 'click', () => { photos.resetDefaults(); renderThumbs(); updateFocusBar(); showToast('已恢复默认圣诞卡片'); }],
  ['btn-music-box', 'click', () => { music.useMusicBox(); syncMusicUI(); showToast('已切换回节日八音盒'); }],
  ['btn-hide-preview', 'click', () => { previewDismissed = true; gc.setShowPreview(false); $('cam-preview-card').hidden = true; $('toggle-cam-preview').checked = false; }],
  ['cam-status', 'click', () => (gc.running ? gc.stop() : gc.start())],
].forEach(([id, ev, fn]) => on(id, ev, fn));

on('input-title', 'input', (e) => { $('greeting-title').textContent = e.target.value || 'Merry Christmas'; });
on('input-sub', 'input', (e) => { $('greeting-sub').textContent = e.target.value; });

function renderThumbs() {
  const wrap = $('photo-thumbs');
  wrap.innerHTML = '';
  for (const item of photos.getItems()) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'photo-thumb'; btn.title = item.caption;
    const img = document.createElement('img'); img.src = item.thumb; img.alt = item.caption;
    btn.appendChild(img);
    btn.addEventListener('click', () => setMode('FOCUS', item.index));
    wrap.appendChild(btn);
  }
}
renderThumbs();

on('photo-input', 'change', async (e) => {
  const res = await photos.addFiles(e.target.files);
  e.target.value = '';
  if (!res.added) { showToast('未识别到有效图片'); return; }
  renderThumbs(); updateFocusBar(); showToast(`已添加 ${res.added} 张记忆照片`);
});
on('music-input', 'change', (e) => {
  const file = e.target.files?.[0]; e.target.value = '';
  if (!file) return;
  music.loadFile(file); syncMusicUI(); showToast(`正在播放：${music.trackName}`);
});
on('volume-slider', 'input', (e) => music.setVolume(e.target.value));
on('toggle-cam-preview', 'change', (e) => {
  const showCard = e.target.checked;
  previewDismissed = !showCard; gc.setShowPreview(showCard); $('cam-preview-card').hidden = !showCard;
});

const swatchesWrap = $('theme-swatches');
THEMES.forEach((t, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `theme-swatch-btn${idx === 0 ? ' active' : ''}`;
  btn.innerHTML = `<span class="theme-swatch-dot" style="background:${t.accent};box-shadow:0 0 8px ${t.accent}"></span><span>${t.name}</span>`;
  btn.addEventListener('click', () => { applyTheme(idx); showToast(`配色：${t.name}`); });
  swatchesWrap.appendChild(btn);
});

if (params.has('nocam')) setCamStatus('error', '键盘/鼠标模式（点击开启摄像头）');
else gc.start();

applyTheme(Number(params.get('theme') || 0));
if (params.get('snow') === '0') { snow.setEnabled(false); btnSnow.classList.remove('active'); }
tree.setFormImmediate(params.has('formed') ? 1 : 0);
setMode('TREE');

/* ---------------- Resize, Visibility, Context Resilience & Loop ---------------- */
window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
  updatePxScale();
});

const clock = new THREE.Clock();
let time = Number(params.get('t') || 0);
const invQ = new THREE.Quaternion();
const glowCol = new THREE.Color();
const tmpThemeCol = new THREE.Color();
let avgUpdateMs = 0;

function frame() {
  if (document.hidden) return;
  const t0 = performance.now();
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;

  if (!handPos.present) spin.target = mode === 'FOCUS' ? 0 : spin.dir * SPIN;
  if (!drag) { spin.vel += (spin.target - spin.vel) * (1 - Math.exp(-dt * 2.6)); spin.angle += spin.vel * dt; }
  tree.group.rotation.y = spin.angle;
  camera.position.copy(baseCam);
  camera.lookAt(lookTarget);

  tree.update(dt, time);
  photos.update(dt, time, tree.form, mode);
  snow.update(dt, time);
  if (show.on && (show.next -= dt) <= 0) { fireworks.launch(Math.random() < 0.35 ? 2 : 1); show.next = 1.6 + Math.random() * 2.8; }
  fireworks.update(dt, time);
  background.update(time, camera, dt);

  tree.group.getWorldQuaternion(invQ).invert();
  tree.starGroup.quaternion.copy(invQ).multiply(camera.quaternion);

  const lit = THREE.MathUtils.smoothstep(tree.form, 0.45, 1);
  background.uniforms.uTreeGlow.value = lit;
  background.uniforms.uTreeShadow.value = lit * 0.42;
  background.uniforms.uFlash.value.copy(fireworks.flash);
  glowCol.set('#ff9642').lerp(tmpThemeCol.set(THEMES[themeIndex].groundGlow), 0.55);
  background.uniforms.uGlowColor.value.lerp(glowCol, 1 - Math.exp(-dt * 3));
  innerGlow.intensity = lit * 18;
  innerGlow.color.copy(background.uniforms.uGlowColor.value);

  avgUpdateMs += (performance.now() - t0 - avgUpdateMs) * 0.08;
  composer.render(dt);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) renderer.setAnimationLoop(null);
  else { clock.getDelta(); renderer.setAnimationLoop(frame); }
});
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); renderer.setAnimationLoop(null); });
canvas.addEventListener('webglcontextrestored', () => { clock.getDelta(); renderer.setAnimationLoop(frame); });
renderer.setAnimationLoop(frame);

window.__xmas = {
  get mode() { return mode; },
  get form() { return tree.form; },
  get theme() { return THEMES[themeIndex].name; },
  get perf() { return { avgUpdateMs: Number(avgUpdateMs.toFixed(3)), drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
  tree, photos, snow, fireworks, music, actions, setMode, applyTheme,
};
