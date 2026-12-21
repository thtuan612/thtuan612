// Builds a local preview page (light + dark at GitHub's README width) in profile/data/preview/.
// Usage: node profile/preview.mjs   then   npx http-server or: python3 -m http.server -d profile/data/preview 8080
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from './lib/data.mjs';
import { readmeBody } from './lib/readme.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const config = JSON.parse(fs.readFileSync(path.join(here, 'config.json'), 'utf8'));
const data = loadData(root);
const out = path.join(here, 'data', 'preview');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(here, 'cards'), path.join(out, 'cards'), { recursive: true });

const panel = (mode) => `
<section class="panel ${mode}">
  <h2>${mode === 'light' ? 'Light mode' : 'Dark mode'}</h2>
  <article class="markdown-body">${readmeBody(config, data, { mode, prefix: 'cards/' })}</article>
</section>`;

fs.writeFileSync(
  path.join(out, 'index.html'),
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Profile README preview</title>
<style>
  :root{--w:888px}
  body{margin:0;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;background:#8b949e22}
  .bar{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;padding:10px 16px;background:#161b22;color:#e6edf3}
  .bar button{border:1px solid #30363d;background:#21262d;color:#e6edf3;border-radius:6px;padding:4px 10px;cursor:pointer}
  .bar button.on{background:#1f6feb;border-color:#1f6feb}
  .panels{display:flex;flex-direction:column;align-items:center;gap:0}
  .panel{width:100%;padding:24px 0 40px;display:flex;flex-direction:column;align-items:center}
  .panel.light{background:#fff;color:#1f2328}
  .panel.dark{background:#0d1117;color:#e6edf3}
  .panel h2{font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.6;margin:0 0 12px;width:var(--w)}
  .markdown-body{width:var(--w);max-width:100%}
  .markdown-body p{margin:0 0 16px}
  .markdown-body img{vertical-align:middle}
</style></head>
<body>
<div class="bar"><strong>README width</strong>
  <button data-w="700px">700</button><button data-w="830px">830</button><button data-w="888px" class="on">888</button><button data-w="1012px">1012</button>
  <span style="opacity:.6;margin-left:auto">${data.sample ? 'SAMPLE data: run fetch.mjs with a token for real numbers' : 'live data'}</span>
</div>
<div class="panels">${panel('light')}${panel('dark')}</div>
<script>
document.querySelectorAll('.bar button').forEach(b=>b.onclick=()=>{
  document.documentElement.style.setProperty('--w',b.dataset.w);
  document.querySelectorAll('.bar button').forEach(x=>x.classList.toggle('on',x===b));
});
</script>
</body></html>
`,
);
console.log('Preview written to profile/data/preview/index.html');
