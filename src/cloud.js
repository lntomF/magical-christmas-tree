const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isCloudEnabled = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const MAX_DAILY_UPLOADS = 5;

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

function renderCompressedBlob(img, maxSide, quality) {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  const ratio = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * ratio));
  const h = Math.max(1, Math.round(sh * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('图片压缩失败'))), 'image/jpeg', quality);
  });
}

async function compressImage(file, maxSide = 720, quality = 0.82) {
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

  let blob = await renderCompressedBlob(img, maxSide, quality);
  if (blob.size > 480 * 1024) blob = await renderCompressedBlob(img, maxSide, 0.68);
  return blob;
}

export async function fetchCloudPhotos({ limit = 24, offset = 0 } = {}) {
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

  const blob = await compressImage(file, 720, 0.82);
  if (blob.size > 512 * 1024) throw new Error('图片压缩后仍超过 512 KB，请换一张小一点的图片');

  const uid = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const fileName = `${todayKey()}/${uid}.jpg`;
  const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${fileName}`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }),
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
