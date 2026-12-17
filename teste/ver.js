process.env.TZ = process.env.TZ || 'America/Sao_Paulo';
Object.assign(globalThis, require('../src/analise.js')); const { criaExemplo } = require('../src/exemplo.js'); const { criaLeitor } = require('../src/api.js');
(async () => {
  const ex = criaExemplo({ oxigenio: true, agora: new Date(2026, 11, 17, 13, 11).getTime() }), L = criaLeitor({ buscar: ex.buscar });
  const ss = await L.sessoes(somaDias(ex.hoje, -30), somaDias(ex.hoje, 1)); console.log('sessoes', ss.length);
  const h = t => { const d = new Date(t); return dois(d.getHours()) + ':' + dois(d.getMinutes()); };
  for (let d = 0; d < 6; d++) {
    const dia = somaDias(ex.hoje, -d), D = separaDia(dia, ss); if (!D.blocos.length) { console.log(dia, 'sem noite'); continue; }
    const a = D.blocos[0].a - 45 * MIN, b = D.blocos[D.blocos.length - 1].b + 70 * MIN, t0 = Date.now();
    const s = await L.sinais(a, b), N = analisa(D.blocos, s);
    console.log(dia, 'blocos', D.blocos.map(x => h(x.a) + '-' + h(x.b)).join(' '), 'dormido', (N.dormido / HORA).toFixed(2), 'fc', N.fcMedia.toFixed(1), N.fcMenor.v.toFixed(1), 'leitura', N.leituraFc.toFixed(2), 'n', s.fc.t.length, Date.now() - t0 + 'ms');
    for (const e of N.eventos) console.log('   ', e.n, h(e.t), e.tipo, 'de', e.de, e.deMin.toFixed(0) + 'min', 'dur', e.dur && (e.dur / MIN).toFixed(0), e.fc.ok ? `${e.fc.base.toFixed(0)}->${e.fc.pico.toFixed(0)} (+${e.fc.delta.toFixed(1)}) antes ${e.fc.antes && e.fc.antes.toFixed(0)}s alto ${e.fc.alto && e.fc.alto.toFixed(1)}/${e.fc.visto.toFixed(0)}` : 'sem fc', e.pico ? 'PICO' : '', e.queda ? 'QUEDA' : '');
    if (N.ox) console.log('    ox', N.ox.media.toFixed(1), N.ox.min.toFixed(1), h(N.ox.minEm), 'quedas', N.ox.quedas.map(q => h(q.em) + ' ' + q.queda.toFixed(1) + (q.subiu ? ' subiu ' + q.subiu.toFixed(0) : '') + (q.acordou ? ' acordou' : '')).join(' | '), N.ox.porHora.toFixed(2));
    console.log('    ondas', N.ondas.total, N.ondas.porHora && N.ondas.porHora.toFixed(1), N.ondas.grupos.map(g => h(g.a) + '-' + h(g.b) + ' n' + g.n).join(' | '));
    for (const c of D.cochilos) { const s2 = await L.sinais(c.a - 30 * MIN, c.b + 70 * MIN), C = analisa([c], s2), e = C.eventos[C.eventos.length - 1]; console.log('    cochilo', h(c.a) + '-' + h(c.b), e.fc.ok ? `+${e.fc.delta.toFixed(0)} antes ${e.fc.antes && e.fc.antes.toFixed(0)}s alto ${e.fc.alto && e.fc.alto.toFixed(1)}/${e.fc.visto.toFixed(0)}` : 'sem fc'); }
  }
  console.log(await L.diarios(somaDias(ex.hoje, -2)));
})();
