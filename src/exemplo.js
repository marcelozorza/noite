/* Dados de exemplo. Responde no mesmo formato da API do Google Health, para o app percorrer o mesmo caminho dos dados reais. */
function criaExemplo({ oxigenio = false, agora = Date.now() } = {}) {
  const sorteio = semente => () => { semente |= 0; semente = semente + 0x6D2B79F5 | 0; let t = Math.imul(semente ^ semente >>> 15, 1 | semente); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const hoje = new Date(agora).getHours() >= 12 ? diaLocal(agora) : somaDias(diaLocal(agora), -1);
  const hm = (dia, txt) => { const [h, m] = txt.split(':').map(Number); return inicioDoDia(h >= 20 ? somaDias(dia, -1) : dia) + h * HORA + m * MIN; };
  const iso = t => new Date(t).toISOString().replace('.000Z', 'Z'), fuso = t => (-new Date(t).getTimezoneOffset() * 60) + 's';

  /* s: lista "hora fase"; subida: [amplitude em bpm, segundos antes de acordar, minutos para voltar] */
  const modelo = [
    { dia: hoje, blocos: [
      { de: '23:41', ate: '02:38', s: '23:41 light,23:58 deep,00:41 light,01:02 rem,01:19 awake,01:27 light,01:52 deep,02:09 light,02:20 rem', fim: [35, 75, 13] },
      { de: '03:52', ate: '06:47', s: '03:52 light,04:10 deep,04:29 light,05:03 rem,05:26 awake,05:33 light,06:14 rem', fim: [28, 45, 8] }],
      meio: { '01:19': [23, 55, 5], '05:26': [20, -100, 5] }, curto: { '00:50': [21, 20, 2], '04:43': [20, 10, 2] }, onda: ['05:43', '05:55'], queda: [['01:16', 5], ['04:52', 4]],
      cochilo: [{ de: '10:05', ate: '10:52', fim: [25, 40, 7] }] }
  ];
  const r0 = sorteio(20261217);
  const txt = min => { const m = ((min % 1440) + 1440) % 1440; return dois(Math.floor(m / 60)) + ':' + dois(Math.round(m % 60) % 60); };
  for (let d = 1; d < 30; d++) {
    const dia = somaDias(hoje, -d), nBlocos = r0() < 0.18 ? 1 : r0() < 0.75 ? 2 : 3, blocos = [], meio = {};
    let m = -40 + Math.round(r0() * 100);
    for (let b = 0; b < nBlocos; b++) {
      const dur = Math.round((nBlocos === 1 ? 250 : 120) + r0() * 90), ini = m, partes = [];
      let c = 0, k = 'light';
      while (c < dur) {
        const t = k === 'light' ? 14 + r0() * 26 : k === 'deep' ? (b ? 8 : 18) + r0() * 22 : k === 'rem' ? 10 + r0() * 20 : 5 + r0() * 9;
        partes.push(txt(ini + c) + ' ' + k);
        if (k === 'awake') meio[txt(ini + c)] = [Math.round(6 + r0() * 28), Math.round(-20 + r0() * 100), 3 + r0() * 9];
        c = Math.round(c + t);
        k = k === 'light' ? (r0() < (b ? 0.3 : 0.5) ? 'deep' : 'rem') : k === 'deep' ? 'light' : k === 'rem' ? (c > 60 && r0() < 0.3 ? 'awake' : 'light') : 'light';
      }
      if (partes[partes.length - 1].endsWith('awake')) partes.pop();
      const fim = Math.max(ini + dur, ini + 30);
      blocos.push({ de: txt(ini), ate: txt(fim), s: partes.filter(p => { const h = p.slice(0, 5); return ((Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) - ini) % 1440 + 1440) % 1440 < dur - 2; }).join(','), fim: [Math.round(8 + r0() * 28), Math.round(-10 + r0() * 95), 4 + r0() * 11] });
      m = fim + 40 + Math.round(r0() * 60);
      if (m > 420) break;
    }
    const n = { dia, blocos, meio, queda: [] };
    if (r0() < 0.3) { const b = blocos[blocos.length - 1], i = hm(dia, b.de) + 50 * MIN; n.ondaMs = [i, i + (6 + r0() * 9) * MIN]; }
    if (r0() < 0.42) {
      const i = 600 + Math.round(r0() * 360), dur = Math.round(16 + r0() * 62);
      n.cochilo = [{ de: txt(i), ate: txt(i + dur), fim: [Math.max(2, Math.round(dur * 0.42 - 2 + normal(r0) * 5)), Math.round(r0() * 80), 3 + dur / 9] }];
    }
    modelo.push(n);
  }

  const sessoes = [], noites = [];
  for (const n of modelo) {
    const trechos = [], subidas = [], extra = Object.entries(n.curto || {}).map(([h, v]) => ({ t: hm(n.dia, h), v })), N = { dia: n.dia, trechos, subidas };
    const poe = (b, i, cochilo) => {
      const a = hm(n.dia, b.de), z = hm(n.dia, b.ate), fases = [];
      if (!cochilo) {
        const p = b.s.split(',').map(x => { const [h, k] = x.split(' '); return { k, a: hm(n.dia, h) }; });
        p.forEach((x, q) => { x.b = q + 1 < p.length ? p[q + 1].a : z; fases.push(x); });
        for (const x of fases) if (x.k === 'awake' && n.meio && n.meio[txt(horaDecimal(x.a) * 60)]) subidas.push({ t: x.a, v: n.meio[txt(horaDecimal(x.a) * 60)] });
      } else fases.push({ k: 'asleep', a, b: z });
      trechos.push(...fases); subidas.push({ t: z, v: b.fim });
      const T = (x, y, k) => ({ startTime: iso(x), startUtcOffset: fuso(x), endTime: iso(y), endUtcOffset: fuso(y), type: k });
      const longo = Math.max(...n.blocos.map(x => hm(n.dia, x.ate) - hm(n.dia, x.de)));
      sessoes.push({
        dataPointName: 'users/exemplo/dataTypes/sleep/dataPoints/' + n.dia + (cochilo ? '-c' : '-b') + i, dataSource: { platform: 'FITBIT', recordingMethod: 'DERIVED' },
        sleep: {
          interval: { startTime: iso(a), startUtcOffset: fuso(a), endTime: iso(z), endUtcOffset: fuso(z) }, type: cochilo ? 'CLASSIC' : 'STAGES',
          stages: cochilo ? [] : fases.map(f => T(f.a, f.b, f.k.toUpperCase())),
          shortAwakenings: cochilo ? [] : fases.filter((f, q) => f.k === 'light' && f.b - f.a > 20 * MIN && q % 2).map(f => T(f.a + 9 * MIN, f.a + 10 * MIN, 'AWAKE')).concat(extra.filter(e => e.t > a && e.t < z).map(e => T(e.t, e.t + 70 * SEG, 'AWAKE'))),
          metadata: { processed: true, nap: !!cochilo, mainSleep: !cochilo && z - a === longo, stagesStatus: cochilo ? 'REJECTED_NAP' : 'SUCCEEDED' }
        }
      });
    };
    n.blocos.forEach((b, i) => poe(b, i, false)); (n.cochilo || []).forEach((b, i) => poe(b, i, true));
    subidas.push(...extra);
    N.onda = n.onda ? [hm(n.dia, n.onda[0]), hm(n.dia, n.onda[1])] : n.ondaMs || null;
    N.queda = (n.queda || []).map(q => ({ t: hm(n.dia, q[0]), v: q[1] }));
    noites.push(N);
  }

  const feitas = new Map();
  /* 24 h de batimentos, das 20h às 20h, uma leitura a cada 5 s */
  function dia24(dia) {
    if (feitas.has(dia)) return feitas.get(dia);
    const N = noites.find(x => x.dia === dia), ini = inicioDoDia(somaDias(dia, -1)) + 20 * HORA, n = 24 * 720;
    const r = sorteio(Number(dia.replace(/-/g, '')) ^ 0x5bd1e995), bpm = new Float32Array(n), ox = [], vfc = [];
    const alvo = { deep: 54, light: 57, rem: 60, asleep: 58, awake: 67 };
    let nivel = 74, ar = 0, vaga = 0, j = 0;
    for (let i = 0; i < n; i++) {
      const t = ini + i * 5 * SEG; let f = null;
      if (N) { while (j < N.trechos.length && N.trechos[j].b <= t) j++; for (let q = j; q < N.trechos.length && !f; q++) if (t >= N.trechos[q].a && t < N.trechos[q].b) f = N.trechos[q]; }
      const longeDoSono = !N || !N.trechos.some(x => t > x.a - 60 * MIN && t < x.b + 80 * MIN);
      const meta = f ? alvo[f.k] : longeDoSono ? 79 + 6 * Math.sin(t / HORA) : 68;
      nivel += (meta - nivel) * (f ? 0.018 : 0.006); ar = ar * 0.86 + normal(r) * 0.62;
      vaga = vaga * 0.985 + normal(r) * (f && f.k === 'rem' ? 0.52 : 0.16);
      let x = nivel + ar + vaga;
      if (N) {
        for (const s of N.subidas) {
          const [amp, antes, volta] = s.v, u = (t - (s.t - antes * SEG)) / SEG;
          if (u > 0 && u < 3600) x += (amp - (f ? 0 : 4)) * Math.min(1, u / 55) * (u < 95 ? 1 : Math.exp(-(u - 95) / (volta * 30)));
        }
        if (N.onda && t > N.onda[0] && t < N.onda[1]) x += 5.2 * Math.max(-0.5, Math.sin((t - N.onda[0]) / SEG / 52 * 2 * Math.PI));
      }
      bpm[i] = r() < 0.012 ? NaN : Math.round(x);
      if (f && i % 12 === 0) {
        let o = 95.6 + Math.sin(t / HORA * 1.3) * 0.5 + normal(r) * 0.35;
        for (const q of N.queda) { const u = (t - q.t) / MIN; if (u >= -1 && u <= 3) o -= q.v * Math.exp(-((u - 0.5) ** 2) / 1.6); }
        if (r() > 0.08) ox.push([t, Math.round(o * 10) / 10]);
        if (i % 60 === 0) vfc.push([t, Math.round((f.k === 'deep' ? 46 : f.k === 'rem' ? 31 : f.k === 'awake' ? 24 : 38) + normal(r) * 5)]);
      }
    }
    const v = { ini, bpm, ox, vfc }; feitas.set(dia, v); return v;
  }
  const diasEntre = (a, b) => { const out = []; for (let d = diaLocal(a + 4 * HORA); ; d = somaDias(d, 1)) { out.push(d); if (inicioDoDia(d) + 20 * HORA >= b || out.length > 60) break; } return out; };
  const limite = (f, op) => { const m = f.match(new RegExp(op + '\\s*"([^"]+)"')); return m && m[1]; };

  async function buscar(url) {
    const u = new URL(url), tipo = u.pathname.split('/dataTypes/')[1].split('/')[0], f = u.searchParams.get('filter') || '';
    const de = limite(f, '>='), ate = limite(f, '<(?!=)'), ponto = [];
    const amostra = t => ({ physicalTime: iso(t), utcOffset: fuso(t) });
    if (tipo === 'sleep') ponto.push(...sessoes.filter(s => { const d = diaLocal(Date.parse(s.sleep.interval.endTime)); return (!de || d >= de) && (!ate || d < ate); }));
    else if (tipo.startsWith('daily-')) {
      noites.forEach((N, i) => {
        if (de && N.dia < de) return;
        const r = sorteio(i + 77), [year, month, day] = N.dia.split('-').map(Number), date = { year, month, day };
        if (tipo === 'daily-resting-heart-rate') ponto.push({ dailyRestingHeartRate: { date, beatsPerMinute: String(Math.round(58 + normal(r) * 1.5)) } });
        if (tipo === 'daily-respiratory-rate') ponto.push({ dailyRespiratoryRate: { date, breathsPerMinute: Math.round((14.6 + normal(r) * 0.5) * 10) / 10 } });
        if (tipo === 'daily-oxygen-saturation' && oxigenio) ponto.push({ dailyOxygenSaturation: { date, averagePercentage: Math.round((95.4 + normal(r) * 0.4) * 10) / 10, lowerBoundPercentage: Math.round(92.4 + normal(r) * 1.3), upperBoundPercentage: 98 + (i % 2) } });
        if (tipo === 'daily-sleep-temperature-derivations') ponto.push({ dailySleepTemperatureDerivations: { date, nightlyTemperatureCelsius: Math.round((34.1 + normal(r) * 0.25) * 100) / 100, baselineTemperatureCelsius: 34.05 } });
      });
    } else {
      const a = Date.parse(de), b = Date.parse(ate);
      for (const d of diasEntre(a, b)) {
        const D = dia24(d);
        if (tipo === 'heart-rate') for (let i = Math.max(0, Math.ceil((a - D.ini) / 5000)); i < D.bpm.length; i++) {
          const t = D.ini + i * 5000; if (t >= b || t > agora) break;
          if (D.bpm[i] === D.bpm[i]) ponto.push({ dataSource: { platform: 'FITBIT' }, heartRate: { sampleTime: amostra(t), beatsPerMinute: String(D.bpm[i]) } });
        }
        if (tipo === 'oxygen-saturation' && oxigenio) for (const [t, v] of D.ox) if (t >= a && t < b) ponto.push({ dataSource: { platform: 'HEALTH_CONNECT' }, oxygenSaturation: { sampleTime: amostra(t), percentage: v } });
        if (tipo === 'heart-rate-variability') for (const [t, v] of D.vfc) if (t >= a && t < b) ponto.push({ dataSource: { platform: 'FITBIT' }, heartRateVariability: { sampleTime: amostra(t), rootMeanSquareOfSuccessiveDifferencesMilliseconds: v } });
      }
    }
    ponto.reverse();
    const tam = Number(u.searchParams.get('pageSize') || 1440), pag = Number(u.searchParams.get('pageToken') || 0), corte = ponto.slice(pag * tam, (pag + 1) * tam);
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ dataPoints: corte, ...(ponto.length > (pag + 1) * tam ? { nextPageToken: String(pag + 1) } : {}) }) };
  }
  return { buscar, hoje };
}
if (typeof module !== 'undefined') { Object.assign(globalThis, require('./analise.js')); module.exports = { criaExemplo }; }
