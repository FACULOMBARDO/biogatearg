// Aviso al celular/compu por cada venta nueva (Mercado Libre y la web).
// Se llama desde el store cuando entran ventas que no estaban guardadas.
const store = require('./store');
const SEEN_MAX = 800, FRESH_MS = 36 * 3600e3;
const seen = () => { const p = store.getPush(); return p.sold_seen || (p.sold_seen = {}); };
const money = (n) => '$ ' + Math.round(Number(n) || 0).toLocaleString('es-AR');
let queue = [], timer = null;

function add(kind, list) {
  const s = seen(), t = Date.now(), queued = new Set(queue.map(e => e.id));
  for (const x of list) {
    const id = kind + ':' + (kind === 'ml' ? (x.pack_id || x.order_id) : x.id);
    if (s[id] && !queued.has(id)) continue;
    const d = new Date(x.date).getTime();
    if (!(t - d < FRESH_MS)) continue;                         // ventas viejas (historial) no avisan
    if (kind === 'ml' && x.cancelled) continue;
    if (kind === 'web' && !x.counted) continue;                // la web avisa cuando el pedido está pagado
    s[id] = new Date().toISOString();
    queue.push({ kind, id, x }); queued.add(id);
  }
  // espera un momento para juntar los pedidos de un mismo carrito (en Vercel, con waitUntil para que no se corte)
  if (queue.length && !timer) { timer = true; require('./bg').bg(new Promise(r => setTimeout(r, 1500)).then(flush).then(() => store.flush()).catch(e => console.log('Aviso venta:', e.message))); }
}
async function flush() {
  timer = null;
  const q = queue; queue = [];
  const s = seen(), keys = Object.keys(s);
  if (keys.length > SEEN_MAX) keys.sort((a, b) => String(s[a]).localeCompare(String(s[b]))).slice(0, keys.length - SEEN_MAX).forEach(k => delete s[k]);
  store.savePush();
  // Mercado Libre: un aviso por carrito (juntando sus ventas)
  const groups = {};
  for (const e of q) (groups[e.id] = groups[e.id] || []).push(e);
  const push = require('./push');
  const msgs = Object.values(groups).map(g => {
    const e = g[0];
    if (e.kind === 'web') {
      const o = e.x, it = (o.items || []).map(i => (i.qty > 1 ? i.qty + 'x ' : '') + i.name).join(' · ');
      return { title: `Nueva venta en la web · ${money(o.total)}`, body: `${o.customer ? o.customer + ': ' : ''}${it}`.slice(0, 200), tag: 'sale-' + e.id, once: e.id, url: '/#web' };
    }
    const all = g.map(z => z.x), total = all.reduce((t, z) => t + (Number(z.gross) || 0), 0);
    const it = all.map(z => z.title).join(' | ');
    return { title: `Nueva venta · ${all[0].account_nickname || 'Mercado Libre'} · ${money(total)}`, body: it.slice(0, 200), tag: 'sale-' + e.id, once: e.id, url: '/#ventas' };
  });
  if (msgs.length > 4) {
    const total = q.length;
    return push.send('sales', { title: `Biogate · ${total} ventas nuevas`, body: msgs.slice(0, 4).map(m => m.title.replace(/^Nueva venta( en la web)? · /, '')).join('\n'), tag: 'sales', url: '/#ventas' }).catch(() => {});
  }
  for (const m of msgs) await push.send('sales', { ...m, icon: '/logo' }).catch(() => {});
}
module.exports = { add, flush };
