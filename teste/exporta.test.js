process.env.TZ = 'America/Sao_Paulo';
const { test } = require('node:test'), assert = require('node:assert/strict');
const A = require('../src/analise.js'); Object.assign(globalThis, A); const X = require('../src/texto.js'); const { criaExemplo } = require('../src/exemplo.js'), { criaLeitor } = require('../src/api.js');
const agora = new Date(2026, 11, 17, 15, 50).getTime();
async function dias(n, oxigenio) {
  const ex = criaExemplo({ oxigenio, agora }), L = criaLeitor({ buscar: ex.buscar }), ss = cola(await L.sessoes(somaDias(ex.hoje, -31), somaDias(ex.hoje, 1))), diarios = await L.diarios(somaDias(ex.hoje, -31)), Ms = [];
  for (let i = n - 1; i >= 0; i--) { const dia = somaDias(ex.hoje, -i), D = separaDia(dia, ss); if (!D.blocos.length) continue; const dados = await L.sinais(D.blocos[0].a - 45 * MIN, D.blocos.at(-1).b + 70 * MIN), cochilos = []; for (const s of D.cochilos) { const d = await L.sinais(s.a - 30 * MIN, s.b + 70 * MIN); cochilos.push({ s, dados: d, N: analisa([s], d) }); } Ms.push({ dia, D, dados, N: analisa(D.blocos, dados), cochilos }); }
  return { Ms, diarios };
}
test('uma noite sai completa, com batimentos minuto a minuto', async () => {
  const { Ms, diarios } = await dias(1, false), t = X.textoExporta(Ms, { limites: PADRAO, diarios, agora }); require('node:fs').writeFileSync('/tmp/exporta-1.txt', t);
  for (const r of [/Noite de 17\/12\/2026, quinta/, /Sono: 5h37 em 2 blocos \(23:41 a 02:38, 03:52 a 06:47\)/, /Despertares: 4, com pico: 3\./, /1\) 01:19\. Saindo do REM/, /Despertares curtos com pico: 2/, /Ondas repetidas nos batimentos: 14/, /Cochilo: 10:05 a 10:52, 47 min/, /Linha das fases: 23:41 leve/, /média de cada minuto/, /^01:10 \| /m, /não mede esse dado no Brasil/]) assert.match(t, r);
  assert.ok(!/undefined|NaN|Infinity|null|[—–;]|você/.test(t), t.match(/.*(undefined|NaN|Infinity|null|[—–;]|você).*/)); assert.equal(X.nomeExporta(Ms), 'Sono 2026-12-17.txt');
});
test('várias noites saem em blocos de 5 minutos e cabem numa conversa', async () => {
  const { Ms, diarios } = await dias(14, true), t = X.textoExporta(Ms, { limites: PADRAO, diarios, agora }); require('node:fs').writeFileSync('/tmp/exporta-14.txt', t);
  assert.match(t, /14 dias, de 04\/12\/2026 a 17\/12\/2026/); assert.match(t, /média de cada 5 minutos/); assert.equal((t.match(/^## /gm) || []).length, 14); assert.ok(!/undefined|NaN|Infinity|[—–;]/.test(t)); assert.ok(t.length < 60000, 'tamanho ' + t.length); assert.match(t, /Oxigenação: média/);
});
test('linhas de batimentos: média, máximo destacado e falta de leitura', () => {
  const t0 = new Date(2026, 11, 17, 1, 0).getTime(), p = []; for (let i = 0; i < 12 * 10; i++) { const m = Math.floor(i / 12); if (m === 4) continue; p.push([t0 + i * 5000, m === 2 && i % 12 === 0 ? 90 : 60]); }
  assert.deepEqual(X.linhasBatimentos(serie(p), t0, t0 + 10 * MIN, MIN, 10), ['01:00 | 60 60 63(90) 60 - 60 60 60 60 60']);
});
test('dia sem noite e sem leitura não quebra', () => {
  const s = { id: 'm', a: agora - 5 * HORA, b: agora - 4.4 * HORA, segs: [{ k: 'asleep', a: agora - 5 * HORA, b: agora - 4.4 * HORA }], curtos: [], manual: true }, vazio = { fc: VAZIA, sp: VAZIA, vfc: VAZIA };
  const t = X.textoExporta([{ dia: '2026-12-17', D: { blocos: [], cochilos: [s] }, N: null, dados: null, cochilos: [{ s, dados: vazio, N: analisa([s], vazio) }] }], { limites: PADRAO, diarios: null, agora });
  assert.match(t, /Sem noite registrada\./); assert.match(t, /adicionado à mão/); assert.match(t, /faltou leitura de batimentos/); assert.ok(!/undefined|NaN/.test(t));
});
