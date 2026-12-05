import * as THREE from 'three';
import { TREE, envelope } from './tree.js';
import { morphCPU } from './core.js';

const MAX_PHOTOS = 24;

function drawDefaultCard(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');

  if (kind === 0) {
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#071326'); sky.addColorStop(0.55, '#12334d'); sky.addColorStop(1, '#1c3c4c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 512, 512);
    const aur = ctx.createLinearGradient(40, 60, 440, 220);
    aur.addColorStop(0, 'rgba(45,226,184,0)'); aur.addColorStop(0.45, 'rgba(45,226,184,.45)');
    aur.addColorStop(0.8, 'rgba(110,145,255,.35)'); aur.addColorStop(1, 'rgba(110,145,255,0)');
    ctx.fillStyle = aur;
    ctx.beginPath(); ctx.moveTo(0, 190); ctx.bezierCurveTo(150, 70, 320, 210, 512, 100);
    ctx.lineTo(512, 240); ctx.bezierCurveTo(320, 300, 160, 160, 0, 260); ctx.fill();
    ctx.fillStyle = '#c8d9eb';
    ctx.beginPath(); ctx.moveTo(0, 370); ctx.quadraticCurveTo(260, 330, 512, 380); ctx.lineTo(512, 512); ctx.lineTo(0, 512); ctx.fill();
    ctx.fillStyle = '#3a2216'; ctx.fillRect(190, 315, 132, 75);
    ctx.fillStyle = '#e7edf5';
    ctx.beginPath(); ctx.moveTo(170, 322); ctx.lineTo(256, 258); ctx.lineTo(342, 322); ctx.fill();
    ctx.fillStyle = '#ffcf70'; ctx.shadowColor = '#ffaa3b'; ctx.shadowBlur = 24;
    ctx.fillRect(216, 338, 34, 30); ctx.fillRect(264, 338, 34, 30); ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 45; i++) ctx.fillRect((i * 97) % 512, (i * 53) % 240, 2, 2);
    return { canvas: c, caption: 'Aurora Winter Cabin' };
  }
  if (kind === 1) {
    const bg = ctx.createRadialGradient(256, 240, 20, 256, 256, 340);
    bg.addColorStop(0, '#1e2c4a'); bg.addColorStop(1, '#090e1c');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(170,215,255,.14)'; ctx.strokeStyle = 'rgba(230,245,255,.5)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(256, 232, 145, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#185e3c';
    ctx.beginPath(); ctx.moveTo(256, 130); ctx.lineTo(318, 285); ctx.lineTo(194, 285); ctx.fill();
    ctx.fillStyle = '#ffd56e'; ctx.beginPath(); ctx.arc(256, 126, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8e1b24'; ctx.fillRect(166, 360, 180, 56);
    ctx.fillStyle = '#e0b354'; ctx.fillRect(166, 360, 180, 10);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 36; i++) {
      ctx.beginPath(); ctx.arc(256 + Math.cos(i * 0.7) * (30 + ((i * 29) % 105)), 232 + Math.sin(i * 0.7) * (30 + ((i * 29) % 105)), 2.5, 0, Math.PI * 2); ctx.fill();
    }
    return { canvas: c, caption: 'Golden Snow Globe' };
  }
  if (kind === 2) {
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#071124'); bg.addColorStop(0.65, '#19355c'); bg.addColorStop(1, '#2d4d73');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#f5f0dc'; ctx.shadowColor = '#fff4c8'; ctx.shadowBlur = 36;
    ctx.beginPath(); ctx.arc(365, 132, 48, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#122642';
    ctx.beginPath(); ctx.moveTo(0, 330); ctx.lineTo(140, 210); ctx.lineTo(270, 310); ctx.lineTo(395, 195); ctx.lineTo(512, 290); ctx.lineTo(512, 512); ctx.lineTo(0, 512); ctx.fill();
    ctx.fillStyle = '#091626';
    for (let x = 20; x < 512; x += 48) {
      const h = 75 + ((x * 13) % 55);
      ctx.beginPath(); ctx.moveTo(x, 480 - h); ctx.lineTo(x + 26, 480); ctx.lineTo(x - 26, 480); ctx.fill();
    }
    return { canvas: c, caption: 'Moonlit Winter Ridge' };
  }
  const bg = ctx.createRadialGradient(256, 256, 20, 256, 256, 360);
  bg.addColorStop(0, '#3d151d'); bg.addColorStop(1, '#12060a');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#e5bc66'; ctx.lineWidth = 4; ctx.strokeRect(36, 36, 440, 440);
  ctx.lineWidth = 1.5; ctx.strokeRect(50, 50, 412, 412);
  ctx.fillStyle = '#f5d487'; ctx.font = 'bold 42px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('SEASON’S', 256, 224); ctx.fillText('GREETINGS', 256, 282);
  ctx.font = '24px Georgia, serif'; ctx.fillStyle = '#d9b56c'; ctx.fillText('★  2026  ★', 256, 336);
  return { canvas: c, caption: 'Season’s Greetings' };
}

function makePolaroidTexture(source, caption) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 616;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ece6da'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#d2c8b6'; ctx.lineWidth = 4; ctx.strokeRect(8, 8, c.width - 16, c.height - 16);

  const [px, py, pw, ph] = [32, 32, 448, 468];
  ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
  const sw = source.width || source.naturalWidth || 512;
  const sh = source.height || source.naturalHeight || 512;
  const scale = Math.max(pw / sw, ph / sh);
  ctx.drawImage(source, px + (pw - sw * scale) * 0.5, py + (ph - sh * scale) * 0.5, sw * scale, sh * scale);
  ctx.restore();

  ctx.fillStyle = '#3b3024'; ctx.font = 'italic 26px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(caption.slice(0, 26), c.width * 0.5, 560);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, thumb: c.toDataURL('image/jpeg', 0.82) };
}

export function createPhotoCloud({ treeGroup, camera }) {
  const group = new THREE.Group();
  treeGroup.add(group);

  const frameGeo = new THREE.BoxGeometry(1.56, 1.88, 0.07);
  const frameMat = new THREE.MeshStandardMaterial({ color: '#d8b058', metalness: 0.82, roughness: 0.24, envMapIntensity: 1.25 });
  const photoGeo = new THREE.PlaneGeometry(1.42, 1.74);

  const items = [];
  let focusedIndex = -1;
  let hasUserPhotos = false;

  const [tmpPos, desiredWorld, camDir, localFocusTarget, targetScaleVec] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const invTreeMat = new THREE.Matrix4();
  const [invTreeQuat, targetQuat, baseQuat, scatterQuat] = Array.from({ length: 4 }, () => new THREE.Quaternion());
  const euler = new THREE.Euler();
  const raycaster = new THREE.Raycaster();

  function clearAll() {
    for (const it of items) {
      group.remove(it.mesh);
      it.photoMat.map?.dispose();
      it.photoMat.dispose();
    }
    items.length = 0;
    focusedIndex = -1;
  }

  function layoutSlots() {
    const n = items.length;
    items.forEach((item, i) => {
      const t = 0.16 + (n === 1 ? 0.5 : i / (n - 1)) * 0.58;
      const angle = i * 2.39996 + 0.5;
      const r = envelope(t) + 0.72;
      item.tp.set(Math.cos(angle) * r, THREE.MathUtils.lerp(TREE.bottom + 0.8, TREE.top - 1.5, t), Math.sin(angle) * r);
      item.treeYaw = Math.atan2(item.tp.x, item.tp.z);
      const sAngle = (i / Math.max(1, n)) * Math.PI * 2;
      const sRad = 9.2 + (i % 3) * 1.9;
      item.sp.set(Math.cos(sAngle) * sRad, 6.5 + Math.sin(i * 1.7) * 3.4, Math.sin(sAngle) * sRad);
      item.seed = ((i * 0.37) % 0.85) + 0.08;
    });
  }

  function addEntry(tex, thumb, caption) {
    const photoMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xd4d4d4, toneMapped: true });
    const card = new THREE.Group();
    const frame = new THREE.Mesh(frameGeo, frameMat);
    const front = new THREE.Mesh(photoGeo, photoMat); front.position.z = 0.04;
    const back = new THREE.Mesh(photoGeo, photoMat); back.position.z = -0.04; back.rotation.y = Math.PI;
    card.add(frame, front, back);
    const idx = items.length;
    [card, frame, front, back].forEach((m) => { m.userData.photoIndex = idx; });
    group.add(card);
    items.push({ mesh: card, photoMat, thumb, caption, tp: new THREE.Vector3(), sp: new THREE.Vector3(), seed: 0.5, treeYaw: 0 });
  }

  function loadDefaults() {
    clearAll();
    hasUserPhotos = false;
    for (let i = 0; i < 4; i++) {
      const { canvas, caption } = drawDefaultCard(i);
      const { tex, thumb } = makePolaroidTexture(canvas, caption);
      addEntry(tex, thumb, caption);
    }
    layoutSlots();
  }
  loadDefaults();

  return {
    group,
    get count() { return items.length; },
    get focusedIndex() { return focusedIndex; },
    getItems() { return items.map((it, index) => ({ index, thumb: it.thumb, caption: it.caption })); },
    async addFiles(fileList) {
      const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
      if (!files.length) return { added: 0, items: this.getItems() };

      const room = hasUserPhotos ? Math.max(0, MAX_PHOTOS - items.length) : MAX_PHOTOS;
      const batch = files.slice(0, room);
      const decoded = await Promise.allSettled(
        batch.map((file) => new Promise((resolve, reject) => {
          const url = URL.createObjectURL(file);
          const im = new Image();
          im.onload = () => {
            URL.revokeObjectURL(url);
            if (im.naturalWidth > 0 && im.naturalHeight > 0) {
              resolve({ img: im, caption: file.name.replace(/\.[^/.]+$/, '') || 'Holiday Memory' });
            } else reject(new Error('Invalid image dimensions'));
          };
          im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image decode failed')); };
          im.src = url;
        })),
      );

      const valid = decoded.filter((r) => r.status === 'fulfilled').map((r) => r.value);
      if (!valid.length) return { added: 0, items: this.getItems() };

      const wasFocused = focusedIndex >= 0;
      if (!hasUserPhotos) { clearAll(); hasUserPhotos = true; }
      for (const { img, caption } of valid) {
        const { tex, thumb } = makePolaroidTexture(img, caption);
        addEntry(tex, thumb, caption);
      }
      layoutSlots();
      if (wasFocused) focusedIndex = Math.min(items.length - 1, Math.max(0, focusedIndex));
      return { added: valid.length, items: this.getItems() };
    },
    resetDefaults() {
      const wasFocused = focusedIndex >= 0;
      loadDefaults();
      if (wasFocused) focusedIndex = 0;
      return this.getItems();
    },
    async setRemotePhotos(entries) {
      const list = Array.from(entries || []).slice(0, MAX_PHOTOS);
      if (!list.length) return { loaded: 0, items: this.getItems() };

      const decoded = await Promise.allSettled(
        list.map((entry) => new Promise((resolve, reject) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => {
            if (im.naturalWidth > 0 && im.naturalHeight > 0) {
              const cap = (entry.caption || '').trim();
              const auth = (entry.author || '').trim();
              const label = cap && auth ? `${cap} · ${auth}` : (cap || auth || 'Holiday Memory');
              resolve({ img: im, caption: label });
            } else reject(new Error('Invalid remote image dimensions'));
          };
          im.onerror = () => reject(new Error('Remote image load failed'));
          im.src = entry.url;
        })),
      );

      const valid = decoded.filter((r) => r.status === 'fulfilled').map((r) => r.value);
      if (!valid.length) return { loaded: 0, items: this.getItems() };

      const wasFocused = focusedIndex >= 0;
      clearAll();
      hasUserPhotos = true;
      for (const { img, caption } of valid) {
        const { tex, thumb } = makePolaroidTexture(img, caption);
        addEntry(tex, thumb, caption);
      }
      layoutSlots();
      if (wasFocused) focusedIndex = Math.min(items.length - 1, Math.max(0, focusedIndex));
      return { loaded: valid.length, items: this.getItems() };
    },
    focusIndex(idx) { return items.length ? (focusedIndex = ((idx % items.length) + items.length) % items.length) : -1; },
    focusNext() { return items.length ? (focusedIndex = (focusedIndex + 1) % items.length) : -1; },
    focusPrev() { return items.length ? (focusedIndex = focusedIndex <= 0 ? items.length - 1 : focusedIndex - 1) : -1; },
    unfocus() { focusedIndex = -1; },
    clampFocus() {
      if (!items.length) focusedIndex = -1;
      else if (focusedIndex < 0 || focusedIndex >= items.length) focusedIndex = 0;
      return focusedIndex;
    },
    pickPhoto(ndc, cam) {
      if (!items.length) return -1;
      raycaster.setFromCamera(ndc, cam);
      const hits = raycaster.intersectObjects(group.children, true);
      const idx = hits[0]?.object?.userData?.photoIndex;
      return typeof idx === 'number' ? idx : -1;
    },
    update(dt, time, form, mode) {
      if (!items.length) return;
      treeGroup.updateMatrixWorld(true);
      invTreeMat.copy(treeGroup.matrixWorld).invert();
      treeGroup.getWorldQuaternion(invTreeQuat).invert();
      camera.getWorldDirection(camDir);
      localFocusTarget.copy(desiredWorld.copy(camera.position).addScaledVector(camDir, 6.0)).applyMatrix4(invTreeMat);
      const visH = 2 * 6.0 * Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5);
      const visW = visH * camera.aspect;
      const focusScale = Math.min(1.55, (visW * 0.82) / 1.56, (visH * 0.64) / 1.88);

      const kPos = 1 - Math.exp(-dt * 4.5);
      const kRot = 1 - Math.exp(-dt * 5.2);

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (mode === 'FOCUS' && i === focusedIndex) {
          it.mesh.position.lerp(localFocusTarget, kPos);
          it.mesh.quaternion.slerp(targetQuat.copy(invTreeQuat).multiply(camera.quaternion), kRot);
          it.mesh.scale.lerp(targetScaleVec.setScalar(focusScale), kPos);
          continue;
        }
        const e = morphCPU(tmpPos, it.tp, it.sp, it.seed, form, time);
        it.mesh.position.lerp(tmpPos, kPos);
        baseQuat.setFromEuler(euler.set(-0.08, it.treeYaw, Math.sin(time * 0.9 + i) * 0.04));
        scatterQuat.copy(invTreeQuat).multiply(camera.quaternion);
        it.mesh.quaternion.slerp(targetQuat.copy(baseQuat).slerp(scatterQuat, THREE.MathUtils.lerp(0.85, 0, e)), kRot);
        it.mesh.scale.lerp(targetScaleVec.setScalar(THREE.MathUtils.lerp(1.45, 0.88, e) * (mode === 'FOCUS' ? 0.85 : 1)), kPos);
      }
    },
  };
}
