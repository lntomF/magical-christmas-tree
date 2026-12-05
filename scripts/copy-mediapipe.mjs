import { cpSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const dest = resolve(root, 'public/mediapipe');

if (!existsSync(src)) {
  console.warn('[copy-mediapipe] WASM directory not found yet:', src);
  process.exit(0);
}

mkdirSync(dest, { recursive: true });
for (const entry of readdirSync(src, { withFileTypes: true })) {
  if (entry.isFile()) {
    cpSync(resolve(src, entry.name), resolve(dest, entry.name));
  }
}
