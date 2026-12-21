import * as si from 'simple-icons';
import { f2 } from './common.mjs';

// Simple line icons (24x24 box) for logos that simple-icons does not ship.
const line = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.2 3.2 3.2 14.8 0 18M12 3c-3.2 3.2-3.2 14.8 0 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7.2v.1M12 17v-6.5M12 13.5c0-2 1.4-3 3-3s3 1 3 3V17"/>',
  shizuku: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M9 10h6M9 14h6"/>',
  java: '<path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3c-1 1.5 1 2 0 3.5M12 3c-1 1.5 1 2 0 3.5"/>',
  code: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12"/>',
};

/** Resolve an icon key. Returns {kind:'si'|'line', ...} and never fails (falls back to a code icon). */
export function resolveIcon(key = '') {
  const k = String(key).toLowerCase();
  if (line[k]) return { kind: 'line', d: line[k] };
  const exp = si['si' + k.charAt(0).toUpperCase() + k.slice(1)];
  if (exp) return { kind: 'si', path: exp.path };
  return { kind: 'line', d: line.code };
}

/** Draw an icon inside a size x size box at (x, y). */
export function drawIcon(icon, x, y, size, color) {
  const s = f2(size / 24);
  const g = `translate(${f2(x)} ${f2(y)}) scale(${s})`;
  if (icon.kind === 'si') return `<g transform="${g}"><path d="${icon.path}" fill="${color}"/></g>`;
  return `<g transform="${g}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon.d}</g>`;
}
