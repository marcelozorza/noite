/* Cálculos da noite. Só funções puras: recebem dados, devolvem números.
   Tempo sempre em milissegundos. Séries no formato {t:Float64Array, v:Float32Array}, em ordem crescente. */
const SEG = 1000, MIN = 60 * SEG, HORA = 60 * MIN;

const FASES = {
  awake: 'Acordado', rem: 'REM', light: 'Leve', deep: 'Profundo',
  asleep: 'Dormindo, sem fase', restless: 'Inquieto'
};

const PADRAO = { pico: 15, queda: 3 };

/* ---------- apoio ---------- */
const dois = n => String(n).padStart(2, '0');
const diaLocal = ms => { const d = new Date(ms); return d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate()); };
const inicioDoDia = dia => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d).getTime(); };
const somaDias = (dia, n) => { const [a, m, d] = dia.split('-').map(Number); return diaLocal(new Date(a, m - 1, d + n, 12).getTime()); };
const horaDecimal = ms => { const d = new Date(ms); return d.getHours() + d.getMinutes() / 60; };

function mediana(lista) {
  const b = Float64Array.from(lista).filter(Number.isFinite).sort();
  if (!b.length) return NaN;
  const m = b.length >> 1;
  return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
}
function quantil(ordenada, q) {
  if (!ordenada.length) return NaN;
  const p = (ordenada.length - 1) * q, i = Math.floor(p), f = p - i;
  return i + 1 < ordenada.length ? ordenada[i] * (1 - f) + ordenada[i + 1] * f : ordenada[i];
}
/* primeiro índice com t[i] >= x */
function indice(t, x) {
  let a = 0, b = t.length;
  while (a < b) { const m = (a + b) >> 1; if (t[m] < x) a = m + 1; else b = m; }
  return a;
}
function serie(pares) {
  const p = pares.filter(x => Number.isFinite(x[0]) && Number.isFinite(x[1])).sort((x, y) => x[0] - y[0]);
  const t = [], v = [];
  for (const [a, b] of p) {
    if (t.length && t[t.length - 1] === a) { v[v.length - 1] = b; continue; }
    t.push(a); v.push(b);
  }
  return { t: Float64Array.from(t), v: Float32Array.from(v) };
}
const VAZIA = serie([]);

/* Espaço típico entre leituras, para aceitar tanto uma a cada 5 segundos quanto uma por minuto. */
const espacos = new WeakMap();
function espaco(s) {
  if (espacos.has(s)) return espacos.get(s);
  const d = []; for (let i = 1, k = Math.max(1, Math.floor(s.t.length / 4000)); i < s.t.length; i += k) d.push(s.t[i] - s.t[i - 1]);
  const m = d.length ? mediana(d) : 0; espacos.set(s, m); return m;
}
/* Série em passo fixo. Interpola vãos de até maxVao e deixa NaN nos maiores. */
function grade(s, a, b, passo = 5 * SEG, maxVao = Math.min(4 * MIN, Math.max(40 * SEG, 2.5 * espaco(s)))) {
  const n = Math.max(0, Math.floor((b - a) / passo) + 1), v = new Float32Array(n).fill(NaN);
  if (!s.t.length) return { a, passo, v };
  let j = indice(s.t, a);
  for (let i = 0; i < n; i++) {
    const x = a + i * passo;
    while (j < s.t.length && s.t[j] < x) j++;
    const d = j < s.t.length ? s.t[j] : Infinity, e = j > 0 ? s.t[j - 1] : -Infinity;
    if (d === x) v[i] = s.v[j];
    else if (d - e <= maxVao) v[i] = s.v[j - 1] + (s.v[j] - s.v[j - 1]) * (x - e) / (d - e);
  }
  return { a, passo, v };
}
/* Média móvel centrada que ignora buracos. */
function suaviza(v, n) {
  const m = v.length, out = new Float32Array(m).fill(NaN), r = n >> 1;
  let soma = 0, q = 0;
  const entra = i => { if (i >= 0 && i < m && v[i] === v[i]) { soma += v[i]; q++; } };
  const sai = i => { if (i >= 0 && i < m && v[i] === v[i]) { soma -= v[i]; q--; } };
  for (let i = -r; i < r; i++) entra(i);
  for (let i = 0; i < m; i++) { entra(i + r); if (q > 0 && v[i] === v[i]) out[i] = soma / q; sai(i - r); }
  return out;
}

/* ---------- sessões de sono ---------- */
const MAPA_FASE = { AWAKE: 'awake', WAKE: 'awake', LIGHT: 'light', DEEP: 'deep', REM: 'rem', ASLEEP: 'asleep', RESTLESS: 'restless' };

function lerSessao(p) {
  const s = p && (p.sleep || p), iv = s && s.interval;
  if (!iv || !iv.startTime || !iv.endTime) return null;
  const a = Date.parse(iv.startTime), b = Date.parse(iv.endTime);
  if (!(b > a)) return null;
  const meta = Object.assign({}, p.metadata, s.metadata), fonte = p.dataSource || {};
  const trechos = l => (l || []).filter(x => x && x.startTime && x.endTime)
    .map(x => ({ k: MAPA_FASE[String(x.type || '').toUpperCase()] || 'asleep', a: Math.max(a, Date.parse(x.startTime)), b: Math.min(b, Date.parse(x.endTime)) }))
    .filter(x => x.b > x.a).sort((x, y) => x.a - y.a);
  const brutas = trechos(s.stages), segs = [];
  let cur = a;
  for (const f of brutas) {
    if (f.b <= cur) continue;
    const ini = Math.max(f.a, cur);
    if (ini - cur > 30 * SEG) segs.push({ k: 'asleep', a: cur, b: ini });
    else if (segs.length) segs[segs.length - 1].b = ini;
    segs.push({ k: f.k, a: segs.length || ini - cur > 30 * SEG ? ini : cur, b: f.b });
    cur = f.b;
  }
  if (b - cur > 30 * SEG) segs.push({ k: 'asleep', a: cur, b });
  else if (segs.length) segs[segs.length - 1].b = b;
  return {
    id: String(p.dataPointName || p.name || 's' + a), a, b, segs: junta(segs),
    curtos: trechos(s.shortAwakenings).map(x => ({ a: x.a, b: x.b })),
    temFases: segs.some(f => f.k === 'deep' || f.k === 'rem' || f.k === 'light'),
    marcadoCochilo: meta.nap === true, principal: meta.mainSleep === true,
    fonte: String(fonte.platform || ''), manual: false
  };
}
function junta(segs) {
  const out = [];
  for (const s of segs) {
    const u = out[out.length - 1];
    if (u && u.k === s.k && !!u.vao === !!s.vao && s.a - u.b <= SEG) u.b = s.b; else out.push({ ...s });
  }
  return out;
}
/* A mesma noite gravada por dois aparelhos: fica a do Fitbit, depois a que tem fases, depois a mais longa. */
function semRepetidas(sessoes) {
  const peso = s => (s.manual ? 8 : 0) + (s.fonte === 'FITBIT' ? 4 : 0) + (s.temFases ? 2 : 0);
  const fica = [];
  for (const s of [...sessoes].sort((x, y) => peso(y) - peso(x) || (y.b - y.a) - (x.b - x.a))) {
    const bate = fica.some(k => Math.min(k.b, s.b) - Math.max(k.a, s.a) > 0.5 * Math.min(k.b - k.a, s.b - s.a));
    if (!bate) fica.push(s);
  }
  return fica.sort((x, y) => x.a - y.a);
}
/* Dois registros com até 5 minutos entre eles são o mesmo sono, partido pelo aparelho. */
function cola(sessoes) {
  const out = [];
  for (const s of sessoes) {
    const u = out[out.length - 1];
    if (u && !u.manual && !s.manual && s.a - u.b >= 0 && s.a - u.b <= 5 * MIN) {
      const vao = s.a > u.b ? [{ k: 'awake', a: u.b, b: s.a }] : [];
      out[out.length - 1] = { ...u, b: s.b, segs: junta([...u.segs, ...vao, ...s.segs]), curtos: [...u.curtos, ...s.curtos], temFases: u.temFases || s.temFases };
    } else out.push(s);
  }
  return out;
}
/* A noite pertence ao dia em que se acorda. Quem dorme depois das 20h já está na noite seguinte. */
function diaDaSessao(s) {
  const di = diaLocal(s.a), df = diaLocal(s.b);
  if (df !== di) return df;
  return new Date(s.a).getHours() >= 20 ? diaLocal(s.a + 4 * HORA) : di;
}

/* Separa a noite (um ou mais blocos) dos cochilos. ajustes = {id: 'noite' | 'cochilo'} */
function separaDia(dia, sessoes, ajustes = {}) {
  const lista = sessoes.filter(s => diaDaSessao(s) === dia).sort((x, y) => x.a - y.a);
  const dur = s => s.b - s.a, hora = s => horaDecimal(s.a);
  const noturna = s => hora(s) >= 20 || hora(s) < 6;
  const cand = lista.filter(s => ajustes[s.id] !== 'cochilo' && !s.manual);
  const maior = l => l.reduce((m, s) => (!m || dur(s) > dur(m) ? s : m), null);
  let principal = maior(cand.filter(noturna));
  const geral = maior(cand);
  if (geral && dur(geral) >= 3 * HORA && (!principal || dur(geral) > dur(principal))) principal = geral;
  const noite = new Set(cand.filter(s => s === principal || ajustes[s.id] === 'noite' || noturna(s)));
  for (let mudou = noite.size > 0; mudou;) {
    mudou = false;
    for (const s of cand) {
      if (noite.has(s)) continue;
      for (const n of noite) {
        const vao = Math.max(s.a - n.b, n.a - s.b);
        if (vao <= 90 * MIN) { noite.add(s); mudou = true; break; }
      }
    }
  }
  return { dia, blocos: lista.filter(s => noite.has(s)), cochilos: lista.filter(s => !noite.has(s)) };
}

/* ---------- linha do tempo ---------- */
function linha(blocos) {
  const segs = [];
  blocos.forEach((b, i) => {
    if (i && b.a > blocos[i - 1].b) segs.push({ k: 'awake', a: blocos[i - 1].b, b: b.a, vao: true });
    segs.push(...b.segs.map(s => ({ ...s })));
  });
  return segs;
}
function faseEm(segs, t) {
  for (const s of segs) if (t >= s.a && t < s.b) return s;
  return null;
}
const DORMINDO = { deep: 1, light: 1, rem: 1, asleep: 1 };
function somaFases(segs) {
  const r = { awake: 0, rem: 0, light: 0, deep: 0, asleep: 0, restless: 0, dormido: 0 };
  for (const s of segs) { r[s.k] += s.b - s.a; if (DORMINDO[s.k]) r.dormido += s.b - s.a; }
  return r;
}

/* Momentos em que o sono foi interrompido, mais o despertar final. */
function despertares(blocos, segs) {
  if (!segs.length) return [];
  const ini = segs[0].a, fim = segs[segs.length - 1].b, out = [];
  let i = 0;
  while (i < segs.length) {
    if (segs[i].k !== 'awake') { i++; continue; }
    let j = i; while (j + 1 < segs.length && segs[j + 1].k === 'awake') j++;
    const a = segs[i].a, b = segs[j].b, vao = segs.slice(i, j + 1).some(s => s.vao);
    if (a > ini && b - a >= 90 * SEG) out.push({ t: a, dur: b >= fim ? null : b - a, tipo: b >= fim ? 'final' : vao ? 'entre' : 'meio' });
    i = j + 1;
  }
  if (!out.some(e => e.tipo === 'final')) out.push({ t: fim, dur: null, tipo: 'final' });
  for (const e of out) Object.assign(e, origem(segs, e.t), { iniBloco: inicioDoBloco(blocos, e.t) });
  return out.sort((x, y) => x.t - y.t);
}
function inicioDoBloco(blocos, t) {
  let r = blocos[0].a;
  for (const b of blocos) if (b.a < t) r = b.a;
  return r;
}
/* Fase de onde saiu e há quanto tempo estava nela. */
function origem(segs, t) {
  let i = segs.length - 1;
  while (i >= 0 && !(segs[i].a < t && segs[i].k !== 'awake')) i--;
  if (i < 0) return { de: null, deMin: 0 };
  let j = i; while (j > 0 && segs[j - 1].k === segs[i].k) j--;
  return { de: segs[i].k, deMin: (Math.min(segs[i].b, t) - segs[j].a) / MIN };
}

/* ---------- batimentos em torno de um despertar ----------
   A pulseira marca as fases por minuto cheio. Subida que começa no mesmo minuto do despertar conta como junto com ele.
   Subida que começa depois costuma ser movimento de quem já acordou, e não conta como pico ao acordar. */
function medeSubida(fc, t, iniBloco, segs = [], limite = PADRAO.pico) {
  const de = t - 45 * MIN, g = grade(fc, de, t + 65 * MIN), v = suaviza(g.v, 3), pos = x => Math.round((x - de) / g.passo), hora = i => de + i * g.passo;
  const trecho = (a, b) => Array.from(v.subarray(Math.max(0, pos(a)), Math.max(0, pos(b) + 1))).filter(Number.isFinite);
  const maior = (a, b) => { let m = -1; for (let i = Math.max(0, a); i <= b && i < v.length; i++) if (v[i] === v[i] && (m < 0 || v[i] > v[m])) m = i; return m; };
  /* base: mediana dos últimos 10 minutos dormindo, sem contar o minuto final */
  let base = [];
  for (let i = pos(t - MIN); i >= pos(Math.max(iniBloco, t - 40 * MIN)) && base.length < 120; i--) { const f = faseEm(segs, hora(i)); if (v[i] === v[i] && !(f && f.k === 'awake')) base.push(v[i]); }
  if (base.length < 24) base = trecho(Math.max(iniBloco, t - 10 * MIN), t - 30 * SEG);
  if (base.length < 12 || trecho(t - MIN, t + 2 * MIN).length < 12) return { ok: false };
  const b0 = mediana(base), perto = maior(pos(t - 2 * MIN), pos(t + MIN));
  const r = { ok: true, base: b0, pico: 0, delta: 0, picoEm: t, antes: null, quando: null, noAto: perto < 0 ? 0 : v[perto] - b0, alto: null, visto: 0 };
  let cruza = -1; for (let i = pos(t - 2 * MIN); i <= pos(t + 5 * MIN); i++) if (v[i] >= b0 + limite) { cruza = i; break; }
  const iPico = cruza < 0 ? maior(pos(t - 2 * MIN), pos(t + 2 * MIN)) : maior(cruza, cruza + Math.round(2 * MIN / g.passo));
  r.pico = v[iPico]; r.delta = r.pico - b0; r.picoEm = hora(iPico); if (cruza < 0) return r;
  let i0 = cruza; while (i0 > pos(t - 12 * MIN) && !(v[i0] <= b0 + 0.3 * limite)) i0--;
  r.antes = (t - hora(i0)) / SEG; r.quando = r.antes > 0 ? 'antes' : r.antes >= -60 ? 'junto' : 'depois';
  /* quanto tempo ficou alto: da subida até a média de 1 min cair abaixo da metade do caminho, por 1 min seguido */
  const lento = suaviza(g.v, 12), um = Math.round(MIN / g.passo), corte = b0 + r.delta / 2; let ultimo = iPico;
  for (let i = iPico; i < lento.length; i++) {
    if (lento[i] !== lento[i]) { if (i - ultimo > 60) break; continue; }
    ultimo = i; if (lento[i] > corte) continue;
    let firme = true; for (let j = i; j < Math.min(lento.length, i + um); j++) if (lento[j] > corte) { firme = false; break; }
    if (firme) { r.alto = (i - i0) * g.passo / MIN; break; }
  }
  r.visto = (ultimo - i0) * g.passo / MIN; return r;
}
const acordouComPico = f => f.ok && (f.quando === 'antes' || f.quando === 'junto');

/* ---------- oxigenação ---------- */
function medeOxigenio(sp, segs, fc, eventos, limite = PADRAO.queda) {
  const n = sp.t.length;
  if (n < 10) return null;
  const ini = segs[0].a, fim = segs[segs.length - 1].b, idx = [];
  for (let i = indice(sp.t, ini); i < n && sp.t[i] <= fim; i++) idx.push(i);
  if (idx.length < 10) return null;
  let soma = 0, menor = idx[0], abaixo = 0, lido = 0;
  for (let q = 0; q < idx.length; q++) {
    const i = idx[q], dt = q + 1 < idx.length ? Math.min(sp.t[idx[q + 1]] - sp.t[i], 2 * MIN) : MIN;
    soma += sp.v[i]; lido += dt; if (sp.v[i] < sp.v[menor]) menor = i; if (sp.v[i] < 90) abaixo += dt;
  }
  const quedas = [];
  let aberta = null;
  for (const i of idx) {
    const x = sp.t[i], y = sp.v[i];
    if (aberta) {
      if (y <= aberta.base - (limite - 1) && x - aberta.b <= 3 * MIN) { aberta.b = x; if (y < aberta.min) { aberta.min = y; aberta.em = x; } continue; }
      quedas.push(aberta); aberta = null;
    }
    const antes = [];
    for (let j = indice(sp.t, x - 12 * MIN); j < i; j++) antes.push(sp.v[j]);
    if (antes.length < 4) continue;
    const base = quantil(antes.sort((p, q) => p - q), 0.7);
    if (base - y >= limite) aberta = { a: x, b: x, min: y, em: x, base };
  }
  if (aberta) quedas.push(aberta);
  for (const q of quedas) {
    const g = grade(fc, q.em - 6 * MIN, q.em + 3 * MIN), v = suaviza(g.v, 3), pos = t => Math.round((t - g.a) / g.passo);
    const antes = mediana(v.subarray(pos(q.em - 5 * MIN), pos(q.em - MIN)));
    let alto = -Infinity; for (let i = pos(q.em - 30 * SEG); i < v.length; i++) if (v[i] > alto) alto = v[i];
    q.queda = q.base - q.min;
    q.subiu = Number.isFinite(antes) && alto - antes >= 8 ? alto - antes : 0;
    q.acordou = eventos.some(e => e.t >= q.a - MIN && e.t <= q.em + 3 * MIN);
  }
  return { media: soma / idx.length, min: sp.v[menor], minEm: sp.t[menor], abaixo90: abaixo / MIN, lidoMin: lido / MIN, quedas, porHora: quedas.length / (lido / HORA) };
}

/* ---------- ondas repetidas nos batimentos ----------
   Variação cíclica da frequência cardíaca, pelo método ACAT (Hayano e colegas, PLoS One 2020, doi 10.1371/journal.pone.0237279).
   O método original usa o intervalo entre batidas. Aqui o intervalo é estimado a partir dos bpm da pulseira (60000 / bpm),
   com duas travas a mais, porque os bpm chegam arredondados: onda de pelo menos 3 bpm e trecho com leitura contínua. */
function ondas(fc, blocos, segs) {
  if (espaco(fc) > 12 * SEG) return { total: 0, grupos: [], horas: 0, porHora: null };
  const passo = 2 * SEG, achadas = [];
  let horas = 0;
  for (const b of blocos) {
    const g = grade(fc, b.a, b.b, passo, 20 * SEG);
    let i = 0;
    while (i < g.v.length) {
      if (g.v[i] !== g.v[i]) { i++; continue; }
      let j = i; while (j + 1 < g.v.length && g.v[j + 1] === g.v[j + 1]) j++;
      horas += (j - i + 1) * passo / HORA;
      if ((j - i) * passo >= 4 * MIN) achadas.push(...ondasNoTrecho(g.v.subarray(i, j + 1), passo).map(k => b.a + (i + k) * passo));
      i = j + 1;
    }
  }
  const dormindo = achadas.filter(t => { const s = faseEm(segs, t); return s && s.k !== 'awake'; });
  const grupos = [];
  for (const t of dormindo) {
    const u = grupos[grupos.length - 1];
    if (u && t - u.b <= 130 * SEG) { u.b = t; u.n++; } else grupos.push({ a: t, b: t, n: 1 });
  }
  const bons = grupos.filter(g => g.n >= 4), total = bons.reduce((s, g) => s + g.n, 0);
  return { total, grupos: bons, horas, porHora: horas >= 0.5 ? total / horas : null };
}
function ondasNoTrecho(bpm, passo) {
  const n = bpm.length, rr = new Float64Array(n);
  for (let i = 0; i < n; i++) rr[i] = 60000 / bpm[i];
  const y = polinomio2(rr, Math.round(20 * SEG / passo) | 1);
  /* vales e cristas do intervalo */
  const ext = [];
  for (let i = 1; i < n - 1; i++) {
    if (y[i] < y[i - 1] && y[i] <= y[i + 1]) ext.push([i, -1]);
    else if (y[i] > y[i - 1] && y[i] >= y[i + 1]) ext.push([i, 1]);
  }
  const meia = Math.round(65 * SEG / passo), envelope = i => {
    const f = Array.from(y.subarray(Math.max(0, i - meia), Math.min(n, i + meia + 1))).sort((p, q) => p - q);
    return quantil(f, 0.95) - quantil(f, 0.05);
  };
  /* Um vale só conta se as duas bordas sobem o bastante: cristas pequenas entre vales são absorvidas. */
  const vales = [];
  for (let e = 0; e < ext.length; e++) {
    if (ext[e][1] !== -1) continue;
    const i = ext[e][0], lim = Math.round(120 * SEG / passo);
    let l = i, r = i;
    for (let k = i - 1; k >= Math.max(0, i - lim) && y[k] >= y[i]; k--) if (y[k] > y[l]) l = k;
    for (let k = i + 1; k <= Math.min(n - 1, i + lim) && y[k] >= y[i]; k++) if (y[k] > y[r]) r = k;
    if (l === i || r === i) continue;
    vales.push({ i, l, r });
  }
  const bons = [];
  for (const w of vales) {
    /* bordas locais: a crista mais próxima que recupera ao menos 60% da profundidade */
    const alvo = Math.min(y[w.l], y[w.r]) - y[w.i];
    let l = w.i, r = w.i;
    while (l > 0 && y[l] - y[w.i] < 0.6 * alvo) l--; while (l > 0 && y[l - 1] >= y[l]) l--;
    while (r < n - 1 && y[r] - y[w.i] < 0.6 * alvo) r++; while (r < n - 1 && y[r + 1] >= y[r]) r++;
    const largura = (r - l) * passo / SEG, fundo = Math.min(y[l], y[r]) - y[w.i];
    if (largura < 10 || largura > 120 || fundo / largura <= 0.7) continue;
    const bpmOnda = 60000 / y[w.i] - 60000 / Math.min(y[l], y[r]);
    if (bpmOnda < 3) continue;
    if (fundo <= 0.4 * envelope(w.i)) continue;
    bons.push({ i: w.i, fundo });
  }
  /* vales colados: fica o mais fundo */
  const unicos = [];
  for (const w of bons) {
    const u = unicos[unicos.length - 1];
    if (u && (w.i - u.i) * passo < 25 * SEG) { if (w.fundo > u.fundo) unicos[unicos.length - 1] = w; } else unicos.push(w);
  }
  const jan = Math.round(25 * SEG / passo);
  const forma = i => { const f = new Float64Array(2 * jan + 1); for (let k = -jan; k <= jan; k++) f[k + jan] = y[Math.min(n - 1, Math.max(0, i + k))]; return f; };
  const formas = unicos.map(w => forma(w.i));
  const parecida = q => {
    const c = [];
    for (const d of [-2, -1, 1, 2]) if (formas[q + d]) c.push(correlacao(formas[q], formas[q + d]));
    return c.length ? c.reduce((p, x) => p + x, 0) / c.length : 0;
  };
  const marca = new Set();
  for (let q = 0; q + 3 < unicos.length; q++) {
    const l = [1, 2, 3].map(k => (unicos[q + k].i - unicos[q + k - 1].i) * passo / SEG);
    if (l.some(x => x < 25 || x > 130)) continue;
    const s = (l[0] + l[1] + l[2]) / 3;
    if (l.reduce((p, x) => p * (3 - 2 * x / s), 1) <= 0.8) continue;
    if ([0, 1, 2, 3].some(k => parecida(q + k) <= 0.4)) continue;
    for (let k = 0; k < 4; k++) marca.add(unicos[q + k].i);
  }
  return [...marca].sort((a, b) => a - b);
}
/* Ajuste de segunda ordem em janela móvel (Savitzky-Golay). */
function polinomio2(y, janela) {
  const m = Math.max(2, janela >> 1), n = y.length, out = new Float64Array(n);
  let s0 = 0, s2 = 0, s4 = 0;
  for (let k = -m; k <= m; k++) { s0++; s2 += k * k; s4 += k ** 4; }
  const det = s0 * s4 - s2 * s2, peso = [];
  for (let k = -m; k <= m; k++) peso.push((s4 - s2 * k * k) / det);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = -m; k <= m; k++) s += peso[k + m] * y[Math.min(n - 1, Math.max(0, i + k))];
    out[i] = s;
  }
  return out;
}
function correlacao(a, b) {
  const n = a.length; let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
  let sab = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; sa += x * x; sb += y * y; }
  return sa && sb ? sab / Math.sqrt(sa * sb) : 0;
}

/* ---------- conjunto ---------- */
/* blocos: sessões da noite, ou uma só sessão no caso do cochilo */
function analisa(blocos, dados, limites = PADRAO) {
  const { fc = VAZIA, sp = VAZIA, vfc = VAZIA } = dados, segs = linha(blocos);
  const ini = segs[0].a, fim = segs[segs.length - 1].b, fases = somaFases(segs);
  const eventos = despertares(blocos, segs);
  for (const e of eventos) { e.fc = medeSubida(fc, e.t, e.iniBloco, segs, limites.pico); e.pico = acordouComPico(e.fc); }
  eventos.forEach((e, i) => { e.n = i + 1; e.id = String(i + 1); });
  /* despertares curtos ficam à parte, e só os que vieram com pico */
  const curtos = [];
  for (const b of blocos) for (const c of b.curtos) {
    if (c.a - b.a < 5 * MIN || eventos.some(e => Math.abs(e.t - c.a) < 4 * MIN || (e.dur && c.a >= e.t && c.a <= e.t + e.dur)) || curtos.some(e => c.a - e.t < 2 * MIN)) continue;
    const m = medeSubida(fc, c.a, b.a, segs, limites.pico);
    if (acordouComPico(m)) curtos.push({ t: c.a, dur: c.b - c.a, tipo: 'curto', ...origem(segs, c.a), iniBloco: b.a, fc: m, pico: true, n: null, id: 'c' + (curtos.length + 1) });
  }
  const ox = medeOxigenio(sp, segs, fc, eventos, limites.queda);
  if (ox) for (const e of [...eventos, ...curtos]) {
    let m = null;
    for (let i = indice(sp.t, e.t - 6 * MIN); i < sp.t.length && sp.t[i] <= e.t + MIN; i++) if (!m || sp.v[i] < m.v) m = { v: sp.v[i], t: sp.t[i] };
    e.ox = m; e.queda = ox.quedas.some(q => q.em >= e.t - 6 * MIN && q.a <= e.t + MIN);
  }
  const on = ondas(fc, blocos, segs);
  /* batimentos dormindo: menor média de 2 min e quando */
  const g = grade(fc, ini, fim), lento = suaviza(g.v, 24);
  let menor = null, soma = 0, q = 0;
  for (let i = 0; i < lento.length; i++) {
    const t = ini + i * g.passo; if (lento[i] !== lento[i]) continue;
    const s = faseEm(segs, t); if (!s || s.k === 'awake') continue;
    soma += g.v[i]; q++; if (!menor || lento[i] < menor.v) menor = { v: lento[i], t };
  }
  const idxVfc = []; for (let i = indice(vfc.t, ini); i < vfc.t.length && vfc.t[i] <= fim; i++) idxVfc.push(vfc.v[i]);
  const dorme = segs.filter(x => x.k !== 'awake');
  return {
    blocos, segs, ini, fim, dormiuEm: dorme.length ? dorme[0].a : ini, acordouEm: dorme.length ? dorme[dorme.length - 1].b : fim, fases, dormido: fases.dormido, eventos, curtos, comPico: eventos.filter(e => e.pico).length, ox, ondas: on,
    fcMedia: q ? soma / q : null, fcMenor: menor, leituraFc: q * g.passo / Math.max(1, fases.dormido + fases.restless),
    vfcMedia: idxVfc.length ? idxVfc.reduce((x, y) => x + y, 0) / idxVfc.length : null
  };
}
/* Como o coração estava ao pegar no sono. */
function fcAoDormir(fc, t) {
  const g = grade(fc, t - 2 * MIN, t + 2 * MIN), m = mediana(g.v);
  return Number.isFinite(m) ? m : null;
}

if (typeof module !== 'undefined') module.exports = {
  DORMINDO, espaco, SEG, MIN, HORA, FASES, PADRAO, dois, diaLocal, inicioDoDia, somaDias, horaDecimal, mediana, quantil, indice, serie, VAZIA, grade, suaviza,
  lerSessao, junta, semRepetidas, cola, acordouComPico, diaDaSessao, separaDia, linha, faseEm, somaFases, despertares, medeSubida, medeOxigenio, ondas, ondasNoTrecho,
  analisa, fcAoDormir
};
