#!/usr/bin/env node
// Assembles the website for GitHub Pages: the landing page (docs/) plus the
// installable web app at /app/ with the Digital Node samples.
// Usage: node tools/build-web.js [outDir]   (run `npm run samples` first)
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), OUT = path.resolve(process.argv[2] || path.join(ROOT, 'site')), APP = path.join(OUT, 'app');
const PACK = path.join(ROOT, 'samples', 'Digital Node');
if (!fs.existsSync(path.join(PACK, 'index.json'))) { console.error('Sample pack missing: run `npm run samples` first.'); process.exit(1); }

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'docs'), OUT, { recursive: true });
fs.cpSync(path.join(ROOT, 'src'), APP, { recursive: true });
fs.cpSync(path.join(ROOT, 'web'), APP, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'node_modules', 'lamejs', 'lame.min.js'), path.join(APP, 'lame.min.js'));
fs.cpSync(PACK, path.join(APP, 'samples', 'Digital Node'), { recursive: true });

let build = String(Date.now());
try { build = cp.execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim() + '-' + build; } catch { }
const sw = path.join(APP, 'sw.js');
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace('__BUILD__', build));

const idx = path.join(APP, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
const swap = (a, b) => { if (!html.includes(a)) throw new Error('Missing in index.html: ' + a); html = html.replace(a, b); };
swap('<script src="../node_modules/lamejs/lame.min.js"></script>', '<script src="lame.min.js"></script>');
swap('</head>', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="apple-touch-icon.png">\n</head>');
swap('</body>', '<script src="pwa.js"></script>\n</body>');
fs.writeFileSync(idx, html);

const size = d => fs.readdirSync(d, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
console.log(`Website built in ${OUT} (${(size(OUT) / 1048576).toFixed(1)} MB, build ${build})`);
