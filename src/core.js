export const THEMES = [
  {
    name: '经典红金', accent: '#e6b85c', groundGlow: '#ff9c47', star: '#ffbe55',
    ornaments: ['#b51422', '#dfaa44', '#8b0d19', '#f0ca75', '#f3efe6'],
    lights: ['#ffd480', '#ffb347', '#ffeaba', '#ff7759'],
    spiral: ['#ffd57a', '#ff964f'], aurora: ['#2de2b8', '#4b86ff'],
  },
  {
    name: '冰雪银蓝', accent: '#8ec4ff', groundGlow: '#7cbcff', star: '#ffd089',
    ornaments: ['#d2dce8', '#6aa6ff', '#eef4fc', '#3c6dd4', '#a8c9ff'],
    lights: ['#e3f3ff', '#9bd2ff', '#ffffff', '#7bb6ff'],
    spiral: ['#c4e6ff', '#7cb3ff'], aurora: ['#57f2ff', '#7d7dff'],
  },
  {
    name: '梦幻粉紫', accent: '#f09ad4', groundGlow: '#e896ff', star: '#ffc27e',
    ornaments: ['#ff7eb8', '#b28bff', '#ffd4e8', '#8959f5', '#f4c4ff'],
    lights: ['#ffb5dc', '#d4aaff', '#fff0fa', '#ff8cd2'],
    spiral: ['#ffacd9', '#ba9cff'], aurora: ['#ff7ed4', '#8d75ff'],
  },
  {
    name: '翡翠金光', accent: '#6ae0a6', groundGlow: '#ffd46e', star: '#ffc04d',
    ornaments: ['#e4b652', '#1d7e4f', '#f6d57c', '#c9382f', '#fff4d8'],
    lights: ['#fff2c8', '#ffd56d', '#b8ffd2', '#ffeba9'],
    spiral: ['#fff0b0', '#8cffc2'], aurora: ['#38f29e', '#ffe078'],
  },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createNoise2D(seed = 1) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const p = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = (rand() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const gx = new Float32Array(256);
  const gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const a = rand() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }

  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const x0 = xi & 255;
    const y0 = yi & 255;
    const x1 = (x0 + 1) & 255;
    const y1 = (y0 + 1) & 255;
    const aa = perm[perm[x0] + y0];
    const ab = perm[perm[x0] + y1];
    const ba = perm[perm[x1] + y0];
    const bb = perm[perm[x1] + y1];
    const nx0 = gx[aa] * xf + gy[aa] * yf + ((gx[ba] * (xf - 1) + gy[ba] * yf) - (gx[aa] * xf + gy[aa] * yf)) * u;
    const nx1 = gx[ab] * xf + gy[ab] * (yf - 1) + ((gx[bb] * (xf - 1) + gy[bb] * (yf - 1)) - (gx[ab] * xf + gy[ab] * (yf - 1))) * u;
    return nx0 + (nx1 - nx0) * v;
  };
}

export function fbm2D(noise, x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * freq, y * freq);
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / (norm || 1);
}

export const FOG_GLSL = /* glsl */ `
uniform vec3 uHorizonColor;
vec3 applyHorizonFog(vec3 col, vec3 worldPos, vec3 camPos, float density) {
  float d = length(worldPos - camPos);
  float fog = 1.0 - exp(-d * density * exp(-max(0.0, worldPos.y) * 0.008));
  return mix(col, uHorizonColor, clamp(fog, 0.0, 0.96));
}
`;

export const MORPH_GLSL = /* glsl */ `
vec3 morphPos(vec3 tp, vec3 sp, float seed, float form, float time) {
  float k = clamp((form - seed * 0.28) / 0.72, 0.0, 1.0);
  float e = k * k * (3.0 - 2.0 * k);
  vec3 pos = mix(sp, tp, e);
  float sw = sin(e * 3.14159265) * 2.6 * (0.55 + seed * 0.65);
  float c = cos(sw), s = sin(sw);
  pos.xz = mat2(c, -s, s, c) * pos.xz;
  pos.y += sin(e * 3.14159265) * (seed - 0.5) * 2.2;
  float ph = seed * 6.2831853 + time * 0.65;
  float drift = (1.0 - e) * 0.45;
  pos += vec3(sin(ph) * drift, cos(ph * 0.8 + seed * 3.0) * drift * 0.8, cos(ph * 1.1) * drift);
  pos.x += e * sin(time * 1.35 + tp.y * 0.55 + seed * 6.28) * 0.045 * clamp((tp.y - 1.0) / 13.0, 0.0, 1.0);
  return pos;
}
`;

export function morphCPU(out, tp, sp, seed, form, time) {
  const k = Math.min(1, Math.max(0, (form - seed * 0.28) / 0.72));
  const e = k * k * (3 - 2 * k);
  let x = sp.x + (tp.x - sp.x) * e;
  let y = sp.y + (tp.y - sp.y) * e;
  let z = sp.z + (tp.z - sp.z) * e;

  const sw = Math.sin(e * Math.PI) * 2.6 * (0.55 + seed * 0.65);
  const c = Math.cos(sw);
  const s = Math.sin(sw);
  [x, z] = [c * x - s * z, s * x + c * z];
  y += Math.sin(e * Math.PI) * (seed - 0.5) * 2.2;

  const ph = seed * Math.PI * 2 + time * 0.65;
  const drift = (1 - e) * 0.45;
  x += Math.sin(ph) * drift + e * Math.sin(time * 1.35 + tp.y * 0.55 + seed * 6.28) * 0.045 * Math.min(1, Math.max(0, (tp.y - 1) / 13));
  y += Math.cos(ph * 0.8 + seed * 3) * drift * 0.8;
  z += Math.cos(ph * 1.1) * drift;
  out.set(x, y, z);
  return e;
}
