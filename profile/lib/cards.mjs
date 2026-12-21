import crypto from 'node:crypto';
import { CHAR_W, activeLinks, f2, fmtDate, fmtNum, fmtRange, hashStr, rng, shades, trunc, wrap, mix } from './common.mjs';
import { pixelText } from './glyphs.mjs';
import { drawIcon, resolveIcon } from './icons.mjs';
import { computeStreak } from './data.mjs';

const LANG_COLORS = {
  Java: '#b07219', JavaScript: '#f1e05a', JSON: '#8a8a8a', TypeScript: '#3178c6', Kotlin: '#A97BFF',
  Python: '#3572A5', Shell: '#89e051', HTML: '#e34c26', CSS: '#563d7c', 'C++': '#f34b7d', C: '#808080',
  Go: '#00ADD8', Rust: '#dea584', Dart: '#00B4AB', Lua: '#000080',
};

// ============================================================ 1. HEADER
function header({ config, face }) {
  const N = face.n;
  return {
    id: 'header', w: 1280, h: 420, anim: { D: 12, B: 2.6 },
    title: `${config.name} - GitHub profile`,
    desc: `${config.name}. ${config.role}. ${config.location}. A portrait and the name drawn as squares on a contribution-graph grid.`,
    build(ctx) {
      const { T, anim } = ctx;
      let body = '';
      const pal = shades(T, 7);
      // --- face: 40x40 grid, shades flipped between modes so it always reads as a face
      const fx = 40, fy = 30, pitch = 9, cs = 7.4;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const i = y * N + x;
          const px = f2(fx + x * pitch), py = f2(fy + y * pitch);
          if (face.bg[i]) {
            body += `<rect x="${px}" y="${py}" width="${cs}" height="${cs}" rx="1.8" fill="${T.sq[0]}"/>`;
            continue;
          }
          const l = face.l[i];
          const lvl = T.name === 'dark' ? Math.round(l * 6) : Math.round((1 - l) * 6);
          const t = ((x + y) / (2 * (N - 1))) * 1.3;
          body += `<rect class="${anim.c('a', t)}" x="${px}" y="${py}" width="${cs}" height="${cs}" rx="1.8" fill="${pal[lvl]}"/>`;
        }
      }
      // --- right: contribution-graph grid with the name lit up
      const gx = 455, gy = 50, gp = 15, gc = 12, cols = 52, rows = 11;
      const txt = pixelText(config.name);
      const c0 = Math.max(0, Math.floor((cols - txt.cols) / 2)), r0 = 2;
      const r = rng('header:' + config.username);
      const onSet = new Set(txt.on.map(([c, rr]) => `${c + c0},${rr + r0}`));
      for (let c = 0; c < cols; c++) {
        for (let rr = 0; rr < rows; rr++) {
          const v = r();
          const l = v < 0.46 ? 0 : v < 0.76 ? 1 : 2;
          body += `<rect x="${gx + c * gp}" y="${gy + rr * gp}" width="${gc}" height="${gc}" rx="3" fill="${T.sq[l]}"/>`;
        }
      }
      let clip = '';
      for (const [c, rr] of txt.on) {
        const x = gx + (c + c0) * gp, y = gy + (rr + r0) * gp;
        const t = 0.8 + (c / Math.max(1, txt.cols)) * 1.7;
        body += `<rect class="${anim.c('a', t)}" x="${x}" y="${y}" width="${gc}" height="${gc}" rx="3" fill="${T.hi}"/>`;
        clip += `<rect x="${x}" y="${y}" width="${gc}" height="${gc}" rx="3"/>`;
      }
      const nameX0 = gx + c0 * gp, nameW = txt.cols * gp;
      const sweepDist = nameW + 150;
      body +=
        `<defs><linearGradient id="sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
        `<clipPath id="nm">${clip}</clipPath></defs>` +
        `<g clip-path="url(#nm)"><rect class="sw" x="${nameX0 - 140}" y="${gy}" width="120" height="${rows * gp}" fill="url(#sw)"/></g>`;
      // --- role, tagline, location
      const textX = gx, base = gy + rows * gp + 58;
      const roleLines = wrap(config.role, Math.floor(780 / (CHAR_W * 22)), 2);
      roleLines.forEach((ln, i) => {
        body += ctx.t(textX, base + i * 30, ln, { size: 22, weight: 700, cls: anim.c('e', 2.0 + i * 0.2) });
      });
      let y = base + roleLines.length * 30 + 4;
      if (config.tagline) {
        body += ctx.t(textX, y, config.tagline, { size: 17, fill: 'muted', cls: anim.c('e', 2.3) });
        y += 36;
      }
      if (config.location) {
        body += ctx.sq(textX, y - 13, 14, 'hi', { cls: anim.c('a', 2.4) });
        body += ctx.t(textX + 26, y, config.location, { size: 17, cls: anim.c('e', 2.5) });
      }
      const p = (s) => f2((s / anim.D) * 100) + '%';
      const extra =
        `@keyframes sw{0%,${p(3.2)}{transform:translateX(0)}${p(4.6)},${p(4.61)}{transform:translateX(${sweepDist}px)}` +
        `${p(4.62)},${p(7.0)}{transform:translateX(0)}${p(8.4)},${p(8.41)}{transform:translateX(${sweepDist}px)}${p(8.42)},100%{transform:translateX(0)}}` +
        `.sw{animation:sw ${anim.D}s linear infinite}`;
      return { body, extraCss: extra };
    },
  };
}

// ============================================================ 2. ABOUT (git log --graph)
function about({ config }) {
  const items = config.about;
  const y0 = 92, rowH = 72;
  return {
    id: 'about', w: 1280, h: y0 + items.length * rowH + 20, anim: { D: 12, B: 0.4 + items.length * 0.6 + 0.6 },
    title: 'About', desc: 'A git log --graph view: ' + items.map((i) => `${i.message} (${i.date})`).join('; '),
    build(ctx) {
      const { T, anim } = ctx;
      let body = ctx.title('git log --graph');
      const cx = 64;
      items.forEach((it, i) => {
        const cy = y0 + i * rowH + 24;
        const ti = 0.3 + i * 0.6;
        const hash = crypto.createHash('sha1').update(it.message + '|' + it.date).digest('hex').slice(0, 7);
        // connector squares down to the next commit
        if (i < items.length - 1) {
          const n = 4, s = 8, gap = (rowH - 16 - n * s) / (n + 1);
          for (let j = 0; j < n; j++) {
            const yy = cy + 8 + gap * (j + 1) + s * j;
            body += ctx.sq(cx - s / 2, yy, s, 'accent', { rx: 2, cls: anim.c('a', ti + 0.2 + j * 0.1) });
          }
        }
        body += ctx.sq(cx - 9, cy - 9, 18, 'hi', { rx: 4, cls: anim.c('a', ti) });
        let row = ctx.t(100, cy + 7, hash, { size: 20, weight: 700, fill: 'accent' });
        let mx = 200;
        if (i === 0) {
          const label = '(HEAD -> main)';
          const pw = label.length * CHAR_W * 16 + 22;
          row += `<rect x="200" y="${cy - 15}" width="${f2(pw)}" height="30" rx="6" fill="${T.hi}"/>`;
          row += ctx.t(200 + pw / 2, cy + 6, label, { size: 16, weight: 700, fill: 'card', anchor: 'middle' });
          mx = 200 + pw + 16;
        }
        const dateW = it.date.length * CHAR_W * 17;
        const maxChars = Math.floor((1240 - dateW - 28 - mx) / (CHAR_W * 20));
        row += ctx.t(mx, cy + 7, trunc(it.message, maxChars), { size: 20 });
        row += ctx.t(1240, cy + 6, it.date, { size: 17, fill: 'muted', anchor: 'end' });
        body += `<g class="${anim.c('d', ti)}">${row}</g>`;
      });
      return { body };
    },
  };
}

// ============================================================ 3. STACK
function stack({ config }) {
  const items = config.stack.slice(0, 16);
  const per = 8, tile = 136, gap = 16, y0 = 92;
  const rows = Math.ceil(items.length / per);
  return {
    id: 'stack', w: 1280, h: y0 + rows * tile + (rows - 1) * gap + 40, anim: { D: 12, B: 0.25 + items.length * 0.17 },
    title: 'Stack', desc: 'Tools and technologies: ' + items.map((i) => i.name).join(', '),
    build(ctx) {
      const { T, anim } = ctx;
      let body = ctx.title('stack');
      for (let k = 0; k < rows * per; k++) {
        const col = k % per, row = Math.floor(k / per);
        const x = 40 + col * (tile + gap), y = y0 + row * (tile + gap);
        const it = items[k];
        if (!it) {
          body += `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="10" fill="none" stroke="${T.border}" stroke-width="2" stroke-dasharray="6 6"/>`;
          continue;
        }
        let g = `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="10" fill="${T.sq[0]}"/>`;
        g += drawIcon(resolveIcon(it.icon), x + tile / 2 - 28, y + 20, 56, T.hi);
        const lines = wrap(it.name, 13, 2);
        lines.forEach((ln, i) => {
          const yy = lines.length === 1 ? y + 112 : y + 102 + i * 18;
          g += ctx.t(x + tile / 2, yy, ln, { size: 15, weight: 700, anchor: 'middle' });
        });
        body += `<g class="${anim.c('f', 0.1 + k * 0.17)}">${g}</g>`;
      }
      return { body };
    },
  };
}

// ============================================================ 4. STATS
function stats({ data }) {
  const vals = [
    ['commits', data.commits], ['PRs', data.prs], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos],
  ];
  return {
    id: 'stats', w: 630, h: 450, anim: { D: 12, B: 2.6 },
    title: 'GitHub stats', desc: 'Towers of blocks (log scale): ' + vals.map(([l, v]) => `${v} ${l}`).join(', ') + (data.sample ? ' (sample data)' : ''),
    build(ctx) {
      const { T, anim } = ctx;
      let body = ctx.title('stats') + (data.sample ? ctx.sampleBadge() : '');
      const maxV = Math.max(2, ...vals.map(([, v]) => v));
      const colW = 110, base = 400, s = 26, pitch = 30;
      vals.forEach(([label, v], i) => {
        const cx = 40 + colW / 2 + i * colW;
        const n = v <= 0 ? 0 : Math.max(1, Math.min(10, Math.round(1 + (9 * Math.log(v)) / Math.log(maxV))));
        for (let b = 0; b < n; b++) {
          const color = n === 1 ? T.hi : mix(T.sq[2], T.hi, b / (n - 1));
          body += ctx.sq(cx - s / 2, base - (b + 1) * pitch + (pitch - s), s, color, { rx: 4, cls: anim.c('d', i * 0.25 + b * 0.07) });
        }
        if (n === 0) body += ctx.sq(cx - s / 2, base - pitch + 4, s, T.sq[0], { rx: 4 });
        const top = base - Math.max(n, 1) * pitch;
        body += ctx.t(cx, top - 6, fmtNum(v), { size: 20, weight: 700, anchor: 'middle', cls: anim.c('e', i * 0.25 + n * 0.07 + 0.1) });
        body += ctx.t(cx, base + 28, label, { size: 14, fill: 'muted', anchor: 'middle' });
      });
      return { body };
    },
  };
}

// ============================================================ 5. LANGUAGES
function languages({ data }) {
  const langs = (data.languages || []).filter((l) => l.size > 0);
  const total = langs.reduce((a, l) => a + l.size, 0);
  const top = langs.slice(0, 4);
  const other = total - top.reduce((a, l) => a + l.size, 0);
  const cats = top.map((l) => ({ name: l.name, size: l.size }));
  if (other > 0) cats.push({ name: 'Other', size: other });
  // largest-remainder allocation of 100 squares
  const exact = cats.map((c) => (total ? (c.size / total) * 100 : 0));
  const counts = exact.map(Math.floor);
  let left = total ? 100 - counts.reduce((a, b) => a + b, 0) : 0;
  exact.map((e, i) => [e - counts[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => counts[i]++);
  return {
    id: 'languages', w: 630, h: 450, anim: { D: 12, B: 2.5 },
    title: 'Languages', desc: 'Each square is 1%: ' + cats.map((c, i) => `${c.name} ${counts[i]}%`).join(', ') + (data.sample ? ' (sample data)' : ''),
    build(ctx) {
      const { T, anim } = ctx;
      let body = ctx.title('languages') + (data.sample ? ctx.sampleBadge() : '');
      const colors = [T.sq[4], T.sq[3], T.sq[2], T.sq[1], T.muted];
      const colorOf = (i) => (cats[i].name === 'Other' ? T.muted : colors[i]);
      const owner = [];
      counts.forEach((n, i) => { for (let k = 0; k < n; k++) owner.push(i); });
      for (let i = 0; i < 100; i++) {
        const x = 40 + (i % 10) * 30, y = 100 + Math.floor(i / 10) * 30;
        if (owner[i] === undefined) { body += ctx.sq(x, y, 26, T.sq[0], { rx: 4 }); continue; }
        body += ctx.sq(x, y, 26, colorOf(owner[i]), { rx: 4, cls: anim.c('a', i * 0.024) });
      }
      let first = 0;
      cats.forEach((c, i) => {
        const y = 122 + i * 42;
        const t = first * 0.024;
        first += counts[i];
        body += ctx.sq(372, y - 13, 16, colorOf(i), { rx: 3, cls: anim.c('e', t) });
        body += ctx.t(398, y, trunc(c.name, 11), { size: 17, weight: 700, cls: anim.c('e', t) });
        body += ctx.t(590, y, counts[i] + '%', { size: 17, fill: 'muted', anchor: 'end', cls: anim.c('e', t) });
      });
      if (!cats.length) body += ctx.t(372, 122, 'no language data', { size: 16, fill: 'muted' });
      return { body };
    },
  };
}

// ============================================================ 6. STREAK
function streak({ data }) {
  const win = data.window;
  const st = data.streak;
  const winDays = win.cols.flat().filter(Boolean).map((d) => [d.date, d.count]);
  const hiStreak = computeStreak(winDays).longest; // longest streak visible in the graph
  const hiSet = new Map();
  if (hiStreak.len) {
    let i = 0;
    for (const [d] of winDays) if (d >= hiStreak.start && d <= hiStreak.end) hiSet.set(d, i++);
  }
  return {
    id: 'streak', w: 1280, h: 330, anim: { D: 14, B: 4.0 },
    title: 'Contribution streak',
    desc: `${fmtNum(st.total)} contributions, current streak ${st.current.len} days, longest streak ${st.longest.len} days` + (data.sample ? ' (sample data)' : ''),
    build(ctx) {
      const { T, anim } = ctx;
      let body = ctx.title('contribution streak') + (data.sample ? ctx.sampleBadge() : '');
      const gx = 40, gy = 112, p = 17, cs = 14;
      let lastMonth = -1, lastLabelCol = -10;
      win.cols.forEach((col, c) => {
        const first = col.find(Boolean);
        if (first) {
          const m = +first.date.slice(5, 7);
          if (m !== lastMonth) {
            lastMonth = m;
            if (c - lastLabelCol >= 4 && c < 50) {
              const name = new Date(first.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
              body += ctx.t(gx + c * p, gy - 10, name, { size: 12, fill: 'muted' });
              lastLabelCol = c;
            }
          }
        }
        col.forEach((d, r) => {
          if (!d) return;
          body += ctx.sq(gx + c * p, gy + r * p, cs, T.sq[d.level], { rx: 3, cls: anim.c('a', (c / 53) * 1.1) });
        });
      });
      // longest streak lights up one day at a time
      const n = hiSet.size;
      const step = n > 1 ? Math.min(0.12, 2.2 / n) : 0;
      win.cols.forEach((col, c) => col.forEach((d, r) => {
        if (!d || !hiSet.has(d.date)) return;
        body += ctx.sq(gx + c * p, gy + r * p, cs, T.hi, { rx: 3, cls: anim.c('a', 1.5 + hiSet.get(d.date) * step) });
      }));
      if (hiStreak.len && (hiStreak.start !== st.longest.start || hiStreak.end !== st.longest.end)) {
        body += ctx.t(gx, gy + 7 * p + 26, `highlighted: longest streak in this view - ${hiStreak.len} days (${fmtRange(hiStreak.start, hiStreak.end)})`, { size: 12, fill: 'muted' });
      }
      // legend
      const lx = gx + 53 * p - 5 * p - 70;
      const ly = gy + 7 * p + 26;
      body += ctx.t(lx, ly, 'Less', { size: 12, fill: 'muted', anchor: 'end' });
      for (let i = 0; i < 5; i++) body += ctx.sq(lx + 10 + i * p, ly - 11, cs, T.sq[i], { rx: 3 });
      body += ctx.t(lx + 14 + 5 * p, ly, 'More', { size: 12, fill: 'muted' });
      // side stats
      const px = 990;
      const blocks = [
        ['Total contributions', fmtNum(st.total), st.first ? fmtRange(st.first, st.last) : 'no contributions yet'],
        ['Current streak', `${st.current.len} ${st.current.len === 1 ? 'day' : 'days'}`, st.current.len ? fmtRange(st.current.start, st.current.end) : 'no active streak'],
        ['Longest streak', `${st.longest.len} ${st.longest.len === 1 ? 'day' : 'days'}`, st.longest.len ? fmtRange(st.longest.start, st.longest.end) : '-'],
      ];
      blocks.forEach(([label, big, dates], i) => {
        const y = 100 + i * 78;
        const t = 0.4 + i * 0.35;
        body += ctx.sq(px - 22, y - 12, 8, i === 2 ? 'hi' : 'accent', { rx: 2, cls: anim.c('a', t) });
        const g = ctx.t(px, y, label, { size: 14, fill: 'muted' }) + ctx.t(px, y + 34, big, { size: 34, weight: 700, fill: i === 2 ? 'hi' : 'text' }) + ctx.t(px, y + 56, trunc(dates, 28), { size: 13, fill: 'muted' });
        body += `<g class="${anim.c('e', t)}">${g}</g>`;
      });
      return { body };
    },
  };
}

// ============================================================ 7. PROJECTS
function projectsHeading({ config }) {
  return {
    id: 'projects', w: 1280, h: 150, anim: { D: 12, B: 2.2 },
    title: 'Projects', desc: `${config.projects.length} projects`,
    build(ctx) {
      const { T, anim } = ctx;
      const r = rng('projects:' + config.username);
      let body = ctx.sq(40, 46, 22, 'hi', { rx: 5, cls: anim.c('a', 0.1) });
      body += ctx.t(78, 66, 'projects', { size: 40, weight: 700, cls: anim.c('e', 0.2) });
      body += ctx.t(40, 112, `${config.projects.length} repositories I build or contribute to`, { size: 18, fill: 'muted', cls: anim.c('e', 0.5) });
      const cols = 22, rows = 6, x0 = 1240 - cols * 16 + 4, y0 = 34;
      for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
        const v = r();
        const lvl = v < 0.4 ? 0 : v < 0.65 ? 1 : v < 0.85 ? 2 : v < 0.95 ? 3 : 4;
        body += ctx.sq(x0 + c * 16, y0 + rr * 16, 12, T.sq[lvl], { rx: 3, cls: anim.c('a', (c / cols) * 2 + rr * 0.04) });
      }
      return { body };
    },
  };
}

function projectCard(p, idx) {
  return {
    id: `project-${idx}`, w: 630, h: 252, anim: { D: 11, B: 1.6 },
    title: p.name, desc: `${p.name}: ${p.description} Language: ${p.language}. Tags: ${(p.tags || []).join(', ')}.`,
    build(ctx) {
      const { T, anim } = ctx;
      let body = '';
      // identicon made of squares (5x5, mirrored), derived from the repo name
      const r = rng('repo:' + p.name);
      for (let c = 0; c < 3; c++) for (let rr = 0; rr < 5; rr++) {
        const v = r();
        const lvl = v < 0.35 ? 0 : v < 0.6 ? 1 : v < 0.8 ? 2 : v < 0.93 ? 3 : 4;
        for (const cc of c === 2 ? [2] : [c, 4 - c]) {
          body += ctx.sq(630 - 36 - 5 * 11 + cc * 11, 32 + rr * 11, 9, T.sq[lvl], { rx: 2, cls: anim.c('a', 0.1 + (cc + rr) * 0.07) });
        }
      }
      body += ctx.sq(36, 46, 14, 'hi', { rx: 3, cls: anim.c('a', 0.1) });
      body += ctx.t(60, 61, trunc(p.name, 35), { size: 22, weight: 700, cls: anim.c('e', 0.2) });
      const lines = wrap(p.description, Math.floor(558 / (CHAR_W * 16)), 3);
      lines.forEach((ln, i) => { body += ctx.t(36, 104 + i * 24, ln, { size: 16, fill: 'muted', cls: anim.c('e', 0.4 + i * 0.1) }); });
      const lc = LANG_COLORS[p.language] || T.accent;
      body += `<rect class="${anim.c('a', 0.7)}" x="36" y="172" width="14" height="14" rx="3" fill="${lc}" stroke="${T.muted}" stroke-width="1"/>`;
      body += ctx.t(60, 184, p.language, { size: 15, cls: anim.c('e', 0.75) });
      let x = 36;
      (p.tags || []).forEach((tag, i) => {
        const w = tag.length * CHAR_W * 13 + 22;
        if (x + w > 630 - 36) return;
        body += `<g class="${anim.c('a', 0.9 + i * 0.15)}"><rect x="${f2(x)}" y="202" width="${f2(w)}" height="26" rx="6" fill="${T.sq[1]}"/>` +
          ctx.t(x + w / 2, 220, tag, { size: 13, anchor: 'middle', fill: T.name === 'dark' ? T.text : '#5a0d12' }) + `</g>`;
        x += w + 8;
      });
      return { body };
    },
  };
}

// ============================================================ 8. LINKS
function linkButton(l, idx) {
  const display = () => {
    if (/^mailto:/i.test(l.url)) return l.url.replace(/^mailto:/i, '');
    if (!/^https?:/i.test(l.url)) return l.url;
    const u = new URL(l.url);
    return (u.host + u.pathname).replace(/\/$/, '');
  };
  return {
    id: `link-${idx}`, w: 300, h: 96, anim: { D: 10, B: 0.8 },
    title: l.label, desc: `${l.label}: ${display()}`,
    build(ctx) {
      const { T, anim } = ctx;
      let body = `<rect class="${anim.c('a', 0.0)}" x="16" y="16" width="64" height="64" rx="12" fill="${T.sq[1]}"/>`;
      body += `<g class="${anim.c('a', 0.3)}">${drawIcon(resolveIcon(l.icon), 30, 30, 36, T.name === 'dark' ? T.sq[4] : T.sq[3])}</g>`;
      body += ctx.t(96, 46, l.label, { size: 21, weight: 700, cls: anim.c('e', 0.5) });
      body += ctx.t(96, 68, trunc(display(), 24), { size: 13, fill: 'muted', cls: anim.c('e', 0.6) });
      return { body };
    },
  };
}

// ============================================================ 9. FOOTER
function footer() {
  return {
    id: 'footer', w: 1280, h: 220, anim: { D: 12, B: 4.2 },
    title: 'Footer', desc: 'git push origin main. Everything up-to-date.',
    build(ctx) {
      const { T, anim } = ctx;
      let body = ctx.t(40, 84, '$', { size: 28, weight: 700, fill: 'hi' });
      body += ctx.t(72, 84, 'git push origin main', { size: 28, weight: 700, cls: anim.c('e', 0.1) });
      const n = 60, p = 20;
      for (let i = 0; i < n; i++) {
        body += ctx.sq(40 + i * p, 112, 16, T.sq[0], { rx: 4 });
        body += ctx.sq(40 + i * p, 112, 16, i < n - 6 ? T.sq[3] : T.hi, { rx: 4, cls: anim.c('a', 0.6 + (i / n) * 2.6) });
      }
      body += ctx.t(40, 182, 'Everything up-to-date', { size: 28, weight: 700, cls: anim.c('e', 3.5) });
      return { body };
    },
  };
}

export function buildSpecs(env) {
  const { config } = env;
  const links = activeLinks(config);
  return {
    header: header(env), about: about(env), stack: stack(env), stats: stats(env), languages: languages(env),
    streak: streak(env), projects: projectsHeading(env),
    projectCards: config.projects.map((p, i) => projectCard(p, i)),
    linkButtons: links.map((l, i) => linkButton(l, i)),
    footer: footer(env),
  };
}
