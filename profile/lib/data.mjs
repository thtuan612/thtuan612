import fs from 'node:fs';
import path from 'node:path';
import { rng } from './common.mjs';

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(new Date(s + 'T00:00:00Z').getTime() + n * DAY));

function sampleData() {
  const r = rng('sample-data');
  const end = new Date();
  const days = [];
  for (let i = 500; i >= 0; i--) {
    const d = iso(new Date(end.getTime() - i * DAY));
    const burst = Math.sin(i / 23) > 0.1;
    days.push([d, r() < (burst ? 0.75 : 0.25) ? 1 + Math.floor(r() * (burst ? 9 : 4)) : 0]);
  }
  return {
    sample: true,
    commits: 480, prs: 36, issues: 12, stars: 24, repos: 9,
    languages: [
      { name: 'Java', size: 58 }, { name: 'JavaScript', size: 18 }, { name: 'JSON', size: 12 },
      { name: 'Shell', size: 7 }, { name: 'HTML', size: 3 }, { name: 'CSS', size: 2 },
    ],
    days,
  };
}

export function loadData(root) {
  const file = path.join(root, 'profile', 'data', 'github.json');
  const raw = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : sampleData();
  const data = { sample: !!raw.sample, ...raw };
  data.streak = computeStreak(data.days);
  data.window = buildWindow(data.days);
  return data;
}

/** All-time totals and streaks from [date, count] pairs (consecutive calendar days). */
export function computeStreak(days) {
  const total = days.reduce((a, [, c]) => a + c, 0);
  const first = days.find(([, c]) => c > 0)?.[0] ?? null;
  let best = { len: 0, start: null, end: null };
  let run = { len: 0, start: null, end: null };
  for (const [d, c] of days) {
    if (c > 0) {
      if (run.len > 0 && addDays(run.end, 1) === d) { run.len++; run.end = d; }
      else run = { len: 1, start: d, end: d };
      if (run.len > best.len) best = { ...run };
    } else run = { len: 0, start: null, end: null };
  }
  // current streak: walk back from the last day (today may still be empty)
  const map = new Map(days);
  const last = days.length ? days[days.length - 1][0] : null;
  const cur = { len: 0, start: null, end: null };
  if (last) {
    const end = map.get(last) > 0 ? last : addDays(last, -1);
    let d = end;
    while (map.get(d) > 0) { cur.len++; cur.start = d; d = addDays(d, -1); }
    if (cur.len) cur.end = end;
  }
  return { total, first, last, longest: best, current: cur };
}

/** 53 week columns (Sun..Sat) ending with the week of the last day. */
export function buildWindow(days) {
  if (!days.length) return { cols: [], max: 0 };
  const map = new Map(days);
  const last = days[days.length - 1][0];
  const dow = new Date(last + 'T00:00:00Z').getUTCDay();
  const start = addDays(last, -dow - 52 * 7);
  const cols = [];
  let max = 0;
  for (let c = 0; c < 53; c++) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const d = addDays(start, c * 7 + r);
      if (d > last) { col.push(null); continue; }
      const n = map.get(d) ?? 0;
      max = Math.max(max, n);
      col.push({ date: d, count: n });
    }
    cols.push(col);
  }
  for (const col of cols) for (const x of col) if (x) x.level = x.count === 0 ? 0 : Math.min(4, Math.ceil((x.count / max) * 4));
  return { cols, max, start, last };
}
