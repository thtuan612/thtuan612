// Draws every card (light + dark) into profile/cards/ and writes README.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble, fontFaces, makeCtx, makeTheme } from './lib/common.mjs';
import { buildSpecs } from './lib/cards.mjs';
import { loadData } from './lib/data.mjs';
import { faceGrid } from './lib/face.mjs';
import { readme } from './lib/readme.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const config = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8'));
const data = loadData(root);
const face = await faceGrid(path.resolve(root, config.photo || ''), config.photoCrop);

const themes = {
  light: makeTheme('light', config.colors.light),
  dark: makeTheme('dark', config.colors.dark),
};
const specs = buildSpecs({ config, data, face });
const list = [specs.header, specs.about, specs.stack, specs.stats, specs.languages, specs.streak, specs.projects, ...specs.projectCards, ...specs.linkButtons, specs.footer];

const outDir = path.join(here, 'cards');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

let bytes = 0;
for (const spec of list) {
  const built = {};
  const chars = { 400: new Set(), 700: new Set() };
  for (const name of ['light', 'dark']) {
    const ctx = makeCtx({ w: spec.w, h: spec.h, T: themes[name], animOpts: spec.anim });
    const res = spec.build(ctx);
    built[name] = { ctx, res };
    for (const wgt of [400, 700]) for (const ch of ctx.chars[wgt]) chars[wgt].add(ch);
  }
  const fonts = await fontFaces(chars);
  for (const name of ['light', 'dark']) {
    const { ctx, res } = built[name];
    const svg = assemble(ctx, { title: spec.title, desc: spec.desc, body: res.body, extraCss: res.extraCss }, fonts);
    fs.writeFileSync(path.join(outDir, `${spec.id}-${name}.svg`), svg);
    bytes += svg.length;
  }
}
fs.writeFileSync(path.join(root, 'README.md'), readme(config, data));
console.log(`Rendered ${list.length} cards x 2 themes (${(bytes / 1024).toFixed(0)} KB)${data.sample ? ' with SAMPLE data' : ''}${face.placeholder ? ', placeholder portrait (no photo found)' : ''}.`);
