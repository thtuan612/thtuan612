import fs from 'node:fs';
import sharp from 'sharp';
import { clamp } from './common.mjs';

const N = 40;

// Stand-in portrait used until a real photo is added at config.photo.
const placeholder = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
<rect width="400" height="400" fill="#eeeeee"/>
<path d="M40 400c0-80 60-120 160-120s160 40 160 120z" fill="#34425f"/>
<rect x="170" y="240" width="60" height="60" rx="14" fill="#c98f6f"/>
<ellipse cx="200" cy="170" rx="82" ry="98" fill="#d9a384"/>
<path d="M112 160c-6-70 36-108 92-108s98 40 84 108c-10-34-30-52-60-58-30 14-76 18-116 58z" fill="#1c1a1a"/>
<ellipse cx="168" cy="178" rx="9" ry="6" fill="#1c1a1a"/><ellipse cx="232" cy="178" rx="9" ry="6" fill="#1c1a1a"/>
<path d="M150 160q18-12 36-2M214 158q18-10 36 2" stroke="#1c1a1a" stroke-width="6" fill="none" stroke-linecap="round"/>
<path d="M200 184v34q-10 6-14 2" stroke="#b0735a" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M172 242q28 20 56 0" stroke="#8c3b3b" stroke-width="7" fill="none" stroke-linecap="round"/>
</svg>`;

/**
 * Reads the photo, crops (fractions of the image: centre x/y and size), resizes to 40x40 and returns
 * per-cell brightness (0..1, contrast-stretched) and a background mask (flood-filled from the border).
 */
export async function faceGrid(photoPath, crop = {}) {
  const exists = photoPath && fs.existsSync(photoPath);
  let img = exists ? sharp(photoPath).rotate() : sharp(Buffer.from(placeholder));
  if (exists) {
    const { width, height } = await img.metadata();
    const rotated = await img.toBuffer();
    img = sharp(rotated);
    const m = await sharp(rotated).metadata();
    const side = Math.round(clamp(crop.size ?? 0.8, 0.1, 1) * Math.min(m.width, m.height));
    const left = Math.round(clamp((crop.x ?? 0.5) * m.width - side / 2, 0, m.width - side));
    const top = Math.round(clamp((crop.y ?? 0.4) * m.height - side / 2, 0, m.height - side));
    img = img.extract({ left, top, width: side, height: side });
  }
  const { data } = await img
    .flatten({ background: '#ffffff' })
    .resize(N, N, { fit: 'fill', kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const lum = Array.from({ length: N * N }, (_, i) => {
    const [r, g, b] = px(i);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  });

  // background colour = per-channel median of the border cells
  const border = [];
  for (let i = 0; i < N; i++) border.push(i, (N - 1) * N + i, i * N, i * N + N - 1);
  const med = [0, 1, 2].map((c) => {
    const v = border.map((i) => px(i)[c]).sort((a, b) => a - b);
    return v[v.length >> 1];
  });
  const dist = (i) => {
    const p = px(i);
    return Math.hypot(p[0] - med[0], p[1] - med[1], p[2] - med[2]);
  };
  // threshold from the border cells that look like background (robust against shoulders/hair touching the edge)
  const sorted = border.map(dist).sort((a, b) => a - b);
  const near = sorted.slice(0, Math.ceil(sorted.length * 0.6));
  const mean = near.reduce((a, b) => a + b, 0) / near.length;
  const sd = Math.sqrt(near.reduce((a, b) => a + (b - mean) ** 2, 0) / near.length);
  const thr = clamp(mean + 3 * sd, 28, 60);

  const bg = new Array(N * N).fill(false);
  const stack = border.filter((i) => dist(i) <= thr);
  while (stack.length) {
    const i = stack.pop();
    if (bg[i]) continue;
    bg[i] = true;
    const x = i % N, y = (i / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const j = ny * N + nx;
      if (!bg[j] && dist(j) <= thr) stack.push(j);
    }
  }

  // contrast-stretch the subject (2nd..98th percentile)
  const subj = lum.filter((_, i) => !bg[i]).sort((a, b) => a - b);
  const lo = subj[Math.floor(subj.length * 0.02)] ?? 0;
  const hi = subj[Math.floor(subj.length * 0.98)] ?? 1;
  const l = lum.map((v) => clamp((v - lo) / Math.max(0.05, hi - lo), 0, 1));
  return { n: N, l, bg, placeholder: !exists };
}
