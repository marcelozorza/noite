import { serve, abre } from './fotos.mjs';
const s = await serve(new URL('../dist/demo', import.meta.url).pathname);
for (const [w, h] of [[360, 740], [768, 1024], [1280, 800]]) {
  const { b, p, erros } = await abre(w, h); await p.goto(s.url); await p.waitForSelector('.tela'); await p.locator('[data-ox="1"]').click(); await p.waitForTimeout(600);
  for (const a of ['noite', 'cochilos', 'historico', 'ajustes']) {
    if (a !== 'noite') { await p.locator(`[data-aba=${a}]`).click(); await p.waitForFunction(() => !document.querySelector('.espera')); await p.waitForTimeout(500); }
    if (a === 'cochilos') { await p.locator('[data-abre-cochilo="0"]').click(); await p.waitForTimeout(900); }
    const m = await p.evaluate(() => {
      const W = document.documentElement.clientWidth, fora = [...document.querySelectorAll('#app *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1) && !e.closest('.atalhos') && !e.closest('.rola') && !e.closest('svg'); }).map(e => e.tagName + '.' + e.className);
      const pequeno = [...document.querySelectorAll('#app *, #abas *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map(e => e.tagName + ':' + e.textContent.slice(0, 20));
      const alvo = [...document.querySelectorAll('button, summary, input')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 40 || r.width < 40) && !e.classList.contains('elo'); }).map(e => e.className + ':' + e.textContent.slice(0, 20) + Math.round(e.getBoundingClientRect().height));
      return { rolaX: document.documentElement.scrollWidth - W, fora: fora.slice(0, 5), pequeno: pequeno.slice(0, 5), alvo: alvo.slice(0, 6) };
    });
    console.log(w, a, JSON.stringify(m)); await p.screenshot({ path: `/tmp/fotos/${w}-${a}.png`, fullPage: w > 400 });
  }
  console.log(w, 'erros', erros.filter(e => !e.includes('404'))); await b.close();
}
s.fecha();
