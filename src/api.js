/* Leitura da API do Google Health. Só leitura: nenhuma chamada grava ou apaga nada na conta. */
const API = 'https://health.googleapis.com/v4/users/me/dataTypes/';
class ErroLogin extends Error { }
class ErroApi extends Error { constructor(msg, codigo, status) { super(msg); this.codigo = codigo; this.status = status; } }

function criaLeitor({ buscar, token = () => null, espera = ms => new Promise(r => setTimeout(r, ms)) }) {
  async function chama(url) {
    for (let tentativa = 0; ; tentativa++) {
      let r;
      try { r = await buscar(url, { headers: { Authorization: 'Bearer ' + (token() || '') } }); }
      catch (e) { if (tentativa < 1) { await espera(800); continue; } throw new ErroApi('Sem conexão com a internet.', 'REDE', 0); }
      if (r.ok) return r.json();
      if (r.status === 401) throw new ErroLogin('A autorização venceu.');
      if ((r.status === 429 || r.status >= 500) && tentativa < 3) { await espera(Math.min(20000, (Number(r.headers.get('Retry-After')) || 2 ** tentativa * 1.2) * 1000)); continue; }
      let e = {}; try { e = (await r.json()).error || {}; } catch { }
      const txt = JSON.stringify(e);
      if (/ACCOUNT_NOT_LINKED/.test(txt)) throw new ErroApi('Esta conta Google não está ligada ao app Google Health. Entre no Google Health com a mesma conta e tente de novo.', 'CONTA', r.status);
      if (/SERVICE_DISABLED|has not been used in project/.test(txt)) throw new ErroApi('A API do Google Health ainda não foi ativada no seu projeto do Google Cloud.', 'DESLIGADA', r.status);
      if (r.status === 403) throw new ErroApi('Falta permissão para ler estes dados. Conecte de novo e marque todas as caixas.', 'PERMISSAO', 403);
      throw new ErroApi(e.message || 'O Google respondeu com erro ' + r.status + '.', e.status || 'ERRO', r.status);
    }
  }
  async function lista(tipo, filtro, { reconcilia = false, tamanho = 10000, paginas = 12 } = {}) {
    const out = []; let pag = '';
    for (let i = 0; i < paginas; i++) {
      const q = new URLSearchParams({ filter: filtro, pageSize: String(tamanho) }); if (pag) q.set('pageToken', pag);
      const j = await chama(API + tipo + '/dataPoints' + (reconcilia ? ':reconcile' : '') + '?' + q);
      out.push(...(j.dataPoints || [])); pag = j.nextPageToken; if (!pag) break;
    }
    return out;
  }
  const num = x => { const n = Number(x); return x === null || x === '' || x === undefined || !Number.isFinite(n) ? NaN : n; };
  /* Dois aparelhos no mesmo período: usa um só, o Fitbit se houver leituras suficientes. */
  function umaFonte(pontos) {
    const g = new Map();
    for (const p of pontos) { const k = (p.dataSource && p.dataSource.platform) || ''; (g.get(k) || g.set(k, []).get(k)).push(p); }
    if (g.size < 2) return pontos;
    const fit = g.get('FITBIT'); if (fit && fit.length >= 10) return fit;
    return [...g.values()].sort((a, b) => b.length - a.length)[0];
  }
  const iso = t => new Date(t).toISOString();
  async function amostras(tipo, campo, valor, a, b) {
    const pre = tipo.replace(/-/g, '_') + '.sample_time.physical_time';
    const pts = umaFonte(await lista(tipo, `${pre} >= "${iso(a)}" AND ${pre} < "${iso(b)}"`));
    return serie(pts.map(p => { const x = p[campo]; return x && x.sampleTime ? [Date.parse(x.sampleTime.physicalTime), num(x[valor]) || NaN] : [NaN, NaN]; }));
  }
  const dataDia = d => d ? d.year + '-' + dois(d.month) + '-' + dois(d.day) : '';
  async function diario(tipo, campo, desde, le) {
    const pts = await lista(tipo, `${tipo.replace(/-/g, '_')}.date >= "${desde}"`, { tamanho: 1000, paginas: 3 }), m = {};
    for (const p of pts) { const x = p[campo]; if (!x || !x.date) continue; const v = le(x); if (v && typeof v === 'object' ? Number.isFinite(v.media) : Number.isFinite(v)) m[dataDia(x.date)] = v; }
    return m;
  }
  return {
    lista,
    async sessoes(de, ate) {
      const c = 'sleep.interval.civil_end_time';
      return semRepetidas((await lista('sleep', `${c} >= "${de}" AND ${c} < "${ate}"`, { reconcilia: true, tamanho: 25, paginas: 20 })).map(lerSessao).filter(Boolean));
    },
    /* Batimentos são obrigatórios. Os outros sinais podem não existir na pulseira ou no país: a falta deles não derruba a tela. */
    async sinais(a, b) {
      const tenta = p => p.catch(e => { if (e instanceof ErroLogin) throw e; return VAZIA; });
      const [fc, sp, vfc] = await Promise.all([
        amostras('heart-rate', 'heartRate', 'beatsPerMinute', a, b),
        tenta(amostras('oxygen-saturation', 'oxygenSaturation', 'percentage', a, b)),
        tenta(amostras('heart-rate-variability', 'heartRateVariability', 'rootMeanSquareOfSuccessiveDifferencesMilliseconds', a, b))
      ]);
      return { fc, sp, vfc };
    },
    async diarios(desde) {
      const tenta = p => p.catch(e => { if (e instanceof ErroLogin) throw e; return {}; });
      const [repouso, respiracao, pele, oxDia] = await Promise.all([
        tenta(diario('daily-resting-heart-rate', 'dailyRestingHeartRate', desde, x => num(x.beatsPerMinute) || NaN)),
        tenta(diario('daily-respiratory-rate', 'dailyRespiratoryRate', desde, x => num(x.breathsPerMinute) || NaN)),
        tenta(diario('daily-sleep-temperature-derivations', 'dailySleepTemperatureDerivations', desde, x => num(x.nightlyTemperatureCelsius) - num(x.baselineTemperatureCelsius))),
        tenta(diario('daily-oxygen-saturation', 'dailyOxygenSaturation', desde, x => ({ media: num(x.averagePercentage) || NaN, min: num(x.lowerBoundPercentage) || null, max: num(x.upperBoundPercentage) || null })))
      ]);
      return { repouso, respiracao, pele, oxDia };
    }
  };
}
if (typeof module !== 'undefined') { Object.assign(globalThis, require('./analise.js')); module.exports = { criaLeitor, ErroApi, ErroLogin }; }
