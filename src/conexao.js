/* Entrada com a conta Google. Só pede leitura. A autorização dura 1 hora e fica neste aparelho. */
const ESCOPOS = ['https://www.googleapis.com/auth/googlehealth.sleep.readonly', 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly'];
const conexao = {
  cliente() { return String(globalThis.NOITE_CLIENTE || cofre.le('cliente', '') || '').trim(); },
  token() { const t = cofre.le('token'); return t && t.ate > Date.now() + 60 * SEG ? t.v : null; },
  volta() { return location.origin + location.pathname.replace(/index\.html$/, ''); },
  endereco(silencioso) {
    const estado = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    cofre.poe('estado', { v: estado, ate: Date.now() + 15 * MIN });
    const q = new URLSearchParams({ client_id: this.cliente(), redirect_uri: this.volta(), response_type: 'token', scope: ESCOPOS.join(' '), state: estado }), dica = cofre.le('email', '');
    if (silencioso) q.set('prompt', 'none'); if (dica) q.set('login_hint', dica);
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
  },
  entra(silencioso = false) { location.assign(this.endereco(silencioso)); },
  /* Lê a resposta do Google no endereço e limpa o endereço em seguida. Devolve null, 'ok' ou o código do erro. */
  recebe() {
    const h = new URLSearchParams(location.hash.slice(1)); if (!h.has('access_token') && !h.has('error')) return null;
    const g = cofre.le('estado'), estado = g && g.ate > Date.now() ? g.v : ''; cofre.tira('estado');
    history.replaceState(null, '', location.pathname + location.search);
    if (h.has('error')) return h.get('error'); if (!estado || h.get('state') !== estado) return 'estado';
    const dados = (h.get('scope') || '').split(' '); if (h.get('scope') && !ESCOPOS.every(e => dados.includes(e))) return 'permissao';
    cofre.poe('token', { v: h.get('access_token'), ate: Date.now() + (Number(h.get('expires_in')) || 3600) * SEG }); cofre.poe('ligado', true); return 'ok';
  },
  async sai() {
    const t = cofre.le('token'); cofre.tira('token'); cofre.tira('ligado');
    if (t) try { await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t.v }) }); } catch { }
  }
};
const ERROS_LOGIN = {
  access_denied: 'A autorização foi recusada. Para o app ler o sono e os batimentos, é preciso permitir a leitura.',
  permissao: 'Faltou marcar uma das permissões. Conecte de novo e deixe as duas caixas marcadas.',
  estado: 'A resposta do Google não bateu com o pedido deste aparelho. Conecte de novo.',
  padrao: 'A autorização do Google venceu. Conecte de novo para atualizar.'
};
