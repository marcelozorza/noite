import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url), { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const tipos = { html: 'text/html; charset=utf-8', js: 'text/javascript', webmanifest: 'application/manifest+json', png: 'image/png' };
export const serve = dir => new Promise(ok => { const s = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': tipos[f.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, fecha: () => s.close() })); });
export const abre = async (w = 390, h = 844, extra = {}) => { const b = await chromium.launch({ args: ['--no-sandbox', '--disable-background-networking', '--disable-component-update', '--disable-sync'] }); const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', hasTouch: w < 800, isMobile: w < 800, ...extra }); const p = await c.newPage(); const erros = []; p.on('pageerror', e => erros.push('ERRO ' + e.message)); p.on('console', m => { if (m.type() === 'error') erros.push('console ' + m.text()); }); return { b, c, p, erros }; };
if (process.argv[1].endsWith('fotos.mjs')) {
  const s = await serve(new URL('../dist/demo', import.meta.url).pathname), { b, p, erros } = await abre(); fs.mkdirSync('/tmp/fotos', { recursive: true });
  const foto = n => p.screenshot({ path: `/tmp/fotos/${n}.png` }), para = ms => p.waitForTimeout(ms);
  await p.goto(s.url); await p.waitForSelector('.tela'); await para(400); await foto('1-noite');
  await p.locator('.atalhos [data-foca="2"]').click(); await para(700); await foto('2-zoom');
  await p.locator('.atalhos [data-trecho]').first().click(); await para(700); await foto('3-ondas');
  await p.locator('[data-ox="1"]').click(); await p.waitForSelector('.tela'); await para(400); await foto('4-ox');
  const k = await p.locator('.tela').boundingBox(); await p.touchscreen.tap(k.x + 79, k.y + 150); await para(200); await foto('5-cursor');
  for (const [i, a] of ['cochilos', 'historico', 'ajustes'].entries()) { await p.locator(`[data-aba=${a}]`).click(); await p.waitForSelector('h1'); await para(900); await p.screenshot({ path: `/tmp/fotos/${6 + i}-${a}.png`, fullPage: true }); }
  console.log(erros); await b.close(); s.fecha();
}
