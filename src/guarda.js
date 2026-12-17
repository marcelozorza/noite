/* Memória no próprio aparelho: localStorage para ajustes, IndexedDB para leituras. Se o navegador negar, o app segue sem guardar. */
const cofre = (() => {
  const mem = new Map();
  return {
    le(k, padrao = null) { try { const x = localStorage.getItem('noite.' + k); if (x !== null) return JSON.parse(x); } catch { } return mem.has(k) ? mem.get(k) : padrao; },
    poe(k, v) { mem.set(k, v); try { localStorage.setItem('noite.' + k, JSON.stringify(v)); } catch { } },
    tira(k) { mem.delete(k); try { localStorage.removeItem('noite.' + k); } catch { } }
  };
})();
const arquivo = (() => {
  let porta = null;
  const abre = () => porta || (porta = new Promise(ok => { try { const r = indexedDB.open('noite', 1); r.onupgradeneeded = () => r.result.createObjectStore('leituras'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch { ok(null); } }));
  const usa = async (modo, fn) => { const db = await abre(); if (!db) return null; return new Promise(ok => { try { const tx = db.transaction('leituras', modo), r = fn(tx.objectStore('leituras')); tx.oncomplete = () => ok(r ? r.result : null); tx.onerror = tx.onabort = () => ok(null); } catch { ok(null); } }); };
  return { le: k => usa('readonly', s => s.get(k)), poe: (k, v) => usa('readwrite', s => s.put(v, k)), limpa: () => usa('readwrite', s => s.clear()) };
})();
