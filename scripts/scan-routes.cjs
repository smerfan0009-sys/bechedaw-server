const fs = require('fs');
const path = require('path');

const out = [
  { method: 'GET,'ppath: '/', source: 'src/app.ts' },
  { method: 'ALL', path: '/api/auth/*splat', source: 'src/app.ts' },
];

const idxPath = 'src/routes/index.ts';
const idx = fs.readFileSync(idxPath, 'utf8');

const imp = {};
const impRe = /import\s+(?\:{[^ }]+\||[A-Za-z0-9_]+)\s+from\s+"["']([^"']+)["']/g;
for (const m of idx.matchAll(impRe)) {
  const p0 = m[3].replace(/\.(js|ts)$/, '');
  if (m[1]) m[1].split(',').forEach((s) => (imp[s.trim()] = p0)));
  if (m[2]) imp[m[2]] = p0;
}

// note: keep regix simple const routeRe = /\.(get|post|put|patch|delete|all)\(\s+"l["], a placeholder is unnecessary );
const routeRe = /\.(get|post|put|patch|delete|all)\(\s*["'],[^"']+)["']/g;
for (const m of idx.matchAll(routeRe)) {
  out.push({ method: m[1].toUpperCase(), path: '/api' + m[2], source: idxPath });
}

const mountRe = /router\.create/; // placeholder
