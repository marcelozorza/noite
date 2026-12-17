/* Telas. O estado fica em E, cada tela é uma função que devolve HTML, e os cliques passam por um ouvinte só. */
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'], MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dataDe = dia => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d, 12); };
const dataLonga = dia => { const d = dataDe(dia); return SEMANA[d.getDay()] + ', ' + d.getDate() + ' de ' + MES[d.getMonth()]; };
const dataCurta = dia => { const d = dataDe(dia); return SEMANA[d.getDay()].slice(0, 3) + ' ' + d.getDate(); };
const maiuscula = s => s[0].toUpperCase() + s.slice(1);
const duracao = ms => { const m = Math.round(ms / MIN); return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? dois(m % 60) : ''); };
const sinal = v => (Math.round(v) >= 0 ? '+' : '−') + Math.abs(Math.round(v));
const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
const DE_ONDE = { rem: 'Saindo do REM', light: 'Saindo do sono leve', deep: 'Saindo do sono profundo' };
const NOME = { rem: 'REM', light: 'Leve', deep: 'Profundo', awake: 'Acordado', restless: 'Inquieto', asleep: 'Dormindo' };
const cor = k => `<i class="cor" style="background:${COR[k]}"></i>`;
const bolaN = e => e.n ? `<span class="num${e.pico ? ' pico' : ''}">${e.n}</span>` : '<span class="num curto" aria-hidden="true"></span>';

const E = { aba: 'noite', dia: null, sessoes: [], manuais: cofre.le('manuais', []), ajustes: cofre.le('ajustes', {}), limites: { ...PADRAO, ...cofre.le('limites', {}) }, ox: false, vivo: false, erro: null, atualizado: 0, lendo: false, vez: 0, recuo: 0, limCochilos: 20 };
let leitor = null, grafico = null, graficos = [], memoria = new Map(), leituras = new Map(), diarios = null;

/* ---------- dados ---------- */
const sessaoManual = m => ({ id: m.id, a: m.a, b: m.b, segs: [{ k: 'asleep', a: m.a, b: m.b }], curtos: [], temFases: false, marcadoCochilo: true, principal: false, fonte: 'MANUAL', manual: true });
const todas = () => cola([...E.sessoes, ...E.manuais.filter(m => !E.sessoes.some(s => s.a < m.b && s.b > m.a)).map(sessaoManual)].sort((x, y) => x.a - y.a));
let indiceDias = null;
function porDia() {
  if (indiceDias) return indiceDias; const m = new Map(); for (const x of todas()) { const d = diaDaSessao(x); (m.get(d) || m.set(d, []).get(d)).push(x); }
  return indiceDias = { m, dias: [...m.keys()].sort(), noites: null };
}
const dias = () => porDia().dias, doDia = d => separaDia(d, porDia().m.get(d) || [], E.ajustes);
const diasComNoite = () => { const i = porDia(); return i.noites || (i.noites = i.dias.filter(d => doDia(d).blocos.length)); };

async function busca(a, b) {
  const k = (E.vivo ? 'g' : 'x' + (E.ox ? 1 : 0)) + '|' + a + '|' + b; if (leituras.has(k)) return leituras.get(k);
  const p = (async () => {
    /* o que já está no aparelho aparece na hora, e a conferência com o Google corre por trás */
    if (E.vivo) { const g = await arquivo.le(k); if (g) { if (b >= g.quando - 36 * HORA && Date.now() - g.quando >= 8 * MIN && conexao.token()) renova(k, a, b, g.d); return g.d; } }
    const d = await leitor.sinais(a, b); if (E.vivo) arquivo.poe(k, { quando: Date.now(), d }); return d;
  })(); leituras.set(k, p); p.catch(() => leituras.delete(k)); return p;
}
async function renova(k, a, b, antes) {
  try {
    const d = await leitor.sinais(a, b); arquivo.poe(k, { quando: Date.now(), d }); const fim = x => x.t.length + '|' + x.t[x.t.length - 1];
    if (['fc', 'sp', 'vfc'].every(c => fim(d[c]) === fim(antes[c]))) return; leituras.set(k, Promise.resolve(d)); memoria.clear(); clearTimeout(E.refaz);
    E.refaz = setTimeout(() => { if (E.aba === 'noite' && (!grafico || grafico.estado().cur === null)) pinta(); }, 400);
  } catch (e) { if (e instanceof ErroLogin) venceu(); }
}
function monta(dia) {
  if (memoria.has(dia)) return memoria.get(dia);
  const p = (async () => {
    const D = doDia(dia), M = { dia, D, N: null, dados: null, cochilos: [] };
    if (D.blocos.length) { M.dados = await busca(D.blocos[0].a - 45 * MIN, D.blocos[D.blocos.length - 1].b + 70 * MIN); M.N = analisa(D.blocos, M.dados, E.limites); }
    M.cochilos = await Promise.all(D.cochilos.map(async s => { const dados = await busca(s.a - 30 * MIN, s.b + 70 * MIN); return { s, dados, N: analisa([s], dados, E.limites) }; }));
    return M;
  })(); memoria.set(dia, p); p.catch(() => memoria.delete(dia)); return p;
}
async function varios(lista, avanco) {
  const out = new Array(lista.length); let i = 0, feitos = 0;
  await Promise.all([0, 1, 2].map(async () => { while (i < lista.length) { const q = i++; out[q] = await monta(lista[q]); avanco && avanco(++feitos); } })); return out;
}
const limpaCalculo = () => { memoria.clear(); indiceDias = null; };

/* ---------- textos ---------- */
function manchete(N) {
  const n = N.eventos.length, p = N.comPico, com = (p === n ? (n === 2 ? 'as duas' : 'todas') : p === 1 ? 'uma' : p) + ' com pico de batimentos';
  if (N.eventos.every(e => !e.fc.ok)) return n === 1 ? 'Dormiu sem interrupção' : `Acordou ${n} vezes`;
  if (n === 1) return 'Dormiu sem interrupção e acordou ' + (p ? 'com' : 'sem') + ' pico de batimentos';
  return `Acordou ${n} vezes, ` + (p ? com : 'nenhuma com pico de batimentos');
}
const NUM = ['', 'um bloco', 'dois blocos', 'três blocos', 'quatro blocos', 'cinco blocos'];
function resumo(M) {
  const { N, D, cochilos } = M, b = D.blocos.length, c = cochilos.map(x => duracao(x.s.b - x.s.a));
  return `Dormiu ${duracao(N.dormido)}${b > 1 ? ' em ' + (NUM[b] || b + ' blocos') : ''}, das ${relogio(N.dormiuEm)} às ${relogio(N.acordouEm)}.` + (N.curtos.length ? ` Teve mais ${plural(N.curtos.length, 'despertar curto', 'despertares curtos')} com pico.` : '') + (c.length ? ` Cochilou ${c.length > 1 ? c.slice(0, -1).join(', ') + ' e ' + c[c.length - 1] : c[0]}.` : '');
}
/* Sinais ligados à respiração que merecem ser vistos no gráfico. */
function avisos(N) {
  const l = [], q = N.ox ? N.ox.quedas : [], g = N.ondas.grupos;
  if (q.length) { const p = q.reduce((a, b) => b.min < a.min ? b : a); l.push({ t: q.length === 1 ? `oxigenação a ${virgula(p.min)}% às ${relogio(p.em)}` : `${q.length} quedas de oxigenação, a maior até ${virgula(p.min)}% às ${relogio(p.em)}`, a: p.a - 4 * MIN, b: p.b + 6 * MIN, em: p.em }); }
  if (g.length) { const p = g.reduce((a, b) => b.n > a.n ? b : a); l.push({ t: g.length === 1 ? `ondas nos batimentos às ${relogio(p.a)}` : `${g.length} trechos de ondas nos batimentos, o maior às ${relogio(p.a)}`, a: p.a, b: p.b }); } return l;
}
const htmlAvisos = N => { const l = avisos(N); return l.length ? `<p class="conferir">Para conferir na respiração: ${l.map(x => `<button type="button" class="elo" data-trecho="${x.a}|${x.b}|${x.em || ''}">${x.t}</button>`).join(' e ')}.</p>` : ''; };
function fraseOrigem(e, cochilo) {
  const p = []; if (DE_ONDE[e.de]) p.push(DE_ONDE[e.de]);
  if (e.tipo === 'final') p.push(cochilo ? 'fim do cochilo' : 'despertar final'); else if (e.tipo === 'curto') p.push('despertar curto'); else if (e.dur) p.push((e.tipo === 'entre' ? 'ficou ' : '') + duracao(e.dur) + ' acordado');
  return maiuscula(p.join(', '));
}
const tempoCurto = s => { s = Math.abs(s); return s < 100 ? Math.round(s / 5) * 5 + ' segundos' : plural(Math.round(s / 60), 'minuto', 'minutos'); };
function frasePico(e) {
  if (!e.fc.ok) return 'Faltou leitura de batimentos neste momento.'; const f = e.fc, de = `De ${inteiro(f.base)} para ${inteiro(f.pico)} bpm`;
  let t = f.quando === 'depois' ? `${de}, mas a subida só veio cerca de ${tempoCurto(f.antes)} depois de acordar.` : f.quando === 'antes' ? `${de}. A subida começou cerca de ${tempoCurto(f.antes)} antes de acordar.` : f.quando === 'junto' ? `${de}. A subida começou no mesmo minuto em que você acordou.` : f.delta < 3 ? `Batimentos parados em ${inteiro(f.base)} bpm.` : `${de}.`;
  if (e.pico) { if (f.alto !== null) t += f.alto < 1 ? ' Baixou em menos de 1 minuto.' : ` Ficou alto por ${plural(Math.round(f.alto), 'minuto', 'minutos')}.`; else if (f.visto >= 10) t += ` Continuou alto por pelo menos ${Math.round(f.visto)} minutos.`; }
  if (e.queda && e.ox) t += ` A oxigenação caiu logo antes, até ${virgula(e.ox.v)}%.`; return t;
}
const rotuloPico = e => !e.fc.ok ? '' : e.pico ? `<span class="alto">${sinal(e.fc.delta)} bpm, pico</span>` : '<span class="fraco">sem pico</span>';
function textoResumo(M) {
  const { N, D, cochilos } = M, f = N.fases, l = [];
  l.push(`Noite de ${dataLonga(M.dia)} de ${M.dia.slice(0, 4)}${E.vivo ? '' : ' (dados de exemplo)'}`);
  l.push(`Sono: ${duracao(N.dormido)} em ${plural(D.blocos.length, 'bloco', 'blocos')} (${D.blocos.map(b => relogio(b.a) + ' a ' + relogio(b.b)).join(', ')})`);
  l.push('Fases: ' + ['deep', 'rem', 'light', 'asleep', 'awake'].filter(k => f[k]).map(k => NOME[k].toLowerCase().replace('rem', 'REM') + ' ' + duracao(f[k])).join(', '));
  l.push(`Despertares: ${N.eventos.length}, com pico de ${E.limites.pico} bpm ou mais: ${N.comPico}`);
  for (const e of N.eventos) l.push(`${e.n}) ${relogio(e.t)}. ${fraseOrigem(e)}. ${frasePico(e)}`);
  if (N.curtos.length) l.push(`Despertares curtos com pico: ${N.curtos.length} (${N.curtos.map(e => `${relogio(e.t)} ${sinal(e.fc.delta)} bpm`).join(', ')})`);
  if (N.ox) l.push(`Oxigenação: média ${virgula(N.ox.media)}%, mínima ${virgula(N.ox.min)}% às ${relogio(N.ox.minEm)}, ${plural(N.ox.quedas.length, 'queda', 'quedas')} de ${E.limites.queda} pontos ou mais (${virgula(N.ox.porHora)} por hora)`); else { const o = (diarios && diarios.oxDia || {})[M.dia]; l.push(o ? `Oxigenação do dia: média ${virgula(o.media)}%${o.min && o.max ? `, faixa de ${inteiro(o.min)}% a ${inteiro(o.max)}%` : ''}` : 'Oxigenação: sem leitura'); }
  if (N.ondas.porHora !== null) l.push(`Ondas repetidas nos batimentos: ${N.ondas.total} (${virgula(N.ondas.porHora)} por hora)${N.ondas.grupos.length ? ', ' + N.ondas.grupos.map(g => relogio(g.a) + ' a ' + relogio(g.b)).join(', ') : ''}`);
  if (N.fcMedia) l.push(`Batimentos dormindo: média ${inteiro(N.fcMedia)}, menor ${inteiro(N.fcMenor.v)} às ${relogio(N.fcMenor.t)}`);
  for (const c of cochilos) { const e = c.N.eventos[c.N.eventos.length - 1]; l.push(`Cochilo: ${relogio(c.s.a)} a ${relogio(c.s.b)}, ${duracao(c.s.b - c.s.a)}${e.fc.ok ? (e.pico ? `, ${sinal(e.fc.delta)} bpm ao acordar` : ', acordou sem pico') : ''}`); } return l.join('\n');
}

/* ---------- peças ---------- */
function linhaDespertar(e, dados, N, faixaY, cochilo) {
  return `<li><button type="button" class="despertar" data-foca="${e.id}">${bolaN(e)}<span><span class="hora"><b>${relogio(e.t)}</b>${rotuloPico(e)}</span><span class="de">${fraseOrigem(e, cochilo)}</span></span>${e.fc.ok ? recorte(dados.fc, e.t, { ...faixaY, l: 112, a: 46, cor: e.pico ? COR.pico : COR.tinta2, fases: N.segs, base: e.fc.base }) : '<span></span>'}<span class="nota">${frasePico(e)}</span></button></li>`;
}
/* Escala comum dos desenhos pequenos: do menor ao maior batimento em volta dos despertares. */
const faixaDe = lista => {
  let a = Infinity, b = -Infinity;
  for (const { N, dados } of lista) for (const e of [...N.eventos, ...N.curtos]) if (e.fc.ok) for (const v of suaviza(grade(dados.fc, e.t - 10 * MIN, e.t + 10 * MIN).v, 3)) { if (v < a) a = v; if (v > b) b = v; }
  return Number.isFinite(a) && b > a ? { min: a - 2, max: Math.max(b + 2, a + 30) } : { min: 45, max: 95 };
};
function htmlRespiracao(N, dia) {
  const o = N.ox, w = N.ondas, p = [], od = !o && diarios && diarios.oxDia ? diarios.oxDia[dia] : null;
  if (o) {
    p.push(`<dl class="numeros"><div><dt>Oxigenação média</dt><dd><b>${virgula(o.media)}%</b></dd></div><div><dt>Menor leitura</dt><dd><b>${virgula(o.min)}%</b><span>às ${relogio(o.minEm)}</span></dd></div><div><dt>Quedas de ${E.limites.queda} pontos ou mais</dt><dd><b>${o.quedas.length}</b><span>${virgula(o.porHora)} por hora</span></dd></div><div><dt>Tempo abaixo de 90%</dt><dd><b>${Math.round(o.abaixo90)} min</b></dd></div></dl>`);
    if (o.quedas.length) p.push(`<ul class="linhas">${o.quedas.map(q => `<li><button type="button" class="texto" data-trecho="${q.a - 4 * MIN}|${q.b + 6 * MIN}|${q.em}">${relogio(q.em)}, queda de ${virgula(q.queda)} pontos</button><p class="pq fraco">Chegou a ${virgula(q.min)}%. ${q.subiu ? `Os batimentos subiram ${inteiro(q.subiu)} bpm em seguida${q.acordou ? ' e você acordou' : ''}.` : q.acordou ? 'Você acordou em seguida.' : 'Sem subida de batimentos em seguida.'}</p></li>`).join('')}</ul>`);
    p.push('<p class="pq fraco">A leitura chega uma vez por minuto. Queda mais curta que isso pode não aparecer.</p>');
  } else if (od) p.push(`<dl class="numeros"><div><dt>Oxigenação média</dt><dd><b>${virgula(od.media)}%</b></dd></div>${od.min && od.max ? `<div><dt>Faixa do dia</dt><dd><b>${inteiro(od.min)}% a ${inteiro(od.max)}%</b></dd></div>` : ''}</dl><p class="pq fraco">O aparelho desta noite mandou ao Google Health só o resumo do dia, sem a curva minuto a minuto.</p>`);
  else p.push('<p>Sem leitura de oxigenação nesta noite.</p><p class="pq fraco">Segundo o Google, a Fitbit Air não mede oxigenação no Brasil. Se outro aparelho mandar esse dado ao Google Health, a curva aparece no gráfico, abaixo dos batimentos.</p>');
  if (w.porHora === null) { if (N.fcMedia) p.push('<p class="pq fraco">As leituras de batimentos vieram espaçadas demais para procurar ondas repetidas.</p>'); } else {
    p.push(`<div class="pilha"><h3>Ondas repetidas nos batimentos</h3><p>${w.total ? `${w.total} ondas, ${virgula(w.porHora)} por hora de sono.` : 'Nenhuma sequência encontrada.'}</p>${w.grupos.length ? `<div class="acoes">${w.grupos.map(g => `<button type="button" class="ficha" data-trecho="${g.a}|${g.b}">${relogio(g.a)} a ${relogio(g.b)}</button>`).join('')}</div>` : ''}</div>`);
    p.push(`<details><summary>O que são essas ondas</summary><div><p>Quando a respiração para e volta várias vezes, o coração costuma desacelerar e acelerar em ciclos de 25 a 130 segundos. O app procura esse desenho na linha dos batimentos.</p><p>Num <a href="https://doi.org/10.1371/journal.pone.0237279" target="_blank" rel="noopener">estudo de 2020 com 41 pessoas</a> e um relógio de outra marca, 11 ou mais ondas por hora acompanharam apneia moderada ou grave. A conta nunca foi testada na Fitbit, e os batimentos dela chegam arredondados.</p><p>Use para comparar uma noite sua com outra. O número não confirma nem descarta apneia. Movimento repetido das pernas também pode formar ondas.</p></div></details>`);
  }
  return `<section class="pilha" id="respiracao"><h2>Respiração</h2>${p.join('')}</section>`;
}
function htmlFases(N, D) {
  const f = N.fases, ord = ['deep', 'rem', 'light', 'asleep', 'restless', 'awake'].filter(k => f[k] > 0), maior = Math.max(...ord.map(k => f[k])), fora = N.segs.filter(s => s.vao).reduce((a, s) => a + s.b - s.a, 0);
  return `<section class="pilha"><h2>Fases do sono</h2><ul class="barras">${ord.map(k => `<li><span>${NOME[k]}</span><span class="trilho"><i style="width:${(f[k] / maior * 100).toFixed(1)}%;background:${COR[k]}"></i></span><span class="valor">${duracao(f[k])}${k !== 'awake' && k !== 'restless' ? `<small>${Math.round(f[k] / f.dormido * 100)}%</small>` : ''}</span></li>`).join('')}</ul>${D.blocos.length > 1 ? `<p class="pq fraco">${fora ? `O tempo acordado inclui ${duracao(fora)} entre os blocos.` : ''}</p><ul class="linhas">${D.blocos.map((b, i) => `<li class="cochilo-topo"><span>${i + 1}º bloco, ${relogio(b.a)} a ${relogio(b.b)}</span><button type="button" class="texto" data-classe="${esc(b.id)}|cochilo">Contar como cochilo</button></li>`).join('')}</ul>` : ''}</section>`;
}
function htmlOutros(N, dia) {
  const d = diarios || {}, it = [], med = (m, v) => { const l = Object.entries(m || {}).filter(([k]) => k < dia && k >= somaDias(dia, -14)).map(x => x[1]); return l.length >= 5 ? `<span>mediana de 14 dias: ${v(mediana(l))}</span>` : ''; };
  if (N.fcMenor) it.push(['Menor batimento', inteiro(N.fcMenor.v) + ' bpm', `<span>às ${relogio(N.fcMenor.t)}</span>`], ['Média dormindo', inteiro(N.fcMedia) + ' bpm', '']);
  const r = (d.repouso || {})[dia], q = (d.respiracao || {})[dia], t = (d.pele || {})[dia];
  if (r) it.push(['Batimento em repouso', inteiro(r) + ' bpm', med(d.repouso, inteiro)]); if (N.vfcMedia) it.push(['Variabilidade dos batimentos', inteiro(N.vfcMedia) + ' ms', '']);
  if (q) it.push(['Respirações por minuto', virgula(q), med(d.respiracao, virgula)]); if (Number.isFinite(t)) it.push(['Temperatura da pele', (t >= 0 ? '+' : '') + virgula(t) + ' °C', '<span>em relação ao seu normal</span>']);
  return it.length ? `<section class="pilha"><h2>Outros sinais</h2><dl class="numeros">${it.map(([a, b, c]) => `<div><dt>${a}</dt><dd><b>${b}</b>${c}</dd></div>`).join('')}</dl></section>` : '';
}
function htmlTabela(N) {
  return `<details><summary>Ver os números em tabela</summary><div class="rola"><table><thead><tr><th>Acordou</th><th>De</th><th>Antes</th><th>Pico</th><th>Subida</th><th>Acordado por</th></tr></thead><tbody>${N.eventos.map(e => `<tr><td>${relogio(e.t)}</td><td>${NOME[e.de] || ''}</td><td>${e.fc.ok ? inteiro(e.fc.base) : 'sem leitura'}</td><td>${e.fc.ok ? inteiro(e.fc.pico) : ''}</td><td>${e.fc.ok ? sinal(e.fc.delta) : ''}</td><td>${e.dur ? duracao(e.dur) : 'fim do sono'}</td></tr>`).join('')}</tbody></table><table><thead><tr><th>Início</th><th>Fim</th><th>Fase</th><th>Duração</th></tr></thead><tbody>${N.segs.map(s => `<tr><td>${relogio(s.a)}</td><td>${relogio(s.b)}</td><td>${s.vao ? 'Entre os blocos' : NOME[s.k]}</td><td>${duracao(s.b - s.a)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function htmlLeitor(l) {
  if (!l) return `<p>Passe o ${matchMedia('(hover: hover)').matches ? 'cursor' : 'dedo'} no gráfico para ler cada momento.</p>`;
  const f = l.vao ? cor('awake') + 'Entre blocos' : l.fora ? 'Fora do sono' : cor(l.fase) + NOME[l.fase];
  return `<b>${relogio(l.t, l.seg && !l.temOx)}</b><span>${f}</span><span>${l.fc === null ? 'sem bpm' : `<b>${inteiro(l.fc)}</b>bpm`}</span>${l.ox !== null ? `<span><b>${virgula(l.ox)}%</b></span>` : ''}`;
}
const atalhos = (N, todo) => `<button type="button" class="ficha" data-tudo aria-pressed="true">${todo}</button>${N.eventos.map(e => `<button type="button" class="ficha" data-foca="${e.id}" aria-pressed="false" aria-label="Despertar ${e.n}, ${relogio(e.t)}">${bolaN(e)}${relogio(e.t)}</button>`).join('')}${N.ondas.grupos.map(g => `<button type="button" class="ficha" data-trecho="${g.a}|${g.b}" aria-pressed="false">Ondas ${relogio(g.a)}</button>`).join('')}`;
const htmlGrafico = (id, N, titulo, todo = 'Noite toda') => `<div class="bloco-grafico" data-grafico="${id}"><div class="leitor">${htmlLeitor(null)}</div><canvas class="tela" tabindex="0" role="img" aria-label="${esc(titulo)}"></canvas><div class="atalhos">${atalhos(N, todo)}</div></div>`;
function ligaGrafico(id, N, dados, opc) {
  const raiz = document.querySelector(`[data-grafico="${id}"]`), ler = raiz.querySelector('.leitor'), g = criaGrafico(raiz.querySelector('canvas'), {
    aoLer: l => { ler.innerHTML = htmlLeitor(l); },
    aoVer: v => { raiz.querySelectorAll('.ficha').forEach(b => b.setAttribute('aria-pressed', String(b.hasAttribute('data-tudo') ? v.inteira && !v.sel : !!v.sel && b.dataset.foca === String(v.sel))));
      const f = raiz.querySelector('.atalhos'), m = f.querySelector('[aria-pressed=true]'); if (m) f.scrollTo({ left: m.offsetLeft - (f.clientWidth - m.offsetWidth) / 2, behavior: semMovimento() ? 'auto' : 'smooth' });
    }
  });
  g.mostra(N, dados, opc); raiz.g = g; graficos.push(g); return g;
}

/* ---------- telas ---------- */
const seta = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${p}"/></svg>`;
function navegador() {
  const l = dias(), i = l.indexOf(E.dia); return `<div class="datas"><button type="button" data-dia="${l[i - 1] || ''}" ${i > 0 ? '' : 'disabled'} aria-label="Dia anterior">${seta('M15 5l-7 7 7 7')}</button><label class="data">${maiuscula(dataLonga(E.dia))}<input type="date" value="${E.dia}" min="${l[0]}" max="${l[l.length - 1]}" aria-label="Escolher outra data" data-calendario></label><button type="button" data-dia="${l[i + 1] || ''}" ${i >= 0 && i < l.length - 1 ? '' : 'disabled'} aria-label="Próximo dia">${seta('M9 5l7 7-7 7')}</button></div>`;
}
const vazio = (t, p) => `<div class="topo-aba"><h1>${t}</h1><p>${p}</p></div>`;
const TELAS = {
  async noite(vale) {
    if (!E.dia) return vazio('Nenhuma noite recebida', E.vivo ? 'O Google ainda não devolveu sono desta conta. Abra o Google Health, espere a pulseira sincronizar e volte aqui.' : '');
    $('#tela').innerHTML = navegador() + '<div class="espera">Lendo fases e batimentos</div>'; const M = await monta(E.dia); if (!vale()) return null;
    if (!M.N) return { html: navegador() + `<div class="cabeca"><h1>Só cochilo neste dia</h1><p>Não há noite registrada. ${M.cochilos.length ? 'A análise do cochilo está na aba Cochilos.' : ''}</p></div>` };
    const N = M.N, y = faixaDe([M]), u = M.dados.fc.t, ult = u.length ? u[u.length - 1] : 0;
    return {
      html: navegador() + `<div class="cabeca"><h1>${manchete(N)}</h1><p>${resumo(M)}</p>${htmlAvisos(N)}</div>${htmlGrafico('noite', N, `Linha do tempo da noite, das ${relogio(N.ini)} às ${relogio(N.fim)}, com fases do sono e batimentos. ${manchete(N)}. Os números estão na tabela abaixo.`)}
      <div class="colunas duas"><div class="coluna"><section><h2>Como você acordou</h2><ol class="despertares">${N.eventos.map(e => linhaDespertar(e, M.dados, N, y)).join('')}</ol>${N.curtos.length ? `<details class="curtos"><summary>${plural(N.curtos.length, 'despertar curto', 'despertares curtos')} com pico</summary><div><p class="pq fraco">Até 3 minutos acordado, do tipo que costuma não ficar na memória. No gráfico, são os pontos sem número.</p><ol class="despertares">${N.curtos.map(e => linhaDespertar(e, M.dados, N, y)).join('')}</ol></div></details>` : ''}<p class="pq fraco">Cada desenho mostra 10 minutos antes e 10 depois, todos na mesma escala. Conta como pico a subida de ${E.limites.pico} bpm ou mais que começa antes de acordar ou no mesmo minuto. A que vem depois costuma ser movimento, como levantar da cama.</p></section>${M.cochilos.length ? `<section><h2>Cochilo do dia</h2><ol class="despertares">${M.cochilos.map(c => { const e = c.N.eventos[c.N.eventos.length - 1]; return `<li><button type="button" class="despertar sem-num" data-ir-cochilo="${esc(c.s.id)}"><span><span class="hora"><b>${relogio(c.s.a)}</b>${rotuloPico(e)}</span><span class="de">${duracao(c.s.b - c.s.a)}, até ${relogio(c.s.b)}</span></span>${e.fc.ok ? recorte(c.dados.fc, e.t, { ...y, l: 112, a: 46, cor: e.pico ? COR.pico : COR.tinta2, fases: c.N.segs, base: e.fc.base }) : '<span></span>'}</button></li>`; }).join('')}</ol></section>` : ''}</div>
      <div class="coluna">${htmlRespiracao(N, E.dia)}${htmlFases(N, M.D)}${htmlOutros(N, E.dia)}<section>${htmlTabela(N)}</section><section class="pilha"><div class="acoes"><button type="button" class="botao" data-copia>Copiar resumo</button></div>${E.vivo && ult ? `<p class="pq fraco">Última leitura recebida nesta noite: ${relogio(ult)}. A pulseira só envia dados quando o app Google Health sincroniza.</p>` : ''}</section></div></div>`,
      depois() { grafico = ligaGrafico('noite', N, M.dados); }
    };
  },
  async cochilos(vale) {
    const l = dias().slice().reverse(), todosC = l.filter(d => doDia(d).cochilos.length); let nc = 0; const comC = todosC.filter(d => (nc += doDia(d).cochilos.length) - doDia(d).cochilos.length < E.limCochilos), resta = todosC.length - comC.length, botao = '<div class="acoes"><button type="button" class="botao" data-novo-cochilo>Adicionar cochilo</button></div>';
    if (!comC.length) return vazio('Nenhum cochilo registrado', 'Quando a pulseira registrar um, ele aparece aqui sozinho. Também dá para adicionar à mão.') + `<div class="topo-aba">${botao}</div>`;
    $('#tela').innerHTML = '<div class="espera">Lendo os cochilos</div>'; const lista = (await Promise.all(comC.map(async dia => (await Promise.all(doDia(dia).cochilos.map(async s => { const dados = await busca(s.a - 30 * MIN, s.b + 70 * MIN); return { dia, s, dados, N: analisa([s], dados, E.limites) }; }))).reverse()))).flat(); if (!vale()) return null;
    const pts = lista.map(c => ({ c, e: c.N.eventos[c.N.eventos.length - 1], m: (c.s.b - c.s.a) / MIN })).filter(p => p.e.fc.ok), curto = pts.filter(p => p.m <= 30), longo = pts.filter(p => p.m > 30), ao = e => e.pico ? e.fc.delta : Math.max(0, e.fc.noAto), med = x => mediana(x.map(p => ao(p.e))), titulo = (resta ? 'Últimos ' : '') + plural(lista.length, 'cochilo', 'cochilos');
    const comp = curto.length >= 3 && longo.length >= 3 ? `Até 30 minutos, os batimentos subiram ${inteiro(med(curto))} bpm ao acordar (mediana de ${curto.length}). Acima disso, ${inteiro(med(longo))} bpm (mediana de ${longo.length}).` : 'Com 3 cochilos curtos e 3 longos, aparece aqui a comparação de como você acorda de cada um.';
    const y = faixaDe(lista);
    return {
      html: `<div class="topo-aba"><h1>${titulo}</h1><p>${comp}</p></div><div class="colunas duas"><div class="coluna">${pts.length ? `<section><h2>Duração e forma de acordar</h2>${dispersao(pts, ao)}<p class="pq fraco">Cada ponto é um cochilo com leitura de batimentos. Toque para abrir.</p></section>` : ''}${botao}</div><div class="coluna"><section><h2>Um por um</h2><ol class="cochilos">${lista.map((c, i) => { const e = c.N.eventos[c.N.eventos.length - 1]; return `<li id="c-${i}"><button type="button" class="despertar sem-num" data-abre-cochilo="${i}" aria-expanded="false"><span><span class="hora"><b>${maiuscula(dataCurta(c.dia))}, ${duracao(c.s.b - c.s.a)}</b></span><span class="de">${relogio(c.s.a)} a ${relogio(c.s.b)}${c.s.manual ? ', adicionado à mão' : ''}</span><span class="hora">${e.pico ? `<span class="alto">${sinal(e.fc.delta)} bpm ao acordar, pico</span>` : e.fc.ok ? '<span class="fraco">Acordou sem pico</span>' : ''}</span></span>${e.fc.ok ? recorte(c.dados.fc, e.t, { ...y, l: 112, a: 58, cor: e.pico ? COR.pico : COR.tinta2, fases: c.N.segs, base: e.fc.base }) : '<span></span>'}<span class="nota">${frasePico(e)}</span><span class="abre">Ver linha do tempo</span></button><div class="aberto" hidden></div></li>`; }).join('')}</ol>${resta ? '<div class="acoes" style="margin-top:14px"><button type="button" class="botao" data-mais-cochilos>Mostrar mais antigos</button></div>' : ''}</section></div></div>`,
      depois() { E.listaCochilos = lista; if (E.abrirCochilo) { const i = lista.findIndex(c => c.s.id === E.abrirCochilo); E.abrirCochilo = null; if (i >= 0) abreCochilo(i, true); } }
    };
  },
  async historico(vale) {
    const tudo = diasComNoite(); if (!tudo.length) return vazio('Ainda não há noites', 'O histórico aparece depois da primeira noite recebida.');
    E.recuo = Math.max(0, Math.min(E.recuo, tudo.length - 1)); const fim = tudo.length - E.recuo, l = tudo.slice(Math.max(0, fim - 14), fim);
    $('#tela').innerHTML = '<div class="espera" id="andamento">Lendo noites</div>'; const Ms = (await varios(l, n => { const a = $('#andamento'); if (a) a.textContent = `Lendo ${n} de ${l.length} noites`; })).filter(M => M.N); if (!vale()) return null;
    const todos = Ms.flatMap(M => M.N.eventos), ev = todos.filter(e => e.fc.ok), pc = ev.filter(e => e.pico), antes = pc.filter(e => e.fc.quando === 'antes').length, lidas = Ms.filter(M => M.N.eventos.some(e => e.fc.ok)).length, curtos = Ms.reduce((q, M) => q + M.N.curtos.length, 0);
    const rel = (M, t) => (t - inicioDoDia(M.dia)) / HORA, h0 = Math.floor(Math.min(...Ms.map(M => rel(M, M.N.ini)))), h1 = Math.ceil(Math.max(...Ms.map(M => rel(M, M.N.fim)))), P = v => ((v - h0) / (h1 - h0) * 100).toFixed(2) + '%', passo = h1 - h0 > 9 ? 3 : 2, marcas = []; for (let h = Math.ceil(h0 / passo) * passo; h <= h1; h += passo) marcas.push(h);
    const conta = ev.length ? ev : todos, porFase = ['rem', 'light', 'deep', 'asleep'].map(k => ({ k, t: conta.filter(e => e.de === k).length, p: pc.filter(e => e.de === k).length })).filter(x => x.t), mt = Math.max(1, ...porFase.map(x => x.t)), on = Ms.filter(M => M.N.ondas.porHora !== null), comOx = Ms.filter(M => M.N.ox), oxd = Ms.map(M => ({ dia: M.dia, o: diarios && diarios.oxDia ? diarios.oxDia[M.dia] : null })).filter(x => x.o), medio = duracao(Ms.reduce((q, M) => q + M.N.dormido, 0) / Ms.length), a1 = dataDe(l[0]), a2 = dataDe(l[l.length - 1]), periodo = l.length > 1 ? `De ${a1.getDate()}${a1.getMonth() !== a2.getMonth() ? ' de ' + MES[a1.getMonth()] : ''} a ${a2.getDate()} de ${MES[a2.getMonth()]}` : `Por enquanto, só a noite de ${a2.getDate()} de ${MES[a2.getMonth()]}`;
    const titulo = ev.length >= 5 ? `${Math.round(pc.length / ev.length * 100)}% dos despertares com pico de batimentos` : `${medio} de sono por noite`;
    const frase = `${periodo}${l.length > 1 ? `, ${plural(Ms.length, 'noite', 'noites')}` : ''}.` + (ev.length ? ` ${pc.length === 1 ? 'Um' : pc.length || 'Nenhum'} de ${plural(ev.length, 'despertar', 'despertares')} com pico${lidas < Ms.length ? `, nas ${lidas > 1 ? lidas + ' noites que têm' : 'uma noite que tem'} leitura de batimentos` : ''}.` + (antes ? ` Em ${antes === 1 ? 'um' : antes} deles, o coração começou a subir antes de você acordar.` : '') : ' Sem leitura de batimentos neste período.') + (ev.length >= 5 ? ` Sono médio de ${medio}.` : '');
    const marcaE = e => e.fc.ok ? (e.pico ? '' : 'sem') : 'nd', temNd = todos.some(e => !e.fc.ok), legendaF = ['deep', 'rem', 'light', 'asleep', 'awake'].filter(k => Ms.some(M => M.N.fases[k] > 0));
    return {
      html: `<div class="topo-aba"><h1>${titulo}</h1><p>${frase}</p>${tudo.length > 14 ? `<div class="acoes"><button type="button" class="botao" data-recuo="14" ${fim - 14 > 0 ? '' : 'disabled'}>Mais antigas</button><button type="button" class="botao" data-recuo="-14" ${E.recuo > 0 ? '' : 'disabled'}>Mais recentes</button></div>` : ''}</div>
      <div class="colunas"><section class="pilha"><h2>Noites lado a lado</h2><div><div class="eixo-horas" aria-hidden="true">${marcas.map(h => `<span style="left:${P(h)}">${((h % 24) + 24) % 24}h</span>`).join('')}</div><ul class="noites">${[...Ms].reverse().map(M => `<li><button type="button" data-dia="${M.dia}" aria-label="${dataLonga(M.dia)}, ${duracao(M.N.dormido)}, ${plural(M.N.eventos.length, 'despertar', 'despertares')}, ${M.N.comPico} com pico"><span class="dia">${dataCurta(M.dia)}</span><span class="pista">${M.N.segs.filter(x => !x.vao).map(x => `<i style="left:${P(rel(M, x.a))};width:calc(${((x.b - x.a) / HORA / (h1 - h0) * 100).toFixed(2)}% + .6px);background:${COR[x.k]}"></i>`).join('')}${M.N.eventos.map(e => `<u class="${marcaE(e)}" style="left:${P(rel(M, e.t))}"></u>`).join('')}</span><span class="total">${duracao(M.N.dormido)}</span></button></li>`).join('')}</ul></div><div class="legenda">${ev.length ? '<span><i class="bola"></i>Acordou com pico</span><span><i class="bola sem"></i>Acordou sem pico</span>' : ''}${temNd ? '<span><i class="bola nd"></i>Acordou, sem leitura de batimentos</span>' : ''}${legendaF.map(k => `<span>${cor(k)}${k === 'asleep' ? 'Dormindo, sem fase' : NOME[k]}</span>`).join('')}</div></section></div>
      <div class="colunas duas"><div class="coluna"><section class="pilha"><h2>De que fase você acorda</h2><ul class="barras">${porFase.map(x => `<li><span>${x.k === 'asleep' ? 'Sem fase' : NOME[x.k]}</span><span class="trilho" style="position:relative"><i style="position:absolute;width:${(x.t / mt * 100).toFixed(1)}%;border:1.5px solid ${COR.tinta2};border-left:0"></i><i style="position:absolute;width:${(x.p / mt * 100).toFixed(1)}%;background:${COR.pico};${x.p ? '' : 'display:none'}"></i></span><span class="valor">${ev.length ? `${x.p} de ${x.t}` : x.t}</span></li>`).join('')}</ul><p class="pq fraco">${ev.length ? 'A barra cheia são os despertares com pico, e o contorno é o total daquela fase.' : 'Sem batimentos neste período, o gráfico mostra só a contagem.'}</p></section></div><div class="coluna"><section class="pilha"><h2>A que horas você acorda</h2>${colunasHora(conta)}<p class="pq fraco">Despertares por hora do relógio, com a mesma legenda.${curtos ? ` Fora da conta, ${plural(curtos, 'despertar curto', 'despertares curtos')} com pico.` : ''}</p></section></div></div>
      <div class="colunas duas">${on.length > 1 ? `<div class="coluna"><section class="pilha"><h2>Ondas nos batimentos, por hora de sono</h2>${colunasNoite(on.map(M => ({ dia: M.dia, v: M.N.ondas.porHora })))}<p class="pq fraco">Experimental. Serve para achar noites fora do seu padrão e conferir o trecho no gráfico.</p></section></div>` : ''}${comOx.length > 1 ? `<div class="coluna"><section class="pilha"><h2>Quedas de oxigenação, por hora de sono</h2>${colunasNoite(comOx.map(M => ({ dia: M.dia, v: M.N.ox.porHora })))}<p class="pq fraco">Quedas de ${E.limites.queda} pontos ou mais.</p></section></div>` : ''}${oxd.length > 1 ? `<div class="coluna"><section class="pilha"><h2>Oxigenação por dia</h2>${faixasOx(oxd)}<p class="pq fraco">A barra é a faixa que o Google Health informa para o dia, e o ponto é a média.</p></section></div>` : ''}</div>`
    };
  },
  async ajustes() {
    const op = (nome, vals, atual, un) => `<div class="troca" role="group">${vals.map(v => `<button type="button" data-limite="${nome}|${v}" aria-pressed="${v === atual}">${un(v)}</button>`).join('')}</div>`;
    const conta = DEMO ? '<section class="pilha"><h2>Conta</h2><p>Esta página é a demonstração e usa dados inventados. A versão ligada à sua conta Google é a mesma, instalada na tela inicial do celular.</p></section>'
      : `<section class="pilha"><h2>Conta</h2><p>${E.vivo ? 'Conectado ao Google Health, só para leitura.' + (E.atualizado ? ` Atualizado às ${relogio(E.atualizado)}.` : '') : 'Ainda sem conexão. As telas mostram dados de exemplo.'}</p>${globalThis.NOITE_CLIENTE ? '' : `<div class="campo"><label for="cliente">ID do cliente OAuth</label><input id="cliente" autocomplete="off" spellcheck="false" value="${esc(cofre.le('cliente', '') || '')}"></div>`}<div class="campo"><label for="email">E-mail da conta do Google Health</label><input id="email" type="email" autocomplete="email" value="${esc(cofre.le('email', '') || '')}"><p class="pq fraco">Com ele, a autorização se renova sozinha, sem perguntar a conta. Fica só neste aparelho.</p></div><div class="acoes">${E.vivo ? '<button type="button" class="botao forte" data-atualiza>Atualizar agora</button><button type="button" class="botao" data-sai>Desconectar</button>' : '<button type="button" class="botao forte" data-entra>Conectar</button>'}</div></section>`;
    const passos = [
      ['Pico ao acordar', `A base é a mediana dos últimos 10 minutos dormindo. Conta como pico quando os batimentos passam ${E.limites.pico} bpm ou mais dessa base e a subida começa antes de acordar ou no mesmo minuto. Se ela começa depois, o despertar aparece como sem pico e o texto informa quanto tempo levou.`],
      ['Começo da subida', 'É o último momento em que os batimentos ainda estavam perto da base. A pulseira marca as fases por minuto cheio, então a hora do despertar tem folga de até 1 minuto.'],
      ['Despertares', 'Contam os trechos acordados que a pulseira marca nas fases, o fim de cada bloco e o despertar final. Os curtos, de até 3 minutos, ficam separados e só aparecem quando vieram com pico.'],
      ['Noite e cochilo', 'A noite é formada pelos blocos que começam entre 20h e 6h e pelo que vier até 90 minutos depois. Se o sono mais longo do dia tiver 3 horas ou mais fora desse horário, ele vira a noite. O resto é cochilo, e você pode trocar.'],
      ['Queda de oxigenação', `Uma leitura ${E.limites.queda} pontos ou mais abaixo do nível dos 12 minutos anteriores. Depende de um aparelho que meça e envie oxigenação ao Google Health.`],
      ['Ondas nos batimentos', 'Segue o método de Hayano e colegas (PLoS One, 2020), com duas travas a mais por causa dos batimentos arredondados: onda de pelo menos 3 bpm e trecho sem falha de leitura. Só vale em sequência de 4 ou mais.']];
    return `<div class="topo-aba"><h1>Ajustes</h1></div><div class="colunas duas"><div class="coluna">${conta}<section class="pilha"><h2>Limites</h2><div class="campo"><span class="rot">Chamar de pico a partir de</span>${op('pico', [10, 15, 20], E.limites.pico, v => v + ' bpm')}</div><div class="campo"><span class="rot">Chamar de queda de oxigenação a partir de</span>${op('queda', [3, 4], E.limites.queda, v => v + ' pontos')}</div></section>${DEMO ? '' : '<section class="pilha"><h2>Dados neste aparelho</h2><p>As leituras ficam guardadas só aqui, para abrir rápido e funcionar sem internet. Nada vai para outro servidor.</p><div class="acoes"><button type="button" class="botao" data-apaga>Apagar tudo deste aparelho</button></div></section>'}</div><div class="coluna"><section><h2>Como cada número é calculado</h2>${passos.map(([a, b]) => `<details><summary>${a}</summary><div><p>${b}</p></div></details>`).join('')}</section></div></div>`;
  }
};

/* ---------- gráficos pequenos ---------- */
function dispersao(pts, ao) {
  const L = 360, A = 236, e = 34, b = 34, mx = Math.max(60, Math.ceil(Math.max(...pts.map(p => p.m), 0) / 30) * 30), my = Math.max(30, Math.ceil(Math.max(...pts.map(p => ao(p.e)), 0) / 10) * 10), x = m => e + m / mx * (L - e - 8), y = v => A - b - Math.max(0, v) / my * (A - b - 12); let s = '';
  for (let v = 0; v <= my; v += 10) s += `<path d="M${e} ${y(v)}H${L}" stroke="${COR.linha}"/><text x="${e - 8}" y="${y(v) + 4}" text-anchor="end">${v ? '+' + v : 0}</text>`;
  for (let m = 0; m <= mx; m += 30) s += `<text x="${x(m)}" y="${A - 14}" text-anchor="${m === mx ? 'end' : 'middle'}">${m}${m === mx ? ' min' : ''}</text>`;
  return `<svg class="figura" viewBox="0 0 ${L} ${A}" role="img" aria-label="Cochilos por duração, em minutos, e subida dos batimentos ao acordar, em bpm">${s}<text x="${e + 4}" y="${y(my) + 16}">bpm a mais ao acordar</text>${pts.map(p => `<g class="ponto" data-ponto="${esc(p.c.s.id)}"><circle cx="${x(p.m).toFixed(1)}" cy="${y(ao(p.e)).toFixed(1)}" r="18" fill="transparent"/><circle cx="${x(p.m).toFixed(1)}" cy="${y(ao(p.e)).toFixed(1)}" r="6" fill="${p.e.pico ? COR.pico : COR.fundo}" stroke="${p.e.pico ? COR.fundo : COR.tinta}" stroke-width="1.8"/><title>${maiuscula(dataCurta(p.c.dia))}, ${Math.round(p.m)} min, ${sinal(ao(p.e))} bpm</title></g>`).join('')}</svg>`;
}
function colunasHora(ev) {
  const h = {}; for (const e of ev) { let q = new Date(e.t).getHours(); if (q >= 18) q -= 24; (h[q] ||= { p: 0, t: 0 }).t++; if (e.pico) h[q].p++; } const k = Object.keys(h).map(Number), a = Math.min(...k), z = Math.max(...k), n = z - a + 1, L = 360, A = 170, b = 24, mx = Math.max(...Object.values(h).map(o => o.t)), w = L / n, un = (A - b - 22) / mx; let s = `<path d="M0 ${A - b + .5}H${L}" stroke="${COR.linha}"/>`;
  for (let i = 0; i < n; i++) { const o = h[a + i], x = i * w + w * .18, l = w * .64, cx = i * w + w / 2; s += `<text x="${cx}" y="${A - 6}" text-anchor="middle">${((a + i) + 24) % 24}h</text>`; if (!o) continue; const hp = o.p * un, hs = (o.t - o.p) * un, y0 = A - b; if (o.p) s += `<rect x="${x}" y="${y0 - hp}" width="${l}" height="${Math.max(1, hp - 1)}" fill="${COR.pico}"/>`; if (o.t > o.p) s += `<rect x="${x + .75}" y="${y0 - hp - hs + 1}" width="${l - 1.5}" height="${hs - 2}" fill="none" stroke="${COR.tinta}" stroke-width="1.5"/>`; s += `<text x="${cx}" y="${y0 - hp - hs - 6}" text-anchor="middle" style="fill:${COR.tinta};font-weight:650">${o.t}</text>`; }
  return `<svg class="figura" viewBox="0 0 ${L} ${A}" role="img" aria-label="Despertares por hora: ${k.sort((p, q) => p - q).map(q => `${(q + 24) % 24}h, ${h[q].t}, ${h[q].p} com pico`).join('. ')}">${s}</svg>`;
}
function colunasNoite(l) {
  const L = 360, A = 150, b = 24, mx = Math.max(4, ...l.map(x => x.v)), w = L / l.length, y0 = A - b; let s = `<path d="M0 ${y0 + .5}H${L}" stroke="${COR.linha}"/>`;
  l.forEach((x, i) => { const h = x.v / mx * (A - b - 22), cx = i * w + w / 2; if (x.v > 0) s += `<rect x="${i * w + w * .2}" y="${y0 - h}" width="${w * .6}" height="${h}" fill="${COR.tinta2}"/><text x="${cx}" y="${y0 - h - 6}" text-anchor="middle" style="fill:${COR.tinta};font-weight:650">${l.length > 10 && x.v >= 10 ? inteiro(x.v) : virgula(x.v)}</text>`; s += `<text x="${cx}" y="${A - 6}" text-anchor="middle">${dataDe(x.dia).getDate()}</text>`; });
  return `<svg class="figura" viewBox="0 0 ${L} ${A}" role="img" aria-label="${l.map(x => dataCurta(x.dia) + ': ' + virgula(x.v)).join(', ')}">${s}</svg>`;
}
function faixasOx(l) {
  const L = 360, A = 170, e = 40, b = 24, lo = Math.min(90, ...l.map(x => x.o.min || x.o.media)) - 1, w = (L - e) / l.length, y = v => 10 + (100 - v) / (100 - lo) * (A - b - 14); let s = '';
  for (let v = 100; v >= lo; v -= 5) s += `<path d="M${e} ${y(v)}H${L}" stroke="${COR.linha}"/><text x="${e - 8}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`;
  l.forEach((x, i) => { const cx = e + i * w + w / 2, o = x.o; if (o.min && o.max) s += `<rect x="${cx - w * .22}" y="${y(o.max)}" width="${w * .44}" height="${Math.max(2, y(o.min) - y(o.max))}" rx="3" fill="${COR.light}" opacity=".28"/>`; s += `<circle cx="${cx}" cy="${y(o.media)}" r="4" fill="${COR.tinta}"/><text x="${cx}" y="${A - 4}" text-anchor="middle">${dataDe(x.dia).getDate()}</text>`; });
  return `<svg class="figura" viewBox="0 0 ${L} ${A}" role="img" aria-label="${l.map(x => `${dataCurta(x.dia)}: média ${virgula(x.o.media)}%`).join(', ')}">${s}</svg>`;
}
function abreCochilo(i, rola) {
  const c = E.listaCochilos[i], li = $('#c-' + i), cx = li.querySelector('.aberto'); const bt = li.querySelector('.despertar'), rot = li.querySelector('.abre'); if (!cx.hidden) { bt.setAttribute('aria-expanded', 'false'); rot.textContent = 'Ver linha do tempo'; cx.hidden = true; cx.querySelector('.bloco-grafico').g.solta(); cx.innerHTML = ''; return; }
  const N = c.N, e = N.eventos[N.eventos.length - 1], ini = fcAoDormir(c.dados.fc, c.s.a); cx.hidden = false; bt.setAttribute('aria-expanded', 'true'); rot.textContent = 'Fechar';
  cx.innerHTML = `<div class="sangra">${htmlGrafico('c' + i, N, `Linha do tempo do cochilo das ${relogio(c.s.a)} às ${relogio(c.s.b)}`, 'Cochilo todo')}</div><dl class="numeros">${ini ? `<div><dt>Batimentos ao pegar no sono</dt><dd><b>${inteiro(ini)} bpm</b></dd></div>` : ''}${N.fcMenor ? `<div><dt>Menor durante o cochilo</dt><dd><b>${inteiro(N.fcMenor.v)} bpm</b><span>às ${relogio(N.fcMenor.t)}</span></dd></div>` : ''}${e.fc.ok ? `<div><dt>Pico ao acordar</dt><dd><b>${inteiro(e.fc.pico)} bpm</b></dd></div>` : ''}${N.ondas.total ? `<div><dt>Ondas nos batimentos</dt><dd><b>${N.ondas.total}</b></dd></div>` : ''}${N.ox ? `<div><dt>Menor oxigenação</dt><dd><b>${virgula(N.ox.min)}%</b></dd></div>` : ''}</dl><div class="acoes">${c.s.manual ? `<button type="button" class="texto" data-tira-cochilo="${esc(c.s.id)}">Remover este cochilo</button>` : `<button type="button" class="texto" data-classe="${esc(c.s.id)}|noite">Contar como parte da noite</button>`}</div>`;
  ligaGrafico('c' + i, N, c.dados, { antes: 10 * MIN, depois: 25 * MIN }); if (rola) li.scrollIntoView({ block: 'start', behavior: semMovimento() ? 'auto' : 'smooth' });
}

/* ---------- casca ---------- */
function topo() {
  const p = [];
  if (!E.vivo) p.push(`<div class="faixa"><p>Dados de exemplo</p><div class="troca" role="group" aria-label="Aparelho do exemplo"><button type="button" data-ox="0" aria-pressed="${!E.ox}">Só a Fitbit Air</button><button type="button" data-ox="1" aria-pressed="${E.ox}">Com oxigenação</button></div></div>`);
  const entrada = `<form class="entra" data-form-entra><label class="so-leitor" for="email-entra">E-mail da conta do Google Health</label><input id="email-entra" type="email" autocomplete="email" inputmode="email" placeholder="E-mail do Google Health" value="${esc(cofre.le('email', '') || '')}"><button type="submit" class="botao forte" data-entra>Conectar</button></form>`;
  if (!DEMO && !E.vivo) p.push(`<div class="aviso"><p>${E.erro ? esc(E.erro) : 'Conecte a conta Google da pulseira para ver as suas noites. Com o e-mail, a autorização se renova sozinha.'}</p>${entrada}</div>`);
  else if (E.erro) p.push(`<div class="aviso" role="status"><p>${esc(E.erro)}${E.pedeLogin && !cofre.le('email', '') ? ' Informe o e-mail da conta para ela se renovar sozinha daqui em diante.' : ''}</p>${!E.pedeLogin ? '<button type="button" class="botao" data-atualiza>Tentar de novo</button>' : cofre.le('email', '') ? '<button type="button" class="botao forte" data-entra>Conectar de novo</button>' : entrada}</div>`);
  $('#topo').innerHTML = p.join('');
}
async function pinta({ inicio = false } = {}) {
  const vez = ++E.vez, vale = () => vez === E.vez; graficos.forEach(g => g.solta()); graficos = []; grafico = null; topo();
  document.querySelectorAll('#abas button').forEach(b => b.dataset.aba === E.aba ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (inicio) scrollTo(0, 0);
  try { const r = await TELAS[E.aba](vale); if (!vale() || r === null) return; $('#tela').innerHTML = typeof r === 'string' ? r : r.html; if (r.depois) r.depois(); }
  catch (e) { if (!vale()) return; if (e instanceof ErroLogin) return venceu(); console.error(e); $('#tela').innerHTML = `<div class="topo-aba"><h1>Não deu para abrir</h1><p>${esc(e instanceof ErroApi ? e.message : 'Houve um erro ao montar esta tela.')}</p><div class="acoes"><button type="button" class="botao" data-atualiza>Tentar de novo</button></div></div>`; }
}
function brinde(t) { document.querySelectorAll('.brinde').forEach(b => b.remove()); const p = document.createElement('p'); p.className = 'brinde'; p.textContent = t; document.body.append(p); $('#anuncio').textContent = t; setTimeout(() => p.remove(), 2600); }
async function copia() {
  const t = textoResumo(await monta(E.dia)); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch { } a.remove(); } brinde(ok ? 'Resumo copiado' : 'O navegador não deixou copiar');
}
function usaExemplo() { const ex = criaExemplo({ oxigenio: E.ox }); leitor = criaLeitor({ buscar: ex.buscar }); E.vivo = false; return leitor; }
async function carregaExemplo() {
  const L = usaExemplo(), h = diaLocal(Date.now()); E.sessoes = await L.sessoes(somaDias(h, -32), somaDias(h, 2)); diarios = await L.diarios(somaDias(h, -32)); leituras.clear(); limpaCalculo(); const l = diasComNoite(); if (!l.includes(E.dia)) E.dia = l[l.length - 1] || null;
}
async function atualiza(mudo) {
  if (!E.vivo) return pinta(); if (E.lendo) return; E.lendo = true; const ultimo = dias()[dias().length - 1], noUltimo = !E.dia || E.dia === ultimo;
  try {
    const h = diaLocal(Date.now()), corte = somaDias(h, -35), velhas = E.sessoes.filter(x => diaLocal(x.b) < corte), atuais = E.sessoes.filter(x => diaLocal(x.b) >= corte), novas = await leitor.sessoes(corte, somaDias(h, 2)), mudou = JSON.stringify(novas) !== JSON.stringify(atuais);
    if (mudou) { E.sessoes = semRepetidas([...velhas, ...novas]); arquivo.poe('sessoes', E.sessoes); } E.erro = null; E.pedeLogin = false; E.atualizado = Date.now();
    if (mudou || !mudo) { leituras.clear(); limpaCalculo(); } const l = diasComNoite(); if (noUltimo || !dias().includes(E.dia)) E.dia = l[l.length - 1] || dias()[dias().length - 1] || null; if (mudou || !mudo) await pinta();
    leitor.diarios(corte).then(d => { const antes = JSON.stringify(diarios); diarios = d; arquivo.poe('diarios', d); if (JSON.stringify(d) !== antes && E.aba === 'noite' && scrollY < 40 && (!grafico || grafico.estado().cur === null)) pinta(); }).catch(() => { });
  } catch (e) { if (e instanceof ErroLogin) { E.lendo = false; return venceu(); } E.erro = e instanceof ErroApi ? e.message : 'Não deu para atualizar agora.'; topo(); if (!E.sessoes.length) pinta(); console.error(e); } finally { E.lendo = false; }
}
/* Autorização vencida: tenta renovar sem tela, no máximo uma vez a cada 2 minutos. Se o Google pedir a conta, mostra o botão. */
function venceu() {
  cofre.tira('token'); const tentou = Date.now() - cofre.le('renovou', 0) < 2 * MIN;
  if (!tentou && navigator.onLine) { cofre.poe('renovou', Date.now()); cofre.poe('onde', { aba: E.aba, dia: E.dia, quando: Date.now() }); return conexao.entra(true); }
  E.erro = ERROS_LOGIN.padrao; E.pedeLogin = true; topo(); if (!E.sessoes.length) pinta();
}
function conecta() {
  if (DEMO) return; const c = $('#cliente'), m = $('#email-entra') || $('#email'); if (c) cofre.poe('cliente', c.value.trim()); if (m && m.value.trim()) cofre.poe('email', m.value.trim());
  if (!/\.apps\.googleusercontent\.com$/.test(conexao.cliente())) { E.aba = 'ajustes'; E.erro = 'Falta o ID do cliente OAuth. Ele termina em .apps.googleusercontent.com.'; return pinta({ inicio: true }); } conexao.entra(false);
}
const aba = (a, extra) => { E.aba = a; Object.assign(E, extra); pinta({ inicio: true }); };
document.addEventListener('click', async ev => {
  const b = ev.target.closest('button, [data-ponto]'); if (!b) return; const d = b.dataset, bloco = b.closest('.bloco-grafico'), g = bloco ? bloco.g : grafico, vaiAoGrafico = () => { if (!bloco && g) { const c = document.querySelector('.bloco-grafico'); c.scrollIntoView({ block: 'start', behavior: semMovimento() ? 'auto' : 'smooth' }); } };
  if (d.aba) { if (d.aba === 'historico') E.recuo = 0; return aba(d.aba); } if (d.dia) return aba('noite', { dia: d.dia });
  if (d.foca && g) { g.foca(d.foca); return vaiAoGrafico(); } if (d.trecho && g) { const [x, y, t] = d.trecho.split('|').map(Number); g.trecho(x, y, t); return vaiAoGrafico(); } if ('tudo' in d && g) return g.tudo();
  if (d.abreCochilo) return abreCochilo(Number(d.abreCochilo)); if (d.irCochilo) return aba('cochilos', { abrirCochilo: d.irCochilo }); if (d.ponto) { const i = E.listaCochilos.findIndex(c => c.s.id === d.ponto), cx = $('#c-' + i + ' .aberto'); if (cx.hidden) abreCochilo(i, true); else $('#c-' + i).scrollIntoView({ block: 'start' }); return; }
  if (d.classe) { const [id, c] = d.classe.split('|'); E.ajustes = { ...E.ajustes, [id]: c }; cofre.poe('ajustes', E.ajustes); limpaCalculo(); brinde(c === 'cochilo' ? 'Passou para cochilo' : 'Passou para a noite'); return pinta(); }
  if (d.limite) { const [n, v] = d.limite.split('|'); E.limites = { ...E.limites, [n]: Number(v) }; cofre.poe('limites', E.limites); limpaCalculo(); return pinta(); }
  if (d.ox) { E.ox = d.ox === '1'; await carregaExemplo(); return pinta(); } if ('copia' in d) return copia(); if (d.recuo) { E.recuo += Number(d.recuo); return pinta({ inicio: true }); } if ('maisCochilos' in d) { E.limCochilos += 20; return pinta(); } if ('entra' in d) return conecta(); if ('atualiza' in d) { b.disabled = true; E.erro = null; await atualiza(); b.disabled = false; return; }
  if ('novoCochilo' in d) { const h = new Date(), f = $('#f-cochilo'); f.reset(); $('#c-dia').value = diaLocal(h); $('#c-dia').max = diaLocal(h); $('#c-erro').hidden = true; return $('#novo-cochilo').showModal(); } if ('fecha' in d) return $('#novo-cochilo').close();
  if (d.tiraCochilo) { E.manuais = E.manuais.filter(m => m.id !== d.tiraCochilo); cofre.poe('manuais', E.manuais); limpaCalculo(); brinde('Cochilo removido'); return pinta(); }
  if ('sai' in d) { await conexao.sai(); await carregaExemplo(); return pinta({ inicio: true }); }
  if ('apaga' in d) { if (b.dataset.certeza) { await conexao.sai(); await arquivo.limpa(); for (const k of ['manuais', 'ajustes', 'limites', 'email', 'cliente', 'renovou', 'onde']) cofre.tira(k); location.reload(); } else { b.dataset.certeza = '1'; b.textContent = 'Toque de novo para apagar'; setTimeout(() => { if (b.isConnected) { delete b.dataset.certeza; b.textContent = 'Apagar tudo deste aparelho'; } }, 4000); } }
});
document.addEventListener('submit', ev => { if (ev.target.matches('[data-form-entra]')) ev.preventDefault(); });
/* Calendário: abre ao tocar na data e vai ao dia com registro mais próximo, para trás. */
document.addEventListener('click', ev => { const i = ev.target.closest('.data') && $('[data-calendario]'); if (i) try { i.showPicker(); } catch { } });
document.addEventListener('change', ev => { if (ev.target.id !== 'email') return; const v = ev.target.value.trim(); if (v) cofre.poe('email', v); else cofre.tira('email'); brinde(v ? 'E-mail salvo' : 'E-mail removido'); });
document.addEventListener('change', ev => { if (!ev.target.matches('[data-calendario]') || !ev.target.value) return; const v = ev.target.value, l = dias(), ate = l.filter(d => d <= v); aba('noite', { dia: ate[ate.length - 1] || l[0] }); });
$('#f-cochilo').addEventListener('submit', ev => {
  ev.preventDefault(); const dia = $('#c-dia').value, h = x => { const [p, q] = $(x).value.split(':').map(Number); return inicioDoDia(dia) + p * HORA + q * MIN; }, a = h('#c-de'); let b = h('#c-ate'); if (b <= a) b += 24 * HORA; const er = t => { $('#c-erro').textContent = t; $('#c-erro').hidden = false; };
  if (b - a > 6 * HORA) return er('Um cochilo vai até 6 horas. Confira os horários.'); if (b > Date.now()) return er('Esse horário ainda não passou.'); if (todas().some(s => s.a < b && s.b > a)) return er('Já existe sono registrado nesse horário.');
  E.manuais = [...E.manuais, { id: 'm' + Date.now(), a, b }]; cofre.poe('manuais', E.manuais); limpaCalculo(); $('#novo-cochilo').close(); brinde('Cochilo adicionado'); E.aba = 'cochilos'; pinta();
});

(async () => {
  try { await Promise.race([Promise.all(['500 13px', '600 13px', '700 14px'].map(f => document.fonts.load('condensed ' + f + ' Mona'))), new Promise(r => setTimeout(r, 1500))]); } catch { }
  if (DEMO) { await carregaExemplo(); return pinta(); }
  const r = conexao.recebe(); onde = cofre.le('onde'); cofre.tira('onde'); if (r === 'ok' && onde && Date.now() - onde.quando < 2 * MIN) { E.aba = onde.aba; E.dia = onde.dia; }
  const ligado = cofre.le('ligado', false);
  if (ligado) {
    if (!conexao.token() && r === null && navigator.onLine && Date.now() - cofre.le('renovou', 0) >= 2 * MIN) return venceu();
    leitor = criaLeitor({ buscar: (u, o) => fetch(u, o), token: () => conexao.token() }); E.vivo = true; E.sessoes = await arquivo.le('sessoes') || []; diarios = await arquivo.le('diarios'); const l = diasComNoite(); E.dia = E.dia || l[l.length - 1] || null;
    if (E.sessoes.length) await pinta(); else $('#tela').innerHTML = '<div class="espera">Lendo as suas noites no Google Health</div>';
    if (!conexao.token()) { E.pedeLogin = true; E.erro = navigator.onLine ? ERROS_LOGIN.padrao : 'Sem internet. Estas são as últimas noites guardadas no aparelho.'; topo(); if (!E.sessoes.length) pinta(); } else await atualiza(E.sessoes.length > 0);
  } else { if (r) E.erro = ERROS_LOGIN[r] || `O Google respondeu: ${r}.`; await carregaExemplo(); pinta(); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !E.vivo || Date.now() - E.atualizado < 30 * MIN) return; if (conexao.token()) atualiza(true); else if (navigator.onLine) venceu(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})().catch(e => { console.error(e); $('#tela').innerHTML = '<div class="topo-aba"><h1>Não deu para abrir</h1><p>Recarregue a página.</p></div>'; });
