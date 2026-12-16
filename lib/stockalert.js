// Avisos de stock de las publicaciones de Mercado Libre (todas las cuentas):
// "queda la última unidad" (bajó a 1) y "se quedó sin stock" (bajó a 0).
// Cada 15 minutos lee el stock de las publicaciones activas (y las pausadas por falta de stock).
const store = require('./store');
const ml = require('./ml');
const { get } = ml;

const S = () => { const l = store.getListings(); return l.stock_alerts || (l.stock_alerts = { qty: {}, alerts: [] }); };
const now = () => new Date().toISOString();
const MAX_ALERTS = 300;

async function retry(fn) {
  let r = null;
  for (let i = 0; i < 3; i++) {
    r = await fn().catch(e => ({ ok: false, status: 0, data: { message: e.message } }));
    if (r.ok || (r.status && r.status !== 429 && r.status < 500)) return r;
    await new Promise(ok => setTimeout(ok, 700 * 2 ** i));
  }
  return r;
}
const watched = (it) => it.status === 'active' || (it.status === 'paused' && (it.sub_status || []).includes('out_of_stock'));

let running = null;
function tick() {
  if (running) return running;
  running = (async () => {
    const st = S(), items = store.getListings().items || {}, fresh = [], errors = [];
    const first = !st.checked_at;
    const byId = {}; for (const v of Object.values(items)) byId[v.account_id + ':' + v.id] = v;
    for (const acc of store.getAccounts()) {
      if (acc.needs_reconnect) continue;
      const mine = Object.values(items).filter(it => it.account_id === String(acc.user_id) && watched(it));
      for (let i = 0; i < mine.length; i += 20) {
        const part = mine.slice(i, i + 20);
        const r = await retry(() => get(acc, `/items?ids=${part.map(x => x.id).join(',')}&attributes=id,available_quantity,status,sub_status,title`));
        if (!r || !r.ok || !Array.isArray(r.data)) { errors.push(`${acc.nickname || acc.user_id}: ${(r && r.data && r.data.message) || 'error'}`); continue; }
        for (const y of r.data) {
          if (y.code !== 200 || !y.body) continue;
          const b = y.body, it = byId[acc.user_id + ':' + b.id];
          const q = Number(b.available_quantity) || 0, prev = st.qty[b.id];
          if (it) { it.stock = q; it.status = b.status || it.status; it.sub_status = [].concat(b.sub_status || []); if (b.title) it.title = b.title; }
          if (!first && prev != null && q < prev && (q === 1 || q === 0)) {
            const a = { id: `${b.id}-${q}-${Date.now()}`, item_id: b.id, kind: q === 0 ? 'out' : 'last', from: prev, to: q, at: now(),
              account_id: String(acc.user_id), account: acc.nickname || String(acc.user_id), title: (it && it.title) || b.title || b.id,
              sku: (it && it.sku) || '', thumb: (it && it.thumb) || '', link: (it && it.link) || '', full: !!(it && it.logistic === 'fulfillment'), done: false };
            // si ya había un aviso abierto de la misma publicación, se reemplaza
            st.alerts = st.alerts.filter(x => !(x.item_id === b.id && !x.done));
            st.alerts.unshift(a); fresh.push(a);
          }
          st.qty[b.id] = q;
        }
        await new Promise(ok => setTimeout(ok, 150));
      }
    }
    st.alerts = st.alerts.slice(0, MAX_ALERTS);
    st.checked_at = now(); st.errors = errors.slice(0, 10);
    store.saveListings();
    if (fresh.length) await notify(fresh);
    return fresh.length;
  })().finally(() => { running = null; });
  return running;
}
async function notify(list) {
  const push = require('./push');
  if (list.length > 3) {
    const out = list.filter(a => a.kind === 'out').length, last = list.length - out;
    return push.send('stock', { title: 'Biogate · Stock', body: [last ? `${last} publicaciones con la última unidad` : '', out ? `${out} sin stock` : ''].filter(Boolean).join(' · '), tag: 'stock', url: '/#alertas' }).catch(() => {});
  }
  for (const a of list) {
    await push.send('stock', { title: a.kind === 'out' ? `Sin stock · ${a.account}` : `Queda la última unidad · ${a.account}`, body: a.title + (a.full ? ' (Full)' : ''), tag: 'st' + a.item_id, url: '/#alertas', icon: a.thumb || '/logo' }).catch(() => {});
  }
}
function view() {
  const st = S(), items = Object.values(store.getListings().items || {});
  const slim = (it) => ({ item_id: it.id, account_id: it.account_id, account: it.account, title: it.title, sku: it.sku || '', thumb: it.thumb || '', link: it.link || '', stock: it.stock, status: it.status, full: it.logistic === 'fulfillment', price: it.price, sold: it.sold || 0 });
  const live = items.filter(watched);
  return {
    alerts: st.alerts, pending: st.alerts.filter(a => !a.done).length,
    last_now: live.filter(it => it.stock === 1).map(slim).sort((a, b) => b.sold - a.sold),
    out_now: live.filter(it => it.stock === 0 || (it.stock == null && it.status === 'paused')).map(slim).sort((a, b) => b.sold - a.sold),
    checked_at: st.checked_at || null, errors: st.errors || [], listings_at: store.getListings().updated_at || null,
  };
}
function count() { const st = S(); return { pending: st.alerts.filter(a => !a.done).length }; }
function done(id, all) {
  const st = S();
  for (const a of st.alerts) if (all || a.id === id) a.done = true;
  store.saveListings();
  return count();
}
module.exports = { tick, view, count, done };
