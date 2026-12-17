/* Gera dist/pwa (app ligado à conta) e dist/demo (só exemplo). Uso: node construir.mjs */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
const R = path.dirname(new URL(import.meta.url).pathname), le = f => fs.readFileSync(path.join(R, f), 'utf8'), require = createRequire(import.meta.url);
const fonte = 'data:font/woff2;base64,' + fs.readFileSync(path.join(R, 'fonte/mona-sans-latin-wdth-normal.woff2')).toString('base64');
const css = le('src/estilo.css').replace('FONTE', fonte), semModulo = s => s.replace(/\nif \(typeof module[\s\S]*$/, '\n');
const js = demo => `{\n'use strict';\nconst DEMO = ${demo};\n` + ['analise', 'texto', 'exemplo', 'api', 'guarda', ...(demo ? [] : ['conexao']), 'grafico', 'telas'].map(f => semModulo(le(`src/${f}.js`))).join('\n') + '\n}\n';
const DESCRICAO = 'Linha do tempo do sono com os batimentos sobrepostos às fases.';
const icone = (margem) => { const e = 1 - margem * 2, p = (x, y) => `${(512 * (margem + x * e)).toFixed(1)} ${(512 * (margem + y * e)).toFixed(1)}`, r = (x, y, w, h, c) => `<rect x="${512 * (margem + x * e)}" y="${512 * (margem + y * e)}" width="${512 * w * e}" height="${512 * h * e}" fill="${c}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="#ffffff"/>${r(.08, .5, .2, .42, '#3266e4')}${r(.28, .5, .2, .42, '#801d87')}${r(.48, .5, .2, .42, '#2a9d91')}${r(.68, .5, .24, .42, '#d06217')}<path d="M${p(.08, .5)}L${p(.28, .56)}L${p(.46, .6)}L${p(.6, .5)}L${p(.7, .12)}L${p(.8, .4)}L${p(.92, .46)}L${p(.92, .3)}" fill="none"/><path d="M${p(.08, .48)}C${p(.18, .5)} ${p(.2, .62)} ${p(.32, .62)}S${p(.5, .62)} ${p(.57, .54)}S${p(.64, .14)} ${p(.7, .14)}S${p(.78, .4)} ${p(.92, .44)}" fill="none" stroke="#2a1219" stroke-width="${30 * e}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${512 * (margem + .7 * e)}" cy="${512 * (margem + .14 * e)}" r="${34 * e}" fill="#d11f3c" stroke="#ffffff" stroke-width="${12 * e}"/></svg>`; };
const grava = (f, c) => { fs.mkdirSync(path.dirname(path.join(R, f)), { recursive: true }); fs.writeFileSync(path.join(R, f), c); };
fs.rmSync(path.join(R, 'dist'), { recursive: true, force: true });

/* demonstração */
grava('dist/demo/index.html', `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Linha da noite</title>
<meta name="claude:search" content="Demonstração de um aplicativo de sono que mostra as fases do sono, os batimentos cardíacos e a oxigenação na mesma linha do tempo. Analisa como foi cada despertar, se houve pico de batimentos, os cochilos e sinais ligados à respiração. Usa dados inventados.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#ffffff">
<style>${css}</style>
</head>
<body>
${le('src/pagina.html')}<script>${js(true)}</script>
</body>
</html>
`);

/* app */
const script = js(false), hash = s => `'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`;
const pwa = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Linha da noite</title>
<meta name="description" content="${DESCRICAO}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#ffffff">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' ${hash(script)}; style-src 'unsafe-inline'; font-src data:; img-src 'self' data:; connect-src 'self' https://health.googleapis.com https://oauth2.googleapis.com; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icones/192.png">
<link rel="apple-touch-icon" href="icones/192.png">
<style>${css}</style>
</head>
<body>
${le('src/pagina.html')}<script src="config.js"></script>
<script>${script}</script>
</body>
</html>
`;
grava('dist/pwa/index.html', pwa);
grava('dist/pwa/config.js', fs.existsSync(path.join(R, 'config.js')) ? le('config.js') : "/* ID do cliente OAuth criado no Google Cloud. Não é senha: o Google só aceita este ID vindo do endereço cadastrado. */\nwindow.NOITE_CLIENTE = '';\n");
grava('dist/pwa/manifest.webmanifest', JSON.stringify({ name: 'Linha da noite', short_name: 'Noite', description: DESCRICAO, lang: 'pt-BR', start_url: './', scope: './', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff', icons: [{ src: 'icones/192.png', sizes: '192x192', type: 'image/png' }, { src: 'icones/512.png', sizes: '512x512', type: 'image/png' }, { src: 'icones/mascara.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 2));
const versao = crypto.createHash('sha256').update(pwa).digest('hex').slice(0, 10);
grava('dist/pwa/sw.js', `/* Guarda a casca do app para abrir sem internet. Não toca nas chamadas ao Google. */
const CASCA = 'noite-${versao}', ARQUIVOS = ['./', 'config.js', 'manifest.webmanifest', 'icones/192.png', 'icones/512.png'];
addEventListener('install', e => e.waitUntil(caches.open(CASCA).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('noite-') && k !== CASCA).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const pagina = e.request.mode === 'navigate';
  e.respondWith((pagina ? fetch(u.href, { cache: 'no-cache' }) : fetch(e.request, { cache: 'no-cache' })).then(r => { if (r.ok) { const copia = r.clone(); caches.open(CASCA).then(c => c.put(pagina ? './' : e.request, copia)); } return r; }).catch(() => caches.match(pagina ? './' : e.request, { ignoreSearch: true })));
});
`);
const sharp = require(process.env.SHARP || 'sharp');
fs.mkdirSync(path.join(R, 'dist/pwa/icones'), { recursive: true });
for (const [n, t, m] of [['192', 192, .04], ['512', 512, .04], ['mascara', 512, .16]]) await sharp(Buffer.from(icone(m))).resize(t, t).png().toFile(path.join(R, `dist/pwa/icones/${n}.png`));
for (const f of ['dist/demo/index.html', 'dist/pwa/index.html']) console.log(f, (fs.statSync(path.join(R, f)).size / 1024).toFixed(0) + ' KB');
