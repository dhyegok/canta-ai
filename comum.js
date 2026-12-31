const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const ONLINE = !!(window.CONFIG.SUPABASE_URL && window.CONFIG.SUPABASE_KEY);

function idYoutube(txt) {
  const m = String(txt).match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})(?![\w-])/);
  return m ? m[1] : null;
}

// Canal da sala: Supabase Realtime (broadcast) ou BroadcastChannel no modo teste
function conectar(sala, aoReceber, aoStatus = () => {}) {
  if (!ONLINE) {
    const bc = new BroadcastChannel('cantaai-' + sala);
    bc.onmessage = e => aoReceber(e.data);
    setTimeout(() => aoStatus(true));
    return msg => bc.postMessage(msg);
  }
  if (!window.supabase) { aoStatus(false); return () => {}; }
  const sb = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
  const canal = sb.channel('cantaai-' + sala);
  let pronto = false;
  canal.on('broadcast', { event: 'm' }, ({ payload }) => aoReceber(payload))
       .subscribe(s => { pronto = s === 'SUBSCRIBED'; aoStatus(pronto); });
  return msg => pronto && canal.send({ type: 'broadcast', event: 'm', payload: msg });
}
