const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isCloudEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const MAX_DAILY_UPLOADS = 5;
export const CLOUD_POOL_LIMIT = 240;

const BUCKET = 'tree-photos';
const STORAGE_KEY = 'xmas_cloud_uploads';
const isJwtKey = SUPABASE_ANON_KEY.startsWith('eyJ');

const headers = (extra = {}) => ({
  apikey: SUPABASE_ANON_KEY,
  ...(isJwtKey ? { Authorization: `Bearer ${SUPABASE_ANON_KEY}` } : {}),
  ...extra,
});

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function readUploadRecord() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && parsed.date === todayKey() && typeof parsed.count === 'number') return parsed;
  } catch {}
  return { date: todayKey(), count: 0 };
}

export function getRemainingUploads() {
  return Math.max(0, MAX_DAILY_UPLOADS - readUploadRecord().count);
}

function recordUpload() {
  try {
    const rec = readUploadRecord();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: todayKey(), count: rec.count + 1 }));
  } catch {}
}

export function shuffleArray(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function buildFairDeck(items, pinnedNewest = 6) {
  if (!Array.isArray(items) || items.length <= 24) return (items || []).slice();
  const k = Math.min(pinnedNewest, items.length);
  return [...items.slice(0, k), ...shuffleArray(items.slice(k))];
}

function renderCanvasBlob(canvas, mime, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob || null), mime, quality);
  });
}

async function compressImage(file, maxSide = 512) {
  const img = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      if (im.naturalWidth > 0 && im.naturalHeight > 0) resolve(im);
      else reject(new Error('无法读取图片尺寸'));
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片格式不支持或已损坏'));
    };
    im.src = url;
  });

  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  const ratio = Math.min(1, maxSide / Math.max(sw, sh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * ratio));
  canvas.height = Math.max(1, Math.round(sh * ratio));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

  let blob = await renderCanvasBlob(canvas, 'image/webp', 0.74);
  let mime = 'image/webp';
  if (!blob || blob.type !== 'image/webp') {
    mime = 'image/jpeg';
    blob = await renderCanvasBlob(canvas, mime, 0.72);
  }
  if (blob && blob.size > 95 * 1024) {
    const smaller = await renderCanvasBlob(canvas, mime, 0.58);
    if (smaller && smaller.size < blob.size) blob = smaller;
  }
  if (!blob) throw new Error('图片压缩失败');

  const contentType = blob.type || mime;
  return { blob, ext: contentType === 'image/webp' ? 'webp' : 'jpg', contentType };
}

export async function fetchCloudPhotos({ limit = CLOUD_POOL_LIMIT, offset = 0 } = {}) {
  if (!isCloudEnabled) return { items: [], total: 0 };
  const url = `${SUPABASE_URL}/rest/v1/tree_photos?select=id,image_url,caption,author,created_at&order=created_at.desc&limit=${limit}&offset=${offset}`;
  const res = await fetch(url, { headers: headers({ Prefer: 'count=exact' }) });
  if (!res.ok) throw new Error(`拉取共享照片失败 (${res.status})`);

  const items = await res.json();
  const range = res.headers.get('content-range') || '';
  const totalMatch = range.match(/\/(\d+)$/);
  const total = totalMatch ? Number(totalMatch[1]) : items.length;
  return { items: Array.isArray(items) ? items : [], total };
}

export async function uploadCloudPhoto(file, { caption = '', author = '' } = {}) {
  if (!isCloudEnabled) throw new Error('尚未配置共享照片墙后端');
  if (getRemainingUploads() <= 0) throw new Error(`今天最多可上传 ${MAX_DAILY_UPLOADS} 张共享照片`);
  if (!file || !file.type.startsWith('image/')) throw new Error('请选择有效的图片文件');

  const { blob, ext, contentType } = await compressImage(file, 512);
  if (blob.size > 200 * 1024) throw new Error('图片压缩后仍超过 200 KB，请换一张小一点的图片');

  const uid = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const fileName = `${todayKey()}/${uid}.${ext}`;
  const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${fileName}`, {
    method: 'POST',
    headers: headers({ 'Content-Type': contentType, 'x-upsert': 'false', 'cache-control': '31536000' }),
    body: blob,
  });
  if (!uploadRes.ok) throw new Error(`照片上传失败 (${uploadRes.status})`);

  const image_url = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${fileName}`;
  const metaRes = await fetch(`${SUPABASE_URL}/rest/v1/tree_photos`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({
      image_url,
      caption: caption.trim().slice(0, 28),
      author: author.trim().slice(0, 16),
    }),
  });
  if (!metaRes.ok) throw new Error(`保存照片信息失败 (${metaRes.status})`);

  recordUpload();
  return { image_url };
}
