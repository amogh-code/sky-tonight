// Opens the page in a real browser and uses it: node tests/browser.mjs [address]
// Needs Playwright (npm i -g playwright). Without an address it serves this folder itself.
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
let base = process.argv[2], server; if (!base) { server = http.createServer(async (q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; try { const b = await readFile(path.join(root, p)); r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0); base = `http://localhost:${server.address().port}/`; }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const ok = (name, yes, more = '') => { if (!yes) bad++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${name} ${more}`); };

async function visit(name, view, run) {
  const page = await browser.newPage({ timezoneId: 'Asia/Kolkata', ...view }), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  try { await run(page); } catch (e) { ok(`${name}: finished`, false, e.message.split('\n')[0]); } ok(`${name}: no errors`, !errors.length, errors.join(' | ')); await page.close();
}
const settle = page => page.waitForFunction(() => document.body.classList.contains('ready') && window.sky.pair && window.sky.list.length, null, { timeout: 45000 });

await Promise.all([
  visit('laptop', { viewport: { width: 700 + 100, height: 520 } }, async page => {
    await page.goto(base); await settle(page); ok('start page opens on a first visit', await page.isVisible('#start')); await page.waitForTimeout(800); ok('start page counts satellites overhead', +(await page.innerText('#start h2 b')).replace(/\D/g, '') > 200, await page.innerText('#start h2'));
    await page.click('#tell'); await page.waitForTimeout(900); ok('more about it opens below', await page.evaluate(() => document.querySelector('#start').scrollTop > 200)); await page.click('#go'); await page.waitForTimeout(900); ok('start page closes', !(await page.$('#start')));
    ok('the time is live', await page.evaluate(() => Math.abs(sky.sim - Date.now()) < 3000)); ok('credit is on the page', await page.evaluate(() => !!document.querySelector('script[src*="signature.js"]')));
    await page.click('#play'); await page.click('.toys [data-id=race]'); await page.waitForTimeout(900); ok('a lesson opens', /Slow one down/.test(await page.innerText('#say'))); await page.keyboard.press('Escape'); await page.waitForTimeout(500); ok('Escape brings the sky back, live', await page.evaluate(() => !sky.lesson && sky.live && sky.liftGoal === 0));
    await page.click('#where'); await page.fill('#find', 'reyk'); await page.click('.hits button'); ok('a new place is used', await page.evaluate(() => sky.place.name.startsWith('Reyk') && sky.place.lat > 60)); await page.reload(); await settle(page); ok('the place is remembered and the start page is not shown twice', await page.evaluate(() => sky.place.name.startsWith('Reyk') && !document.querySelector('#start')));
  }),
  visit('sun', { viewport: { width: 800, height: 520 } }, async page => {
    await page.goto(`${base}?t=2026-12-23T16:30:00%2B05:30&at=12.97,77.56`); await settle(page); await page.waitForTimeout(400); const s = await page.evaluate(() => sky.sunAt); await page.mouse.move(...s); await page.mouse.down(); for (let i = 1; i < 9; i++) await page.mouse.move(s[0], s[1] + i * 32); await page.waitForTimeout(300); const a = await page.evaluate(() => sky.sunAlt); await page.mouse.up(); ok('pulling the sun down brings the night', a < -6, `${a.toFixed(1)} degrees`);
    await page.waitForFunction(() => sky.ribbon.passes.length > 5, null, { timeout: 30000 }); const p = await page.evaluate(() => { const q = [...sky.ribbon.passes].sort((a, b) => a.mag - b.mag)[0]; sky.showPass(q); return q.i; }); await page.waitForTimeout(2500); ok('a pass shows a satellite you can see', await page.evaluate(i => sky.list.some(n => n.i === i && n.seen), p)); ok('its card is open', await page.isVisible('#card'));
    await page.evaluate(() => sky.playFilm()); await page.waitForTimeout(1500); ok('the film runs', await page.evaluate(() => !!sky.film && sky.speed > 50));
  }),
  visit('phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async page => {
    await page.goto(`${base}?t=2026-12-23T18:50:00%2B05:30&at=12.97,77.56`); await settle(page); ok('nothing spills sideways', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); const hit = await page.evaluate(() => [...document.querySelectorAll('#menu button,#film')].every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.right <= innerWidth + 1 && r.bottom < innerHeight - 58; })); ok('buttons are big enough, on screen and clear of the credit', hit);
    await page.tap('#set'); await page.waitForTimeout(600); ok('panel opens from the bottom', await page.evaluate(() => Math.abs(document.querySelector('#sheet').getBoundingClientRect().bottom - innerHeight) < 2)); await page.tap('#shut'); for (const id of ['throw', 'shadow', 'six', 'phone', 'smash', 'what']) { await page.evaluate(i => sky.enter(i), id); await page.waitForTimeout(450); const fits = await page.evaluate(() => { const r = document.querySelector('#leave').getBoundingClientRect(), t = document.querySelector('#lesson').getBoundingClientRect(); return r.bottom < innerHeight - 58 && t.top > 90 && r.right <= innerWidth; }); ok(`${id} fits`, fits); await page.evaluate(() => sky.leave()); }
  }),
]);
await browser.close(); server?.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
