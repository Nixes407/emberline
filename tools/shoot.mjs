// Render staged game scenes to PNG via Playwright + headless Chromium.
// usage: node shoot.mjs <gameDir> <outDir> shot1.png?shot=cover shot2.png?shot=scoop ...
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const [gameDir, outDir, ...shots] = process.argv.slice(2);
const MIME = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = path.join(gameDir, decodeURIComponent(url.pathname));
  if (url.pathname === '/' || url.pathname.endsWith('/')) p = path.join(p, 'index.html');
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('console', m => { if (m.type() === 'error') console.log('  [console.error]', m.text().slice(0, 200)); });
page.on('pageerror', e => console.log('  [pageerror]', String(e).slice(0, 300)));

fs.mkdirSync(outDir, { recursive: true });
for (const spec of shots) {
  const [file, query] = spec.split('?');
  const url = `http://127.0.0.1:${port}/${query ? '?' + query : ''}`;
  await page.goto(url, { waitUntil: 'load' });
  try {
    await page.waitForFunction('window.__shotReady === true', null, { timeout: 20000 });
  } catch { console.log('  (no __shotReady, capturing anyway)', file); }
  await page.waitForTimeout(350);
  const target = path.join(outDir, file);
  await page.screenshot({ path: target, type: path.extname(file) === '.png' ? 'png' : 'jpeg', quality: path.extname(file) === '.png' ? undefined : 82 });
  const kb = (fs.statSync(target).size / 1024).toFixed(0);
  console.log(`  rendered ${file} (${kb} KB)`);
}
await browser.close();
server.close();
