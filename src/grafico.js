/* Linha do tempo da noite. Um eixo de tempo só. Cada medida tem o seu painel e a sua escala, e as fases do sono passam por trás de todos. */
const COR = {
  fundo: '#ffffff', linha: '#e3dadd', tinta: '#2a1219', tinta2: '#6f565d', pico: '#d11f3c', inverso: '#ffffff',
  awake: '#d06217', restless: '#d06217', rem: '#2a9d91', light: '#3266e4', deep: '#801d87', asleep: '#8d757c'
};
const CURTO = { awake: 'Acord.', restless: 'Inquieto', rem: 'REM', light: 'Leve', deep: 'Prof.', asleep: 'Sono' };
const semMovimento = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const relogio = (t, seg) => { const d = new Date(t); return dois(d.getHours()) + ':' + dois(d.getMinutes()) + (seg ? ':' + dois(d.getSeconds()) : ''); };
const inteiro = v => Math.round(v);
const virgula = (v, casas = 1) => v.toFixed(casas).replace('.', ',').replace('-', '−');

function criaGrafico(tela, { aoLer = () => { }, aoVer = () => { } } = {}) {
  const cx = tela.getContext('2d'), CALHA = 52, ALT = { topo: 34, fc: 190, vao: 14, ox: 84, pista: 21, eixo: 28 };
  let N = null, gr = null, linhaFc = null, sp = VAZIA, lim = null, toda = null, vista = null, larg = 0, alt = 0, dpr = 1;
  let cur = null, curX = null, sel = null, esc = null, pistas = [], quadro = 0, anim = 0, embalo = 0;

  const util = () => larg - CALHA;
  const X = t => (t - vista.a) / (vista.b - vista.a) * util();
  const T = x => vista.a + x / util() * (vista.b - vista.a);
  const fonte = (px, peso = 500) => { cx.font = `condensed ${peso} ${px}px Mona, "Arial Narrow", sans-serif`; try { cx.fontStretch = 'condensed'; } catch { } };
  const temOx = () => sp.t.length > 9;
  const faixas = () => {
    const a = ALT.topo, b = a + ALT.fc, c = temOx() ? b + ALT.vao : b, d = temOx() ? c + ALT.ox : b, e = d + ALT.vao;
    return { fcA: a, fcB: b, oxA: c, oxB: d, pA: e, pB: e + pistas.length * ALT.pista };
  };
  const altura = () => faixas().pB + ALT.eixo;

  function mostra(noite, dados, { antes = 12 * MIN, depois = 22 * MIN } = {}) {
    N = noite; sp = dados.sp || VAZIA; if (sp.t.length) { const i = indice(sp.t, N.ini - HORA), j = indice(sp.t, N.fim + HORA); sp = { t: sp.t.subarray(i, j), v: sp.v.subarray(i, j) }; }
    const fc = dados.fc || VAZIA, u = fc.t.length ? fc.t[fc.t.length - 1] : 0;
    toda = { a: N.ini - antes, b: Math.max(N.fim + 6 * MIN, Math.min(N.fim + depois, u || N.fim + depois)) };
    lim = { a: N.ini - 45 * MIN, b: Math.max(toda.b, Math.min(N.fim + 70 * MIN, u || 0)) };
    gr = grade(fc, lim.a, lim.b); linhaFc = suaviza(gr.v, 3);
    const tem = new Set(N.segs.map(s => s.k)), ordem = ['awake', 'restless', 'rem', 'light', 'deep', 'asleep'];
    pistas = N.segs.some(s => s.k === 'rem' || s.k === 'light' || s.k === 'deep') ? ordem.filter(k => k !== 'restless' && k !== 'asleep' || tem.has(k)) : ordem.filter(k => tem.has(k));
    let lo = Infinity, hi = -Infinity;
    const i0 = Math.max(0, Math.floor((N.ini - gr.a) / gr.passo)), i1 = Math.min(linhaFc.length - 1, Math.ceil((N.fim + 5 * MIN - gr.a) / gr.passo));
    for (let i = i0; i <= i1; i++) { const v = linhaFc[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (!(hi >= lo)) { lo = 50; hi = 88; } if (hi - lo < 34) hi = lo + 34;
    esc = { fcA: Math.floor((lo - 2) / 5) * 5, fcB: Math.ceil((hi + 4) / 5) * 5, oxA: 90, oxB: 100 };
    if (temOx()) { let m = 100; for (const v of sp.v) if (v > 50 && v < m) m = v; esc.oxA = Math.min(90, Math.floor((m - 1) / 5) * 5); }
    vista = { ...toda }; sel = null; cur = null; curX = null; mede(); desenha(); aoLer(null); aoVer({ inteira: true, sel: null });
  }
  function mede() {
    larg = tela.clientWidth || tela.parentElement.clientWidth || 360; alt = N ? altura() : 300; dpr = Math.min(3, globalThis.devicePixelRatio || 1);
    tela.style.height = alt + 'px'; const w = Math.round(larg * dpr), h = Math.round(alt * dpr);
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
  }
  const pede = () => { if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; desenha(); }); };

  /* ---- desenho ---- */
  /* Pontos da linha para a vista atual. Longe, junta leituras e guarda mínimo e máximo, para o pico não sumir na média. */
  function pontos() {
    const g = gr, n = linhaFc.length, porPx = (vista.b - vista.a) / util() / g.passo, junto = Math.max(1, Math.ceil(porPx * 1.6)), out = [];
    const i0 = Math.max(0, Math.floor((vista.a - g.a) / g.passo / junto) * junto - junto), i1 = Math.min(n - 1, Math.ceil((vista.b - g.a) / g.passo) + junto);
    for (let i = i0; i <= i1; i += junto) {
      let s = 0, q = 0, lo = Infinity, hi = -Infinity;
      for (let j = i; j < Math.min(n, i + junto); j++) { const v = linhaFc[j]; if (v === v) { s += v; q++; if (v < lo) lo = v; if (v > hi) hi = v; } }
      out.push(q ? { x: X(g.a + (i + (junto - 1) / 2) * g.passo), m: s / q, lo, hi } : null);
    }
    return out;
  }
  const trechosDe = p => { const r = []; let a = null; for (const x of p) { if (!x) { a = null; continue; } if (!a) r.push(a = []); a.push(x); } return r.filter(t => t.length > 1); };
  function horas(f) {
    const vao = vista.b - vista.a, passo = [1, 2, 5, 10, 15, 30, 60, 120, 180].map(m => m * MIN).find(p => p / vao * util() >= 50) || 240 * MIN;
    const z = inicioDoDia(diaLocal(vista.a)); let t = z + Math.ceil((vista.a - z) / passo) * passo;
    fonte(13); cx.textAlign = 'center'; cx.textBaseline = 'alphabetic'; cx.lineWidth = 1;
    for (; t < vista.b; t += passo) {
      const x = X(t); if (x < 0 || x > util()) continue;
      cx.strokeStyle = COR.tinta; cx.globalAlpha = .1; cx.beginPath(); cx.moveTo(Math.round(x) + .5, f.fcA); cx.lineTo(Math.round(x) + .5, f.pB + 5); cx.stroke(); cx.globalAlpha = 1;
      if (x > 14 && x < util() - 12 && !(cur !== null && Math.abs(X(cur) - x) < 44)) { cx.fillStyle = COR.tinta2; cx.fillText(passo >= HORA ? new Date(t).getHours() + 'h' : relogio(t), x, f.pB + 20); }
    }
  }
  function regua(y, vals, un = '') {
    fonte(13); cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.lineWidth = 1;
    for (const v of vals) {
      const p = Math.round(y(v)) + .5; cx.strokeStyle = COR.tinta; cx.globalAlpha = .1; cx.beginPath(); cx.moveTo(0, p); cx.lineTo(util(), p); cx.stroke(); cx.globalAlpha = 1;
      cx.fillStyle = COR.tinta2; cx.fillText(v + un, util() + 8, p);
    }
  }
  const YF = v => { const f = faixas(); return f.fcB - (Math.min(esc.fcB, Math.max(esc.fcA, v)) - esc.fcA) / (esc.fcB - esc.fcA) * (f.fcB - f.fcA); };
  const YO = v => { const f = faixas(); return f.oxB - (Math.min(100, Math.max(esc.oxA, v)) - esc.oxA) / (100 - esc.oxA) * (f.oxB - f.oxA); };
  const dentro = (y0, y1, fn) => { cx.save(); cx.beginPath(); cx.rect(0, y0, util(), y1 - y0); cx.clip(); fn(); cx.restore(); };
  function bolinha(x, y, r, cor) { cx.beginPath(); cx.arc(x, y, r + 2, 0, 7); cx.fillStyle = COR.fundo; cx.fill(); cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fillStyle = cor; cx.fill(); }

  function desenha() {
    if (!N || !larg) return;
    const f = faixas(), W = util(); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, larg, alt);
    const vis = N.segs.filter(s => s.b > vista.a && s.a < vista.b), pts = trechosDe(pontos());
    /* fases por trás dos painéis */
    dentro(f.fcA, f.oxB, () => {
      for (const s of vis) { if (s.vao) continue; const x = X(s.a), w = X(s.b) - x; cx.globalAlpha = .11; cx.fillStyle = COR[s.k]; cx.fillRect(x, f.fcA, w + .4, f.fcB - f.fcA); if (temOx()) cx.fillRect(x, f.oxA, w + .4, f.oxB - f.oxA); }
      cx.globalAlpha = 1;
    });
    const passoFc = esc.fcB - esc.fcA > 55 ? 20 : 10, vf = []; for (let v = Math.ceil(esc.fcA / passoFc) * passoFc; v < esc.fcB; v += passoFc) if (YF(v) > f.fcA + 18 && !(temOx() && YF(v) > f.fcB - 9)) vf.push(v);
    regua(YF, vf); if (temOx()) { const vo = []; for (let v = esc.oxA; v <= 100; v += esc.oxA < 85 ? 10 : 5) vo.push(v); regua(YO, vo, '%'); }
    horas(f);
    /* área abaixo da linha, na cor da fase */
    dentro(f.fcA, f.fcB, () => {
      const area = new Path2D(), faixa = new Path2D(), meio = new Path2D();
      for (const p of pts) {
        area.moveTo(p[0].x, f.fcB); for (const q of p) area.lineTo(q.x, YF(q.m)); area.lineTo(p[p.length - 1].x, f.fcB); area.closePath();
        p.forEach((q, i) => i ? faixa.lineTo(q.x, YF(q.hi) - .4) : faixa.moveTo(q.x, YF(q.hi) - .4)); for (let i = p.length - 1; i >= 0; i--) faixa.lineTo(p[i].x, YF(p[i].lo) + .4); faixa.closePath();
        p.forEach((q, i) => i ? meio.lineTo(q.x, YF(q.m)) : meio.moveTo(q.x, YF(q.m)));
      }
      for (const s of vis) { if (s.vao) continue; cx.save(); cx.beginPath(); cx.rect(X(s.a), f.fcA, X(s.b) - X(s.a) + .4, f.fcB - f.fcA); cx.clip(); cx.globalAlpha = .42; cx.fillStyle = COR[s.k]; cx.fill(area); cx.restore(); }
      cx.globalAlpha = .26; cx.fillStyle = COR.tinta; cx.fill(faixa); cx.globalAlpha = 1;
      cx.strokeStyle = COR.tinta; cx.lineWidth = 2; cx.lineJoin = cx.lineCap = 'round'; cx.stroke(meio);
      if (!pts.length) { fonte(15); cx.fillStyle = COR.tinta2; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('Sem leitura de batimentos neste trecho', W / 2, (f.fcA + f.fcB) / 2); }
      /* ondas repetidas */
      for (const g of N.ondas.grupos) {
        let a = X(g.a - 20 * SEG), b = X(g.b + 20 * SEG); if (b < 0 || a > W) continue; const m = (a + b) / 2, l = Math.max(27, b - a), n = Math.round(l / 9), q = l / n; a = m - l / 2; b = m + l / 2;
        cx.strokeStyle = COR.tinta; cx.lineWidth = 1.8; cx.beginPath();
        for (let x = a; x <= b + .01; x += .5) { const y = f.fcB - 9 - Math.sin((x - a) / q * 2 * Math.PI) * 3.4; x === a ? cx.moveTo(x, y) : cx.lineTo(x, y); } cx.stroke();
      }
    });
    /* oxigenação */
    if (temOx()) dentro(f.oxA - 3, f.oxB + 3, () => {
      cx.strokeStyle = COR.tinta; cx.lineWidth = 2; cx.lineJoin = cx.lineCap = 'round'; cx.beginPath(); let u = -Infinity;
      const i0 = Math.max(0, indice(sp.t, vista.a) - 1), i1 = Math.min(sp.t.length - 1, indice(sp.t, vista.b) + 1);
      for (let i = i0; i <= i1; i++) { const x = X(sp.t[i]), y = YO(sp.v[i]); sp.t[i] - u > 6 * MIN ? cx.moveTo(x, y) : cx.lineTo(x, y); u = sp.t[i]; } cx.stroke();
      if (N.ox) for (const q of N.ox.quedas) bolinha(X(q.em), YO(q.min), 4, COR.pico);
    });
    /* fases em pistas */
    dentro(f.pA - 2, f.pB + 2, () => {
      const ya = k => f.pA + pistas.indexOf(k) * ALT.pista;
      cx.strokeStyle = COR.tinta2; cx.globalAlpha = .55; cx.lineWidth = 1; cx.beginPath();
      vis.forEach((s, i) => { const p = vis[i - 1]; if (!p || p.b !== s.a || p.vao || s.vao) return; const x = Math.round(X(s.a)) + .5, a = ya(p.k) + ALT.pista / 2, b = ya(s.k) + ALT.pista / 2; cx.moveTo(x, a); cx.lineTo(x, b); }); cx.stroke(); cx.globalAlpha = 1;
      for (const s of vis) {
        const x = X(s.a), w = Math.max(2, X(s.b) - x), y = ya(s.k) + 4, h = ALT.pista - 8;
        if (s.vao) { cx.strokeStyle = COR.awake; cx.lineWidth = 1.5; cx.setLineDash([3, 4]); cx.beginPath(); cx.moveTo(x + 2, y + h / 2); cx.lineTo(x + w - 2, y + h / 2); cx.stroke(); cx.setLineDash([]); continue; }
        cx.fillStyle = COR[s.k]; cx.beginPath(); cx.roundRect(x, y, w, h, Math.min(3, w / 2)); cx.fill();
      }
    });
    fonte(13); cx.textAlign = 'left'; cx.textBaseline = 'middle';
    pistas.forEach((k, i) => { const y = f.pA + (i + .5) * ALT.pista; cx.fillStyle = COR[k]; cx.beginPath(); cx.roundRect(W + 4, y - 4.5, 3, 9, 1.5); cx.fill(); cx.fillStyle = COR.tinta2; cx.fillText(CURTO[k], W + 11, y + .5); });
    fonte(13, 650); cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.fillStyle = COR.tinta; cx.fillText('bpm', W + 8, f.fcA + 5); if (temOx()) rotulo('Oxigenação', f.oxA);
    despertarNoDesenho(f);
    if (cur !== null) cursor(f);
  }
  function rotulo(txt, y) {
    fonte(13, 600); cx.textAlign = 'left'; cx.textBaseline = 'middle'; const w = cx.measureText(txt).width;
    cx.globalAlpha = .82; cx.fillStyle = COR.fundo; cx.beginPath(); cx.roundRect(6, y + 5, w + 12, 20, 5); cx.fill(); cx.globalAlpha = 1; cx.fillStyle = COR.tinta; cx.fillText(txt, 12, y + 15.5);
  }
  function despertarNoDesenho(f) {
    const W = util(), perto = vista.b - vista.a <= 95 * MIN, postos = [], ocupados = [];
    for (const e of N.eventos) {
      const x = X(e.t); if (x < -8 || x > W + 8) continue;
      let fila = 0; if (postos.some(p => p.fila === 0 && x - p.x < 23)) fila = 1; postos.push({ x, fila });
      const y = 13 + (fila ? 20 : 0), cor = e.pico ? COR.pico : COR.tinta2, xx = Math.min(W - 11, Math.max(11, x));
      cx.strokeStyle = cor; cx.lineWidth = 1.5; cx.globalAlpha = .95; cx.beginPath(); cx.moveTo(x, y + 10); cx.lineTo(x, f.pB); cx.stroke(); cx.globalAlpha = 1;
      cx.beginPath(); cx.arc(xx, y, 10, 0, 7); cx.fillStyle = e.pico ? COR.pico : COR.fundo; cx.fill(); if (!e.pico) { cx.strokeStyle = COR.tinta2; cx.stroke(); }
      fonte(13, 700); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = e.pico ? COR.inverso : COR.tinta; cx.fillText(e.n, xx, y + .5);
    }
    for (const e of N.curtos) { const x = X(e.t); if (x < 0 || x > W) continue; cx.strokeStyle = COR.pico; cx.lineWidth = 1; cx.globalAlpha = .8; cx.setLineDash([2, 3]); cx.beginPath(); cx.moveTo(x, f.fcA - 6); cx.lineTo(x, f.fcB); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1; bolinha(x, f.fcA - 8, 3.5, COR.pico); }
    for (const e of [...N.eventos, ...N.curtos]) {
      if (!e.fc.ok) continue; const x = X(e.fc.picoEm), y = YF(e.fc.pico); if (x < 0 || x > W) continue;
      if (perto && sel === e.id) {
        const a = X(Math.max(e.iniBloco, e.t - 12 * MIN)), b = X(e.t - 2 * MIN), yb = YF(e.fc.base);
        cx.strokeStyle = COR.tinta; cx.setLineDash([4, 4]); cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(Math.max(0, a), yb); cx.lineTo(b, yb); cx.stroke(); cx.setLineDash([]);
        let fundo = yb; for (let i = Math.max(0, Math.round((T(Math.max(4, a)) - gr.a) / gr.passo)); i < linhaFc.length && X(gr.a + i * gr.passo) < Math.max(4, a) + 66; i++) if (linhaFc[i] === linhaFc[i]) fundo = Math.max(fundo, YF(linhaFc[i]));
        etiqueta('antes ' + inteiro(e.fc.base), Math.max(4, a) + 4, Math.min(f.fcB - 12, fundo + 15), 'left', ocupados);
      }
      if (!e.pico && !(perto && sel === e.id)) continue; if (e.tipo === 'curto' && sel !== e.id) continue;
      bolinha(x, y, 4, e.pico ? COR.pico : COR.tinta2); etiqueta(String(inteiro(e.fc.pico)), x + 9, y - 1, 'left', ocupados);
    }
  }
  function etiqueta(txt, x, y, alinha, ocupados) {
    fonte(14, 700); const w = cx.measureText(txt).width, W = util(); if (x + w + 8 > W) x = x - w - 22; const r = { a: x - 3, b: x + w + 3, c: y - 9, d: y + 9 };
    if (ocupados.some(o => r.a < o.b && r.b > o.a && r.c < o.d && r.d > o.c)) return; ocupados.push(r);
    cx.globalAlpha = .8; cx.fillStyle = COR.fundo; cx.beginPath(); cx.roundRect(r.a, r.c, r.b - r.a, 18, 5); cx.fill(); cx.globalAlpha = 1; cx.textAlign = 'left'; cx.textBaseline = 'middle'; cx.fillStyle = COR.tinta; cx.fillText(txt, x, y + .5);
  }
  function leitura(t) {
    const i = Math.round((t - gr.a) / gr.passo), v = i >= 0 && i < linhaFc.length ? linhaFc[i] : NaN, s = faseEm(N.segs, t); let o = null;
    if (temOx()) { const j = indice(sp.t, t); let m = -1; for (const k of [j - 1, j]) if (k >= 0 && k < sp.t.length && Math.abs(sp.t[k] - t) <= 3 * MIN && (m < 0 || Math.abs(sp.t[k] - t) < Math.abs(sp.t[m] - t))) m = k; if (m >= 0) o = sp.v[m]; }
    return { t, fase: s ? s.k : null, vao: !!(s && s.vao), fora: t < N.ini || t >= N.fim, fc: v === v ? v : null, ox: o, temOx: temOx(), seg: vista.b - vista.a < 30 * MIN };
  }
  function cursor(f) {
    const x = X(cur); if (x < 0 || x > util()) return; const l = leitura(cur);
    cx.strokeStyle = COR.tinta; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(x, f.fcA - 4); cx.lineTo(x, f.pB + 4); cx.stroke();
    if (l.fc !== null) bolinha(x, YF(l.fc), 4.5, COR.tinta); if (l.ox !== null) bolinha(x, YO(l.ox), 4.5, COR.tinta);
    fonte(13, 700); const txt = relogio(cur), w = cx.measureText(txt).width + 12, a = Math.min(util() - w, Math.max(0, x - w / 2)); cx.fillStyle = COR.tinta; cx.beginPath(); cx.roundRect(a, f.pB + 5, w, 21, 5); cx.fill(); cx.fillStyle = COR.inverso; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(txt, a + w / 2, f.pB + 16);
  }

  /* ---- navegação ---- */
  const MENOR = 6 * MIN, ehToda = () => vista.b - vista.a >= (toda.b - toda.a) * .985;
  function ajeita(v) {
    let d = Math.min(lim.b - lim.a, Math.max(MENOR, v.b - v.a)), a = v.a + (v.b - v.a - d) / 2; a = Math.max(lim.a, Math.min(lim.b - d, a)); return { a, b: a + d };
  }
  function poe(v, quem) { vista = ajeita(v); if (curX !== null) cur = T(curX); pede(); if (quem) avisa(); if (cur !== null) aoLer(leitura(cur)); }
  const avisa = () => aoVer({ inteira: ehToda(), sel });
  function vaiPara(v, t, fim) {
    cancelAnimationFrame(anim); cancelAnimationFrame(embalo); v = ajeita(v); const de = { ...vista }, t0 = performance.now(), dur = semMovimento() ? 0 : 380; curX = null;
    const passo = agora => { const k = dur ? Math.min(1, (agora - t0) / dur) : 1, e = 1 - (1 - k) ** 3; vista = { a: de.a + (v.a - de.a) * e, b: de.b + (v.b - de.b) * e }; cur = t; if (cur !== null) aoLer(leitura(cur)); desenha(); if (k < 1) anim = requestAnimationFrame(passo); else { curX = cur === null ? null : X(cur); avisa(); if (fim) fim(); } };
    passo(t0); if (dur) anim = requestAnimationFrame(passo);
  }
  const tudo = () => { sel = null; vaiPara(toda, null); aoLer(null); };
  function foca(id) { const e = [...N.eventos, ...N.curtos].find(x => x.id === String(id)); if (!e) return; sel = e.id; vaiPara({ a: e.t - 20 * MIN, b: e.t + 20 * MIN }, e.fc.ok ? e.fc.picoEm : e.t); }
  function trecho(a, b, t) { sel = null; const m = Math.max(6 * MIN, (b - a) * .35); vaiPara({ a: a - m, b: b + m }, t || (a + b) / 2); }
  function marca(x) { curX = Math.max(0, Math.min(util() - .5, x)); cur = T(curX); pede(); aoLer(leitura(cur)); }
  function aproxima(x, fator) { const t = T(x), d = (vista.b - vista.a) * fator; sel = null; poe({ a: t - x / util() * d, b: t + (1 - x / util()) * d }, true); }

  const dedos = new Map(); let gesto = null, ultimoToque = 0;
  const pos = e => { const r = tela.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const acerta = p => p.y < 46 ? [...N.eventos, ...N.curtos].filter(e => Math.abs(X(e.t) - p.x) < 22).sort((a, b) => Math.abs(X(a.t) - p.x) - Math.abs(X(b.t) - p.x))[0] : null;
  tela.addEventListener('pointerdown', e => {
    if (!N || (e.pointerType === 'mouse' && e.button)) return; cancelAnimationFrame(embalo); cancelAnimationFrame(anim);
    const p = pos(e); dedos.set(e.pointerId, p); try { tela.setPointerCapture(e.pointerId); } catch { }
    if (dedos.size === 2) { const [a, b] = [...dedos.values()]; gesto = { tipo: 'pinca', d: Math.max(20, Math.abs(a.x - b.x)), m: (a.x + b.x) / 2, v: { ...vista } }; return; }
    gesto = { tipo: 'toque', x0: p.x, y0: p.y, x: p.x, v: { ...vista }, vel: 0, t: performance.now(), mexeu: false, zoom: !ehToda() };
    if (!gesto.zoom && e.pointerType !== 'mouse') marca(p.x);
  });
  tela.addEventListener('pointermove', e => {
    if (!N) return; const p = pos(e);
    if (!dedos.has(e.pointerId)) { if (e.pointerType === 'mouse') { tela.style.cursor = acerta(p) ? 'pointer' : ehToda() ? 'crosshair' : 'grab'; marca(p.x); } return; }
    dedos.set(e.pointerId, p);
    if (gesto && gesto.tipo === 'pinca' && dedos.size >= 2) {
      const [a, b] = [...dedos.values()], d = Math.max(20, Math.abs(a.x - b.x)), m = (a.x + b.x) / 2, dur = (gesto.v.b - gesto.v.a) * gesto.d / d, t = gesto.v.a + gesto.m / util() * (gesto.v.b - gesto.v.a);
      sel = null; poe({ a: t - m / util() * dur, b: t + (1 - m / util()) * dur }, true); return;
    }
    if (!gesto || gesto.tipo !== 'toque') return; if (Math.abs(p.x - gesto.x0) > 5) gesto.mexeu = true;
    if (!gesto.zoom) { if (gesto.mexeu || e.pointerType !== 'mouse') marca(p.x); return; }
    if (gesto.mexeu) { const agora = performance.now(), dt = Math.max(1, agora - gesto.t); gesto.vel = gesto.vel * .6 + (p.x - gesto.x) / dt * .4; gesto.x = p.x; gesto.t = agora; const ms = (gesto.v.b - gesto.v.a) / util(); poe({ a: gesto.v.a - (p.x - gesto.x0) * ms, b: gesto.v.b - (p.x - gesto.x0) * ms }, true); }
  });
  const solta = e => {
    if (!dedos.has(e.pointerId)) return; const p = dedos.get(e.pointerId); dedos.delete(e.pointerId); const g = gesto; if (dedos.size) { gesto = null; return; } gesto = null;
    if (!g || g.tipo !== 'toque' || e.type === 'pointercancel') return;
    if (!g.mexeu) {
      const alvo = acerta(p); if (alvo) return foca(alvo.id); const agora = performance.now(); if (agora - ultimoToque < 320) { ultimoToque = 0; return aproxima(p.x, ehToda() ? .25 : .5); } ultimoToque = agora; return marca(p.x);
    }
    if (g.zoom && Math.abs(g.vel) > .25 && performance.now() - g.t < 60 && !semMovimento()) {
      let v = g.vel, t = performance.now(); const anda = agora => { const dt = Math.min(40, agora - t); t = agora; const ms = (vista.b - vista.a) / util(); poe({ a: vista.a - v * dt * ms, b: vista.b - v * dt * ms }, false); v *= Math.exp(-dt / 240); if (Math.abs(v) > .02) embalo = requestAnimationFrame(anda); }; embalo = requestAnimationFrame(anda);
    }
  };
  tela.addEventListener('pointerup', solta); tela.addEventListener('pointercancel', solta);
  tela.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !dedos.size && ehToda()) { cur = curX = null; pede(); aoLer(null); } });
  tela.addEventListener('wheel', e => {
    if (!N) return; if (e.ctrlKey || e.metaKey) { e.preventDefault(); aproxima(pos(e).x, Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .008)); }
    else if (!ehToda() && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); const ms = (vista.b - vista.a) / util(); poe({ a: vista.a + e.deltaX * ms, b: vista.b + e.deltaX * ms }, true); }
  }, { passive: false });
  tela.addEventListener('keydown', e => {
    if (!N || e.altKey || e.ctrlKey || e.metaKey) return; const d = vista.b - vista.a;
    const anda = k => { const t = Math.max(lim.a, Math.min(lim.b - 1, (cur === null ? (k > 0 ? vista.a : vista.b) : cur) + k * d)); let v = vista; if (t < vista.a || t > vista.b) v = ajeita({ a: vista.a + k * d * 4, b: vista.b + k * d * 4 }); vista = v; cur = t; curX = X(t); pede(); aoLer(leitura(t)); };
    const meio = () => cur === null ? util() / 2 : X(cur);
    if (e.key === 'ArrowLeft') anda(e.shiftKey ? -.05 : -.01); else if (e.key === 'ArrowRight') anda(e.shiftKey ? .05 : .01);
    else if (e.key === '+' || e.key === '=') aproxima(meio(), .6); else if (e.key === '-') aproxima(meio(), 1.6); else if (e.key === 'Escape' || e.key === '0') tudo();
    else if (/^[1-9]$/.test(e.key) && N.eventos.some(x => x.id === e.key)) foca(e.key); else return; e.preventDefault();
  });
  const olho = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { const l = tela.clientWidth; if (N && l && l !== larg) { mede(); if (cur !== null) curX = X(cur); desenha(); } }) : null; if (olho) olho.observe(tela);
  return { mostra, foca, tudo, trecho, marca: t => { curX = X(t); marca(curX); }, redesenha: () => { if (N) { mede(); desenha(); } }, estado: () => ({ vista: { ...vista }, cur, sel, toda: { ...toda } }), solta: () => { if (olho) olho.disconnect(); cancelAnimationFrame(anim); cancelAnimationFrame(embalo); } };
}

/* Recorte dos batimentos em torno de um momento, sempre na mesma escala, para comparar um despertar com outro. */
function recorte(fc, t, { antes = 10 * MIN, depois = 10 * MIN, min, max, l = 132, a = 48, cor = COR.tinta, fases = [], base = null }) {
  const g = grade(fc, t - antes, t + depois), v = suaviza(g.v, 3), x = i => i / (v.length - 1) * l, y = b => a - 3 - (Math.max(min, Math.min(max, b)) - min) / (max - min) * (a - 6); let d = '', aberto = false;
  for (let i = 0; i < v.length; i++) { if (v[i] !== v[i]) { aberto = false; continue; } d += (aberto ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v[i]).toFixed(1); aberto = true; }
  const X = q => (q - t + antes) / (antes + depois) * l, fundo = fases.filter(s => s.b > t - antes && s.a < t + depois && !s.vao).map(s => { const p = Math.max(0, X(s.a)), r = Math.min(l, X(s.b)); return `<rect x="${p.toFixed(1)}" y="0" width="${(r - p).toFixed(1)}" height="${a}" fill="${COR[s.k]}" opacity=".2"/>`; }).join('');
  return `<svg class="recorte" viewBox="0 0 ${l} ${a}" width="${l}" height="${a}" aria-hidden="true">${fundo}${base !== null ? `<path d="M0 ${y(base).toFixed(1)}H${X(t).toFixed(1)}" stroke="${COR.tinta2}" stroke-dasharray="2 3"/>` : ''}<path d="M${X(t).toFixed(1)} 0V${a}" stroke="${cor}" stroke-width="1.5"/><path d="${d}" fill="none" stroke="${COR.tinta}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
