// Tendencias de Mercado Libre para las categorías donde vendés: lo más buscado de la semana
// y los más vendidos de cada categoría, marcando lo que ya tenés publicado y lo que no.
const store = require('./store');
const { get } = require('./ml');

const T = () => { const l = store.getListings(); return l.trends || (l.trends = {}); };
const now = () => new Date().toISOString();
const FRESH_MS = 12 * 3600e3, MAX_CATS = 6;
const fold = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const STOP = new Set(['de', 'la', 'el', 'para', 'con', 'en', 'y', 'x', 'por', 'los', 'las', 'del', 'un', 'una']);
async function retry(fn) {
  let r = null;
  for (let i = 0; i < 3; i++) {
    r = await fn().catch(e => ({ ok: false, status: 0, data: { message: e.message } }));
    if (r.ok || (r.status && r.status !== 429 && r.status < 500)) return r;
    await new Promise(ok => setTimeout(ok, 700 * 2 ** i));
  }
  return r;
}
async function pool(list, n, fn) { const q = [...list]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()); })); }
const anyAcc = () => store.getAccounts().find(a => !a.needs_reconnect);

// Categorías propias, por unidades vendidas
function myCategories() {
  const by = {};
  for (const it of Object.values(store.getListings().items || {})) if (it.category_id) by[it.category_id] = (by[it.category_id] || 0) + (it.sold || 0) + 1;
  return Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
function haveIt(text, titles) {
  const w = fold(text).split(/[^a-z0-9]+/).filter(x => x.length > 1 && !STOP.has(x));
  if (!w.length) return null;
  const hit = titles.find(t => w.every(x => t.includes(x)));
  return hit ? hit.slice(0, 90) : null;
}
let running = null;
function refresh(force) {
  if (running) return running;
  running = (async () => {
    const acc = anyAcc(); if (!acc) throw new Error('No hay cuentas de Mercado Libre conectadas.');
    const t = T();
    if (!force && t.at && Date.now() - new Date(t.at).getTime() < FRESH_MS) return view();
    const chosen = (t.cats && t.cats.length ? t.cats : myCategories().slice(0, MAX_CATS));
    const cats = [];
    await pool(chosen, 2, async (cid) => {
      const [c, tr, hl] = await Promise.all([retry(() => get(acc, `/categories/${cid}`)), retry(() => get(acc, `/trends/MLA/${cid}`)), retry(() => get(acc, `/highlights/MLA/category/${cid}`))]);
      const path = c && c.ok ? (c.data.path_from_root || []).map(x => x.name) : [];
      const out = { id: cid, name: (path.slice(-2).join(' › ')) || cid, keywords: tr && tr.ok && Array.isArray(tr.data) ? tr.data.slice(0, 40).map(k => ({ keyword: k.keyword, url: k.url })) : [], best: [], error: '' };
      if (!(tr && tr.ok)) out.error = 'Tendencias: ' + ((tr && tr.data && tr.data.message) || 'sin datos');
      const content = hl && hl.ok ? (hl.data.content || []).slice(0, 20) : [];
      const prods = content.filter(x => x.type === 'PRODUCT'), its = content.filter(x => x.type === 'ITEM');
      const names = {};
      await pool(prods, 4, async (p) => { const r = await retry(() => get(acc, `/products/${p.id}`)); if (r && r.ok) names[p.id] = { name: r.data.name, thumb: ((r.data.pictures || [])[0] || {}).url || '', link: r.data.permalink || `https://www.mercadolibre.com.ar/p/${p.id}`, price: r.data.buy_box_winner ? r.data.buy_box_winner.price : null }; });
      if (its.length) { const r = await retry(() => get(acc, `/items?ids=${its.map(x => x.id).join(',')}&attributes=id,title,thumbnail,permalink,price`)); for (const y of (r && r.ok && Array.isArray(r.data) ? r.data : [])) if (y.code === 200) names[y.body.id] = { name: y.body.title, thumb: y.body.thumbnail || '', link: y.body.permalink || '', price: y.body.price }; }
      out.best = content.map(x => ({ position: x.position, id: x.id, type: x.type, ...(names[x.id] || { name: x.id }) }));
      cats.push(out);
    });
    cats.sort((a, b) => chosen.indexOf(a.id) - chosen.indexOf(b.id));
    const g = await retry(() => get(acc, `/trends/MLA`));
    t.general = g && g.ok && Array.isArray(g.data) ? g.data.slice(0, 30).map(k => ({ keyword: k.keyword, url: k.url })) : [];
    t.data = cats; t.at = now();
    store.saveListings();
    return view();
  })().finally(() => { running = null; });
  return running;
}
function view() {
  const t = T(), titles = Object.values(store.getListings().items || {}).filter(it => ['active', 'paused'].includes(it.status)).map(it => fold(it.title));
  const mark = (k) => ({ ...k, have: haveIt(k.keyword || k.name, titles) });
  return { at: t.at || null, cats: (t.data || []).map(c => ({ ...c, keywords: c.keywords.map(mark), best: c.best.map(b => ({ ...b, have: haveIt(b.name, titles) })) })), general: (t.general || []).map(mark), chosen: t.cats || [] };
}
module.exports = { refresh, view };
