/* Textos: formatos, frases sobre cada despertar e a exportação das noites. Sem dependência de tela. */
const relogio = (t, seg) => { const d = new Date(t); return dois(d.getHours()) + ':' + dois(d.getMinutes()) + (seg ? ':' + dois(d.getSeconds()) : ''); };
const inteiro = v => Math.round(v);
const virgula = (v, casas = 1) => v.toFixed(casas).replace('.', ',').replace('-', '−');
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
function fraseOrigem(e, cochilo) {
  const p = []; if (DE_ONDE[e.de]) p.push(DE_ONDE[e.de]);
  if (e.tipo === 'final') p.push(cochilo ? 'fim do cochilo' : 'despertar final'); else if (e.tipo === 'curto') p.push('despertar curto'); else if (e.dur) p.push((e.tipo === 'entre' ? 'ficou ' : '') + duracao(e.dur) + ' acordado');
  return maiuscula(p.join(', '));
}
const tempoCurto = s => { s = Math.abs(s); return s < 100 ? Math.round(s / 5) * 5 + ' segundos' : plural(Math.round(s / 60), 'minuto', 'minutos'); };
function frasePico(e) {
  if (!e.fc.ok) return 'Faltou leitura de batimentos neste momento.'; const f = e.fc, de = `De ${inteiro(f.base)} para ${inteiro(f.pico)} bpm`;
  let t = f.quando === 'depois' ? `${de}, mas a subida só veio cerca de ${tempoCurto(f.antes)} depois de acordar.` : f.quando === 'antes' ? `${de}. A subida começou cerca de ${tempoCurto(f.antes)} antes de acordar.` : f.quando === 'junto' ? `${de}. A subida começou no mesmo minuto do despertar.` : f.delta < 3 ? `Batimentos parados em ${inteiro(f.base)} bpm.` : `${de}.`;
  if (e.pico) { if (f.alto !== null) t += f.alto < 1 ? ' Baixou em menos de 1 minuto.' : ` Ficou alto por ${plural(Math.round(f.alto), 'minuto', 'minutos')}.`; else if (f.visto >= 10) t += ` Continuou alto por pelo menos ${Math.round(f.visto)} minutos.`; }
  if (e.queda && e.ox) t += ` A oxigenação caiu logo antes, até ${virgula(e.ox.v)}%.`; return t;
}

/* ---------- exportação ----------
   As noites em texto puro, para colar ou anexar numa conversa. Quem lê não tem o app por perto, então o texto explica os próprios termos. */
const dataNum = dia => dia.split('-').reverse().join('/');
const FASE_TXT = { deep: 'profundo', rem: 'REM', light: 'leve', asleep: 'dormindo, sem fase', restless: 'inquieto', awake: 'acordado' };

/* Batimentos em linhas de texto: média de cada passo, com o máximo entre parênteses quando ele se afasta da média. */
function linhasBatimentos(fc, a, b, passo, porLinha) {
  const ini = Math.floor(a / (passo * porLinha)) * passo * porLinha, out = []; let i = indice(fc.t, ini);
  for (let l = ini; l < b; l += passo * porLinha) {
    const v = []; let tem = false;
    for (let k = 0; k < porLinha; k++) {
      const fim = l + (k + 1) * passo; let s = 0, n = 0, m = -Infinity;
      for (; i < fc.t.length && fc.t[i] < fim; i++) { s += fc.v[i]; n++; if (fc.v[i] > m) m = fc.v[i]; }
      if (!n) { v.push('-'); continue; } tem = true; const md = Math.round(s / n); v.push(m - md >= 6 ? `${md}(${Math.round(m)})` : String(md));
    }
    if (tem) out.push(relogio(l) + ' | ' + v.join(' '));
  }
  return out;
}
function linhaFases(segs) {
  return segs.map(s => relogio(s.a) + ' ' + (s.vao ? 'fora do registro, acordado' : FASE_TXT[s.k])).join(', ') + `, fim às ${relogio(segs[segs.length - 1].b)}`;
}
function exportaDia(M, { limites, diarios, passo }) {
  const { N, D, cochilos, dia } = M, d = diarios || {}, dt = dataDe(dia), l = [], bat = [], nome = passo === MIN ? 'minuto' : passo / MIN + ' minutos', porLinha = passo === MIN ? 10 : 12;
  l.push(`## ${N ? 'Noite de' : 'Dia'} ${dataNum(dia)}, ${SEMANA[dt.getDay()]}`);
  if (N) {
    const f = N.fases, fora = N.segs.filter(s => s.vao).reduce((q, s) => q + s.b - s.a, 0);
    l.push(`Sono: ${duracao(N.dormido)} em ${plural(D.blocos.length, 'bloco', 'blocos')} (${D.blocos.map(b => relogio(b.a) + ' a ' + relogio(b.b)).join(', ')}). Pegou no sono às ${relogio(N.dormiuEm)}, acordou de vez às ${relogio(N.acordouEm)}.`);
    l.push('Fases: ' + ['deep', 'rem', 'light', 'asleep', 'restless', 'awake'].filter(k => f[k]).map(k => `${FASE_TXT[k]} ${duracao(f[k])}${DORMINDO[k] ? ` (${Math.round(f[k] / f.dormido * 100)}%)` : ''}`).join(', ') + (fora ? `, sendo ${duracao(fora)} entre os blocos` : '') + '.');
    const s = []; if (N.fcMedia) s.push(`batimentos dormindo: média ${inteiro(N.fcMedia)}, menor ${inteiro(N.fcMenor.v)} às ${relogio(N.fcMenor.t)}`); else s.push('sem leitura de batimentos');
    const r = (d.repouso || {})[dia], q = (d.respiracao || {})[dia], p = (d.pele || {})[dia]; if (r) s.push(`em repouso: ${inteiro(r)} bpm`); if (N.vfcMedia) s.push(`variabilidade: ${inteiro(N.vfcMedia)} ms`); if (q) s.push(`respirações por minuto: ${virgula(q)}`); if (Number.isFinite(p)) s.push(`temperatura da pele: ${p >= 0 ? '+' : ''}${virgula(p)} °C sobre o normal`);
    l.push(s.map(maiuscula).join('. ') + '.');
    l.push(`Despertares: ${N.eventos.length}, com pico: ${N.comPico}.`, ...N.eventos.map(e => `${e.n}) ${relogio(e.t)}. ${fraseOrigem(e)}. ${frasePico(e)}`));
    if (N.curtos.length) l.push(`Despertares curtos com pico: ${N.curtos.length} (${N.curtos.map(e => `${relogio(e.t)} ${sinal(e.fc.delta)} bpm`).join(', ')}).`);
    if (N.ondas.porHora !== null) l.push(`Ondas repetidas nos batimentos: ${N.ondas.total ? `${N.ondas.total} no total, ${virgula(N.ondas.porHora)} por hora de sono (${N.ondas.grupos.map(g => relogio(g.a) + ' a ' + relogio(g.b)).join(', ')})` : 'nenhuma'}.`);
    const od = (d.oxDia || {})[dia]; if (N.ox) l.push(`Oxigenação: média ${virgula(N.ox.media)}%, mínima ${virgula(N.ox.min)}% às ${relogio(N.ox.minEm)}, ${plural(N.ox.quedas.length, 'queda', 'quedas')} de ${limites.queda} pontos ou mais${N.ox.quedas.length ? ' (' + N.ox.quedas.map(x => `${relogio(x.em)} até ${virgula(x.min)}%`).join(', ') + ')' : ''}.`); else if (od) l.push(`Oxigenação do dia: média ${virgula(od.media)}%${od.min && od.max ? `, faixa de ${inteiro(od.min)}% a ${inteiro(od.max)}%` : ''}.`);
    l.push('Linha das fases: ' + linhaFases(N.segs) + '.'); bat.push(...linhasBatimentos(M.dados.fc, N.ini - 20 * MIN, N.fim + 30 * MIN, passo, porLinha));
  } else l.push('Sem noite registrada.');
  if (bat.length) l.push(`Batimentos, média de cada ${nome}:`, ...bat);
  for (const c of cochilos) {
    const e = c.N.eventos[c.N.eventos.length - 1]; l.push(`Cochilo: ${relogio(c.s.a)} a ${relogio(c.s.b)}, ${duracao(c.s.b - c.s.a)}${c.s.manual ? ' (adicionado à mão)' : ''}. ${c.N.segs.length > 1 ? 'Fases: ' + linhaFases(c.N.segs) + '. ' : ''}Ao acordar: ${frasePico(e).replace(/^./, x => x.toLowerCase())}`);
    const b = linhasBatimentos(c.dados.fc, c.s.a - 10 * MIN, c.s.b + 20 * MIN, passo, porLinha); if (b.length) l.push(`Batimentos do cochilo, média de cada ${nome}:`, ...b);
  }
  return l;
}
function textoExporta(Ms, { limites, diarios, agora = Date.now(), exemplo = false }) {
  const n = Ms.length, ox = Ms.some(M => M.N && M.N.ox || ((diarios || {}).oxDia || {})[M.dia]), passo = n <= 3 ? MIN : 5 * MIN;
  const l = [`# Meu sono, exportado do app Linha da noite em ${dataNum(diaLocal(agora))} às ${relogio(agora)}${exemplo ? ' (DADOS DE EXEMPLO)' : ''}`, `Pulseira Fitbit Air, dados do Google Health. ${n === 1 ? 'Um dia, ' + dataNum(Ms[0].dia) : `${n} dias, de ${dataNum(Ms[0].dia)} a ${dataNum(Ms[n - 1].dia)}`}.`, '', 'Como ler:',
    '- Horários locais. A noite pertence ao dia em que acordei.',
    '- A pulseira marca fases e despertares por minuto cheio, e eles são estimativas.',
    `- Pico ao acordar: os batimentos sobem ${limites.pico} bpm ou mais sobre a mediana dos últimos 10 minutos dormindo, e a subida começa antes de acordar ou no mesmo minuto. Subida que vem depois aparece como sem pico.`,
    '- Despertar curto: até 3 minutos. Só entram os que vieram com pico.',
    '- Ondas repetidas nos batimentos: ciclos de 25 a 130 segundos, em sequência de 4 ou mais, pelo método de Hayano (PLoS One, 2020), que nunca foi testado na Fitbit. Servem para comparar noites. Não confirmam nem descartam apneia.',
    `- Nas linhas de batimentos, o número entre parênteses é o máximo, quando passa 6 bpm ou mais da média. Traço é falta de leitura. Cada linha cobre ${passo === MIN ? '10 minutos' : '1 hora'}.`];
  if (!ox) l.push('- Sem oxigenação: segundo o Google, a Fitbit Air não mede esse dado no Brasil.');
  for (const M of Ms) l.push('', ...exportaDia(M, { limites, diarios, passo })); return l.join('\n') + '\n';
}
const nomeExporta = Ms => `Sono ${Ms[0].dia}${Ms.length > 1 ? ' a ' + Ms[Ms.length - 1].dia : ''}.txt`;
if (typeof module !== 'undefined') { Object.assign(globalThis, require('./analise.js')); module.exports = { relogio, duracao, dataNum, linhasBatimentos, textoExporta, nomeExporta, frasePico, fraseOrigem }; }
