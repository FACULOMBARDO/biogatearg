// Opiniones de los compradores en las publicaciones de Mercado Libre (todas las cuentas).
// Mercado Libre no avisa cuando entra una opinión, así que el panel repasa de a tandas las
// publicaciones que vendieron algo y avisa cuando aparece una opinión de 3 estrellas o menos.
const store = require('./store');
const { get } = require('./ml');

const R = () => { const l = store.getListings(); return l.reviews || (l.reviews = { items: {}, list: [] }); };
const now = () => new Date().toISOString();
const PER_TICK = 60, RECHECK_MS = 12 * 3600e3, MAX_LIST = 400, BAD = 3;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function retry(fn) {
  let r = null;
  for (let i = 0; i < 3; i++) {
    r = await fn().catch(e => ({ ok: false, status: 0, data: { message: e.message } }));
    if (r.ok || (r.status && r.status !== 429 && r.status < 500)) return r;
    await sleep(800 * 2 ** i);
  }
  return r;
}
const cut = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

let running = null;
function tick(max = PER_TICK) {
  if (running) return running;
  running = (async () => {
    const st = R(), all = Object.values(store.getListings().items || {});
    const accs = new Map(store.getAccounts().filter(a => !a.needs_reconnect).map(a => [String(a.user_id), a]));
    // las que vendieron, primero las nunca revisadas y después las revisadas hace más tiempo
    const cand = all.filter(it => (it.sold || 0) > 0 && accs.has(it.account_id) && ['active', 'paused'].includes(it.status))
      .filter(it => !st.items[it.id] || Date.now() - new Date(st.items[it.id].checked_at).getTime() > RECHECK_MS)
      .sort((a, b) => String((st.items[a.id] || {}).checked_at || '').localeCompare(String((st.items[b.id] || {}).checked_at || '')) || (b.sold || 0) - (a.sold || 0))
      .slice(0, max);
    const fresh = [];
    for (const it of cand) {
      const acc = accs.get(it.account_id);
      const r = await retry(() => get(acc, `/reviews/item/${it.id}?limit=50`));
      const rec = st.items[it.id] || {};
      if (!r || !r.ok) { st.items[it.id] = { ...rec, checked_at: now(), error: (r && r.data && r.data.message) || 'error' }; continue; }
      const revs = (r.data.reviews || []).filter(x => x && x.id);
      const known = new Set(rec.ids || []), first = !rec.ids;
      for (const x of revs) {
        if (known.has(String(x.id))) continue;
        const e = { id: String(x.id), item_id: it.id, account_id: it.account_id, account: it.account, title: it.title, thumb: it.thumb || '', link: it.link || '', sku: it.sku || '',
          rate: Number(x.rate) || 0, head: cut(x.title, 120), text: cut(x.content, 1200), date: x.date_created || now(), bad: Number(x.rate) <= BAD };
        // la primera vez solo se guardan las del último mes, como historial y sin aviso
        if (first) { if (Date.now() - new Date(e.date).getTime() < 30 * 86400e3) st.list.push({ ...e, done: true }); }
        else { e.done = !e.bad; st.list.push(e); fresh.push(e); }
      }
      st.items[it.id] = { checked_at: now(), total: r.data.paging ? r.data.paging.total : revs.length, avg: r.data.rating_average || null, ids: revs.map(x => String(x.id)).slice(0, 80) };
      await sleep(120);
    }
    st.list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    st.list = st.list.slice(0, MAX_LIST);
    st.checked_at = now();
    store.saveListings();
    const bad = fresh.filter(e => e.bad);
    if (bad.length) await notify(bad);
    return { checked: cand.length, fresh: fresh.length, bad: bad.length };
  })().finally(() => { running = null; });
  return running;
}
async function notify(list) {
  const push = require('./push'), stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  if (list.length > 3) return push.send('reviews', { title: `Opiniones · ${list.length} con 3 estrellas o menos`, body: list.slice(0, 4).map(e => `${e.account}: ${e.title}`).join('\n'), tag: 'reviews', url: '/#opiniones' }).catch(() => {});
  for (const e of list) await push.send('reviews', { title: `Opinión de ${e.rate} ${e.rate === 1 ? 'estrella' : 'estrellas'} · ${e.account}`, body: `${stars(e.rate)} ${e.title}\n${e.head ? e.head + ': ' : ''}${e.text}`.slice(0, 240), tag: 'rv' + e.id, url: '/#opiniones', icon: e.thumb || '/logo' }).catch(() => {});
}
function view() {
  const st = R(), items = Object.values(store.getListings().items || {});
  const byItem = items.filter(it => st.items[it.id] && st.items[it.id].avg).map(it => ({ item_id: it.id, account: it.account, account_id: it.account_id, title: it.title, thumb: it.thumb || '', link: it.link || '', avg: st.items[it.id].avg, total: st.items[it.id].total, sold: it.sold || 0 }));
  const candidates = items.filter(it => (it.sold || 0) > 0 && ['active', 'paused'].includes(it.status)).length;
  return { list: st.list, pending: st.list.filter(e => !e.done).length, low: byItem.filter(x => x.avg < 4).sort((a, b) => a.avg - b.avg), checked: Object.keys(st.items).length, candidates, checked_at: st.checked_at || null };
}
function count() { return { pending: R().list.filter(e => !e.done).length }; }
function done(id, all) { for (const e of R().list) if (all || e.id === id) e.done = true; store.saveListings(); return count(); }
module.exports = { tick, view, count, done };
