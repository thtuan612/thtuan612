import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);
const fontDir = path.dirname(require.resolve('@fontsource/jetbrains-mono/package.json')) + '/files';
const fontSrc = {
  400: () => fs.readFileSync(`${fontDir}/jetbrains-mono-latin-400-normal.woff2`),
  700: () => fs.readFileSync(`${fontDir}/jetbrains-mono-latin-700-normal.woff2`),
};

export const CHAR_W = 0.6; // JetBrains Mono advance width (em)

// ---------- small utils ----------
export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const f2 = (n) => +n.toFixed(2);

export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function rng(seed) {
  let a = typeof seed === 'string' ? hashStr(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
/** n shades from the lightest-to-strongest accent squares (levels 1..4). */
export function shades(T, n = 7) {
  return Array.from({ length: n }, (_, i) => mix(T.sq[1], T.sq[4], i / (n - 1)));
}

export function wrap(str, maxChars, maxLines = Infinity) {
  const words = String(str).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const keep = lines.slice(0, maxLines);
    keep[maxLines - 1] = trunc(keep[maxLines - 1] + ' …', maxChars);
    return keep;
  }
  return lines;
}
export function trunc(str, maxChars) {
  str = String(str);
  return str.length <= maxChars ? str : str.slice(0, Math.max(1, maxChars - 3)).trimEnd() + '...';
}

export const fmtDate = (iso) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export function fmtRange(a, b) {
  const A = new Date(a + 'T00:00:00Z'), B = new Date(b + 'T00:00:00Z');
  const md = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  if (a === b) return fmtDate(a);
  if (A.getUTCFullYear() === B.getUTCFullYear()) return `${md(A)} - ${md(B)}, ${B.getUTCFullYear()}`;
  return `${fmtDate(a)} - ${fmtDate(b)}`;
}
export const fmtNum = (n) => Number(n).toLocaleString('en-US');

// ---------- theme ----------
export function makeTheme(name, c) {
  return {
    name,
    card: c.card, border: c.border, text: c.text, muted: c.muted,
    sq: c.squares,
    accent: c.squares[3],
    hi: name === 'dark' ? c.squares[4] : c.squares[3], // strongest visible accent
  };
}

// ---------- animation ----------
/**
 * Every animated element shares one loop of D seconds: build (staggered by bucket), hold, clear, repeat.
 * Pre-computed keyframes per (type, bucket) keep all elements in sync without per-element delays.
 *   a = pop (scale)   f = flip (scaleX)   d = drop (translateY)   e = fade
 */
export class Anim {
  constructor({ D = 12, B = 3, pop = 0.4, clearSpread = 0.55 } = {}) {
    this.D = D; this.B = B; this.pop = pop; this.clearSpread = clearSpread;
    this.NB = Math.max(8, Math.round(B * 10));
    this.clearAt = D - 1.0;
    this.used = new Set();
  }
  c(type, t = 0) {
    const k = clamp(Math.floor((t / this.B) * this.NB), 0, this.NB - 1);
    this.used.add(type + k);
    return type + k;
  }
  css(extra = '') {
    const { D, B, NB, pop } = this;
    const pct = (s) => f2((s / D) * 100) + '%';
    const states = {
      a: ['opacity:0;transform:scale(0)', 'opacity:1;transform:scale(1)'],
      f: ['opacity:0;transform:scaleX(0)', 'opacity:1;transform:scaleX(1)'],
      d: ['opacity:0;transform:translateY(-22px)', 'opacity:1;transform:translateY(0)'],
      e: ['opacity:0', 'opacity:1'],
    };
    let kf = '', cls = '';
    for (const key of [...this.used].sort()) {
      const type = key[0], k = +key.slice(1);
      const [H, V] = states[type];
      const s = (k * B) / NB;
      const c = this.clearAt + (k * this.clearSpread) / NB;
      const mid = type === 'a' ? `${pct(s + pop * 0.65)}{opacity:1;transform:scale(1.18)}` : '';
      kf += `@keyframes ${key}{0%${s > 0 ? ',' + pct(s) : ''}{${H}}${mid}${pct(s + pop)}{${V}}${pct(c)}{${V}}${pct(c + 0.3)},100%{${H}}}`;
      cls += `.${key}{animation:${key} ${D}s ease-out infinite}`;
    }
    return (
      `[class^=a],[class^=f]{transform-box:fill-box;transform-origin:center}` +
      `@media (prefers-reduced-motion:no-preference){${kf}${cls}${extra}}`
    );
  }
}

// ---------- fonts ----------
const fontCache = new Map();
export async function fontFaces(chars) {
  let css = '';
  for (const weight of [400, 700]) {
    const set = chars[weight];
    if (!set || !set.size) continue;
    const text = [...set].sort().join('');
    const key = weight + ':' + text;
    if (!fontCache.has(key)) {
      const buf = await subsetFont(fontSrc[weight](), text, { targetFormat: 'woff2' });
      fontCache.set(key, Buffer.from(buf).toString('base64'));
    }
    css += `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${fontCache.get(key)}) format('woff2')}`;
  }
  return css;
}

// ---------- per-card drawing context ----------
export function makeCtx({ w, h, T, animOpts }) {
  const chars = { 400: new Set([' ']), 700: new Set() };
  const anim = new Anim(animOpts);
  const color = (c) => ({ text: T.text, muted: T.muted, accent: T.accent, hi: T.hi, card: T.card, border: T.border }[c] || c);
  const ctx = {
    w, h, T, anim, chars, color,
    t(x, y, str, { size = 16, weight = 400, fill = 'text', anchor = 'start', cls = '', attrs = '' } = {}) {
      str = String(str);
      const bucket = weight >= 600 ? 700 : 400;
      for (const ch of str) chars[bucket].add(ch);
      const a = anchor === 'start' ? '' : ` text-anchor="${anchor}"`;
      return `<text x="${f2(x)}" y="${f2(y)}" font-size="${size}"${bucket === 700 ? ' font-weight="700"' : ''} fill="${color(fill)}"${a}${cls ? ` class="${cls}"` : ''}${attrs ? ' ' + attrs : ''}>${esc(str)}</text>`;
    },
    sq(x, y, s, fill, { rx = 3, cls = '', attrs = '' } = {}) {
      return `<rect${cls ? ` class="${cls}"` : ''} x="${f2(x)}" y="${f2(y)}" width="${f2(s)}" height="${f2(s)}" rx="${rx}" fill="${color(fill)}"${attrs ? ' ' + attrs : ''}/>`;
    },
    title(label) {
      return ctx.sq(40, 38, 14, 'hi', { rx: 3 }) + ctx.t(64, 52, label, { size: 20, weight: 700 });
    },
    sampleBadge() {
      const label = 'Sample data';
      const bw = label.length * 7.8 + 20;
      return (
        `<rect x="${f2(w - 40 - bw)}" y="36" width="${f2(bw)}" height="24" rx="5" fill="none" stroke="${T.muted}" stroke-width="1.2" stroke-dasharray="4 3"/>` +
        ctx.t(w - 40 - bw / 2, 52, label, { size: 13, fill: 'muted', anchor: 'middle' })
      );
    },
  };
  return ctx;
}

export function assemble(ctx, { title, desc, body, extraCss = '' }, fonts) {
  const { w, h, T } = ctx;
  const css =
    fonts +
    `text{font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;text-rendering:geometricPrecision}` +
    ctx.anim.css(extraCss) +
    `@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="t d">` +
    `<title id="t">${esc(title)}</title><desc id="d">${esc(desc)}</desc>` +
    `<style>${css}</style>` +
    `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${T.card}" stroke="${T.border}" stroke-width="2"/>` +
    body +
    `</svg>\n`
  );
}

/** Links whose url is still a "[PLACEHOLDER]" are skipped. */
export function activeLinks(config) {
  return config.links
    .filter((l) => l.url && !/^\[.*\]$/.test(l.url.trim()))
    .map((l) => ({ ...l, href: /^[^:/\s]+@[^:/\s]+$/.test(l.url) ? 'mailto:' + l.url : l.url }));
}
