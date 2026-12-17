process.env.TZ = 'America/Sao_Paulo';
const { test } = require('node:test'), assert = require('node:assert/strict');
const A = require('../src/analise.js'); Object.assign(globalThis, A);
const { criaExemplo } = require('../src/exemplo.js'), { criaLeitor, ErroLogin } = require('../src/api.js');
const T0 = new Date(2026, 11, 17, 0, 0).getTime();
const sono = (a, b, fases, extra = {}) => lerSessao({ dataPointName: extra.id || 'x' + a, dataSource: { platform: extra.fonte || 'FITBIT' }, sleep: { interval: { startTime: new Date(a).toISOString(), endTime: new Date(b).toISOString() }, stages: fases.map(([k, x, y]) => ({ type: k, startTime: new Date(x).toISOString(), endTime: new Date(y).toISOString() })), shortAwakenings: extra.curtos || [], metadata: extra.meta || {} } });
const batidas = (a, b, f, passo = 5000) => { const p = []; for (let t = a; t <= b; t += passo) p.push([t, Math.round(f(t))]); return serie(p); };
let sem = 7; const acaso = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647; };

test('lê sessão, preenche buracos e junta fases iguais', () => {
  const s = sono(T0, T0 + 60 * MIN, [['LIGHT', T0, T0 + 10 * MIN], ['LIGHT', T0 + 10 * MIN, T0 + 20 * MIN], ['DEEP', T0 + 25 * MIN, T0 + 60 * MIN]]);
  assert.deepEqual(s.segs.map(x => [x.k, (x.a - T0) / MIN, (x.b - T0) / MIN]), [['light', 0, 20], ['asleep', 20, 25], ['deep', 25, 60]]);
  assert.equal(lerSessao({ sleep: {} }), null);
});
test('sessão sem fases vira dormindo do início ao fim', () => {
  const s = sono(T0, T0 + 40 * MIN, []);
  assert.deepEqual(s.segs.map(x => [x.k, x.a, x.b]), [['asleep', T0, T0 + 40 * MIN]]); assert.equal(s.temFases, false);
});
test('noite em dois blocos e cochilo da manhã ficam no mesmo dia', () => {
  const l = [sono(T0 - 20 * MIN, T0 + 150 * MIN, [], { id: 'b1' }), sono(T0 + 230 * MIN, T0 + 400 * MIN, [], { id: 'b2' }), sono(T0 + 605 * MIN, T0 + 650 * MIN, [], { id: 'c' }), sono(T0 + 21.5 * HORA, T0 + 23 * HORA, [], { id: 'amanha' })];
  const d = separaDia('2026-12-17', l);
  assert.deepEqual([d.blocos.map(s => s.id), d.cochilos.map(s => s.id)], [['b1', 'b2'], ['c']]);
  assert.equal(diaDaSessao(l[3]), '2026-12-18');
  assert.deepEqual(separaDia('2026-12-17', l, { b2: 'cochilo' }).cochilos.map(s => s.id), ['b2', 'c']);
});
test('sono longo da manhã conta como noite, e bloco colado entra junto', () => {
  const l = [sono(T0 + 7 * HORA, T0 + 11 * HORA, [], { id: 'p' }), sono(T0 + 12 * HORA, T0 + 12.7 * HORA, [], { id: 'q' }), sono(T0 + 16 * HORA, T0 + 16.5 * HORA, [], { id: 'r' })];
  const d = separaDia('2026-12-17', l); assert.deepEqual([d.blocos.map(s => s.id), d.cochilos.map(s => s.id)], [['p', 'q'], ['r']]);
});
test('a mesma noite em dois aparelhos aparece uma vez só', () => {
  const l = semRepetidas([sono(T0, T0 + 400 * MIN, [], { id: 'zepp', fonte: 'HEALTH_CONNECT' }), sono(T0 + 5 * MIN, T0 + 390 * MIN, [['LIGHT', T0 + 5 * MIN, T0 + 390 * MIN]], { id: 'fit' })]);
  assert.deepEqual(l.map(s => s.id), ['fit']);
});
test('pico ao acordar: base, subida e antecedência', () => {
  const t = T0 + 120 * MIN, s = sono(T0, t, [['REM', T0, t]]);
  const fc = batidas(T0 - HORA, t + HORA, x => 58 + acaso() + (x > t - 60000 ? 30 * Math.min(1, (x - t + 60000) / 50000) * (x < t + 90000 ? 1 : Math.exp(-(x - t - 90000) / 200000)) : 0));
  const e = analisa([s], { fc }).eventos; assert.equal(e.length, 1);
  assert.ok(Math.abs(e[0].fc.delta - 30) < 2.5, 'delta ' + e[0].fc.delta); assert.ok(e[0].fc.antes > 30 && e[0].fc.antes < 70, 'antes ' + e[0].fc.antes); assert.equal(e[0].fc.quando, 'antes');
  assert.equal(e[0].pico, true); assert.equal(e[0].de, 'rem'); assert.equal(e[0].tipo, 'final');
});
test('acordar sem subida não vira pico, e falta de leitura não inventa número', () => {
  const t = T0 + 120 * MIN, s = sono(T0, t, [['LIGHT', T0, t]]);
  assert.equal(analisa([s], { fc: batidas(T0 - HORA, t + HORA, () => 58 + 2 * acaso()) }).eventos[0].pico, false);
  const vazio = analisa([s], {}); assert.equal(vazio.eventos[0].fc.ok, false); assert.equal(vazio.ondas.porHora, null); assert.equal(vazio.ox, null); assert.equal(vazio.fcMedia, null);
});
test('queda de oxigênio: acha a queda e ignora oscilação pequena', () => {
  const s = sono(T0, T0 + 240 * MIN, [['LIGHT', T0, T0 + 240 * MIN]]), p = [];
  for (let m = 0; m < 240; m++) p.push([T0 + m * MIN, 95.5 + (m % 3) * 0.4 - (m >= 100 && m <= 102 ? 5 : 0)]);
  const ox = analisa([s], { sp: serie(p), fc: batidas(T0, T0 + 240 * MIN, x => x > T0 + 101 * MIN && x < T0 + 104 * MIN ? 72 : 57) }).ox;
  assert.equal(ox.quedas.length, 1); assert.ok(ox.quedas[0].queda > 4 && ox.quedas[0].queda < 6.5); assert.ok(ox.quedas[0].subiu >= 8); assert.ok(ox.min < 92);
});
test('ondas: acha ciclos de 50 s e quase nada em batimento comum', () => {
  const s = sono(T0, T0 + 120 * MIN, [['LIGHT', T0, T0 + 120 * MIN]]); let v = 0;
  const comum = x => { v = v * 0.97 + (acaso() - 0.5) * 1.1; return 57 + v + (acaso() - 0.5) * 1.6; };
  const ciclo = x => comum(x) + (x > T0 + 40 * MIN && x < T0 + 70 * MIN ? 4.5 * Math.sin((x - T0) / 50000 * 2 * Math.PI) : 0);
  const com = analisa([s], { fc: batidas(T0, T0 + 120 * MIN, ciclo) }).ondas, semo = analisa([s], { fc: batidas(T0, T0 + 120 * MIN, comum) }).ondas;
  assert.ok(com.total >= 25 && com.total <= 40, 'com ' + com.total); assert.ok(semo.total <= 4, 'sem ' + semo.total);
  assert.ok(com.grupos[0].a > T0 + 38 * MIN && com.grupos[com.grupos.length - 1].b < T0 + 72 * MIN);
});
test('leitor da API: páginas, números em texto, NaN, uma fonte só e erros', async () => {
  const q = t => ({ physicalTime: new Date(t).toISOString() });
  let n = 0; const resp = (status, corpo) => ({ ok: status < 400, status, headers: { get: () => null }, json: async () => corpo });
  const L = criaLeitor({ espera: async () => { }, token: () => 'abc', buscar: async (u, o) => {
    assert.equal(o.headers.Authorization, 'Bearer abc'); n++;
    if (u.includes('/oxygen') || u.includes('/heart-rate-var')) return resp(403, { error: { message: 'x' } });
    if (n === 1) return resp(503, {});
    if (!u.includes('pageToken')) return resp(200, { nextPageToken: 'b', dataPoints: Array.from({ length: 12 }, (_, i) => ({ dataSource: { platform: 'FITBIT' }, heartRate: { sampleTime: q(T0 + (30 - i) * 5000), beatsPerMinute: i === 3 ? 'NaN' : String(60 + i) } })) });
    return resp(200, { dataPoints: [{ dataSource: { platform: 'HEALTH_CONNECT' }, heartRate: { sampleTime: q(T0), beatsPerMinute: '150' } }] });
  } });
  const s = await L.sinais(T0, T0 + HORA); assert.equal(s.fc.t.length, 11); assert.ok(Math.max(...s.fc.v) < 100); assert.ok(s.fc.t[0] < s.fc.t[10]); assert.equal(s.sp.t.length, 0);
  await assert.rejects(criaLeitor({ buscar: async () => resp(401, {}) }).sessoes('2026-12-01', '2026-12-18'), ErroLogin);
  await assert.rejects(criaLeitor({ buscar: async () => resp(400, { error: { details: [{ reason: 'ACCOUNT_NOT_LINKED' }] } }) }).sessoes('a', 'b'), { codigo: 'CONTA' });
  await assert.rejects(criaLeitor({ buscar: async () => resp(403, { error: { details: [{ reason: 'SERVICE_DISABLED' }] } }) }).sessoes('a', 'b'), { codigo: 'DESLIGADA' });
});
test('exemplo: 30 noites passam pela análise sem erro e sem número impossível', async () => {
  for (const oxigenio of [false, true]) {
    const ex = criaExemplo({ oxigenio, agora: T0 + 13 * HORA }), L = criaLeitor({ buscar: ex.buscar }), ss = await L.sessoes(somaDias(ex.hoje, -31), somaDias(ex.hoje, 1));
    let noites = 0, cochilos = 0;
    for (let d = 0; d < 30; d++) {
      const D = separaDia(somaDias(ex.hoje, -d), ss); if (!D.blocos.length) continue; noites++; cochilos += D.cochilos.length;
      const x = await L.sinais(D.blocos[0].a - 45 * MIN, D.blocos.at(-1).b + 70 * MIN), N = analisa(D.blocos, x);
      assert.ok(N.dormido > 1.5 * HORA && N.dormido < 10 * HORA, D.dia + ' ' + N.dormido / HORA); assert.equal(!!N.ox, oxigenio);
      for (const e of N.eventos) { assert.ok(e.fc.ok); assert.ok(e.fc.delta > -10 && e.fc.delta < 60); assert.ok(e.de); }
    }
    assert.ok(noites >= 28, 'noites ' + noites); assert.ok(cochilos >= 6, 'cochilos ' + cochilos);
  }
});
test('leitura de um por minuto ainda dá pico, mas não procura ondas', () => {
  const t = T0 + 120 * MIN, s = sono(T0, t, [['REM', T0, t]]), fc = batidas(T0 - HORA, t + HORA, x => x > t - MIN && x < t + 5 * MIN ? 88 : 58, MIN), N = analisa([s], { fc });
  assert.equal(N.eventos[0].pico, true); assert.equal(N.ondas.porHora, null);
});
test('despertar curto com pico fica fora da contagem principal', () => {
  const c = T0 + 60 * MIN, t = T0 + 180 * MIN, w = { type: 'AWAKE', startTime: new Date(c).toISOString(), endTime: new Date(c + MIN).toISOString() }, w2 = { ...w, startTime: new Date(T0 + 100 * MIN).toISOString(), endTime: new Date(T0 + 101 * MIN).toISOString() };
  const s = sono(T0, t, [['LIGHT', T0, t]], { curtos: [w, w2] }), N = analisa([s], { fc: batidas(T0 - HORA, t + HORA, x => Math.abs(x - c) < MIN ? 82 : 58) });
  assert.equal(N.eventos.length, 1); assert.deepEqual(N.curtos.map(e => [e.id, e.t]), [['c1', c]]);
});
test('subida no mesmo minuto conta como pico, e subida depois não conta', () => {
  const t = T0 + 120 * MIN, s = sono(T0, t, [['DEEP', T0, t]]), caso = atraso => analisa([s], { fc: batidas(T0 - HORA, t + HORA, x => 57 + (acaso() - .5) + (x >= t + atraso * 1000 ? 26 : 0)) }).eventos[0];
  const j = caso(45), d = caso(80); assert.deepEqual([j.fc.quando, j.pico], ['junto', true]); assert.deepEqual([d.fc.quando, d.pico], ['depois', false]); assert.ok(d.fc.noAto < 4, 'no ato ' + d.fc.noAto); assert.ok(d.fc.delta > 24);
});
test('registros partidos com 1 minuto de intervalo viram um sono só', () => {
  const l = cola([sono(T0, T0 + 23 * MIN, [], { id: 'a' }), sono(T0 + 24 * MIN, T0 + 104 * MIN, [], { id: 'b' }), sono(T0 + 150 * MIN, T0 + 170 * MIN, [], { id: 'c' })]);
  assert.deepEqual(l.map(s => [s.id, (s.b - s.a) / MIN]), [['a', 104], ['c', 20]]); assert.equal(l[0].segs.filter(x => x.k === 'awake').length, 1); assert.equal(cola(l).length, 2);
});
test('horário de dormir ignora o tempo acordado no começo do registro', () => {
  const s = sono(T0, T0 + 60 * MIN, [['AWAKE', T0, T0 + 13 * MIN], ['LIGHT', T0 + 13 * MIN, T0 + 58 * MIN], ['AWAKE', T0 + 58 * MIN, T0 + 60 * MIN]]), N = analisa([s], {});
  assert.deepEqual([(N.dormiuEm - T0) / MIN, (N.acordouEm - T0) / MIN, N.eventos.length, (N.eventos[0].t - T0) / MIN], [13, 58, 1, 58]);
});
