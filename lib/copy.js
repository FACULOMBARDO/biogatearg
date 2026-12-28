// Copiar publicaciones de una cuenta de Mercado Libre a otra(s) cuentas propias, en tanda.
// Se lee la publicación original completa (fotos, ficha técnica, variantes, descripción, garantía,
// tipo de publicación y envío) y se publica igual en la cuenta de destino, con el precio y stock que se elijan.
// Corre de a poco (cada llamada a tick procesa ~20 s) para no pasarse del tiempo de Vercel,
// con un candado para que dos copias del panel no publiquen lo mismo dos veces.
const store = require('./store');
const { get, post } = require('./ml');
const kv = require('./kv');

const S = () => { const s = store.getSettings(); return s.copy_job || null; };
const save = (job) => store.saveSettings({ copy_job: job });
const now = () => new Date().toISOString();
const accOf = (id) => store.getAccount(String(id)) || store.getAccounts().find(a => String(a.user_id) === String(id));
const norm = (s) => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]+/g, '');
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

// Publicaciones de la cuenta de origen, marcando si ya existen en las cuentas de destino (mismo SKU o mismo título).
function source(from, to) {
  const all = Object.values(store.getListings().items || {});
  const dest = all.filter(x => to.includes(x.account_id));
  const bySku = new Map(), byTitle = new Map();
  for (const d of dest) { if (d.sku) bySku.set(d.account_id + ':' + norm(d.sku), d); byTitle.set(d.account_id + ':' + norm(d.title), d); }
  return all.filter(x => x.account_id === String(from) && ['active', 'paused'].includes(x.status)).map(x => ({
    id: x.id, title: x.title, sku: x.sku || '', price: x.price, stock: x.stock, sold: x.sold || 0, status: x.status, thumb: x.thumb || '', link: x.link || '',
    full: x.logistic === 'fulfillment', catalog: !!x.catalog, listing_type: x.listing_type || '', variations: (x.variations || []).length,
    exists: to.filter(t => (x.sku && bySku.has(t + ':' + norm(x.sku))) || byTitle.has(t + ':' + norm(x.title))),
  })).sort((a, b) => b.sold - a.sold);
}

// Arma la publicación nueva a partir de la original
async function build(srcAcc, id, ov) {
  const r = await retry(() => get(srcAcc, `/items/${id}?include_attributes=all`));
  if (!r || !r.ok) throw new Error('No pude leer la publicación original.');
  const it = r.data;
  const d = await retry(() => get(srcAcc, `/items/${id}/description`));
  const description = d && d.ok ? (d.data.plain_text || '') : '';
  const price = Number(ov.price) > 0 ? Math.round(Number(ov.price)) : Math.round(it.price * (1 + (Number(ov.price_pct) || 0) / 100));
  const pics = (it.pictures || []).map(p => ({ source: (p.secure_url || p.url || '').replace(/-[A-Z]\.(jpg|webp|png)$/i, '-F.$1') })).filter(p => p.source).slice(0, 12);
  const picUrl = Object.fromEntries((it.pictures || []).map(p => [p.id, (p.secure_url || p.url || '').replace(/-[A-Z]\.(jpg|webp|png)$/i, '-F.$1')]));
  // atributos que ML calcula solo o que no se pueden mandar al crear
  const SKIP = new Set(['ITEM_CONDITION', 'PACKAGE_DATA_SOURCE', 'SHIPMENT_PACKING', 'PRODUCT_DATA_SOURCE', 'IS_FLAMMABLE_DATA_SOURCE', 'IS_SUITABLE_FOR_SHIPMENT', 'CATALOG_TITLE']);
  const attrs = (it.attributes || []).filter(a => a.id && !SKIP.has(a.id) && (a.value_id || a.value_name)).map(a => (a.value_id ? { id: a.id, value_id: String(a.value_id) } : { id: a.id, value_name: String(a.value_name) }));
  const stockAll = Number.isFinite(Number(ov.stock)) && ov.stock !== '' && ov.stock != null ? Math.max(0, Math.round(Number(ov.stock))) : null;
  const vars = (it.variations || []).map(v => {
    const base = { price, attribute_combinations: (v.attribute_combinations || []).map(c => (c.value_id ? { id: c.id, value_id: String(c.value_id) } : { id: c.id, value_name: c.value_name })),
      available_quantity: stockAll != null ? stockAll : Math.max(1, v.available_quantity || 0),
      picture_ids: (v.picture_ids || []).map(pid => picUrl[pid]).filter(Boolean) };
    const vat = (v.attributes || []).filter(a => a.id === 'SELLER_SKU' && (a.value_name || a.value_id)).map(a => ({ id: a.id, value_name: String(a.value_name || '') }));
    if (vat.length) base.attributes = vat;
    return base;
  });
  const qty = stockAll != null ? stockAll : Math.max(1, it.available_quantity || 0);
  const sh = it.shipping || {};
  const body = {
    category_id: it.category_id, price, currency_id: it.currency_id || 'ARS', buying_mode: it.buying_mode || 'buy_it_now',
    listing_type_id: (ov.listing_type === 'cuotas3' ? 'gold_pro' : ov.listing_type) || it.listing_type_id, condition: it.condition || 'new',
    sale_terms: (it.sale_terms || []).filter(t => t.id && (t.value_id || t.value_name)).map(t => (t.value_id ? { id: t.id, value_id: String(t.value_id) } : { id: t.id, value_name: String(t.value_name) })),
    shipping: { mode: sh.mode === 'me1' ? 'me1' : 'me2', local_pick_up: !!sh.local_pick_up, free_shipping: !!sh.free_shipping },
    attributes: attrs,
  };
  if (vars.length) body.variations = vars; else body.available_quantity = qty;
  if (ov.listing_type === 'cuotas3') {
    // Plan de 3 cuotas sin interés de la categoría (lo da Mercado Libre por categoría)
    const c = await retry(() => get(srcAcc, `/special_installments/campaigns?category_id=${it.category_id}`));
    const ids = []; const walk = (n) => { if (Array.isArray(n)) return n.forEach(walk); if (!n || typeof n !== 'object') return; if (n.campaign_id) ids.push({ id: String(n.campaign_id), d: String(n.description_campaign || n.description || n.campaign_id), lt: n.listing_type_id || '' }); Object.values(n).forEach(walk); };
    walk(c && c.ok ? c.data : null);
    const pick3 = ids.find(x => x.id === '3x_campaign') || ids.find(x => /(^|\D)3(\D|$)|3x/i.test(x.id + ' ' + x.d) && (!x.lt || x.lt === 'gold_pro'));
    if (!pick3) throw new Error('Mercado Libre no ofrece plan de 3 cuotas sin interés en esta categoría.');
    body.tags = [pick3.id];
  }
  if (it.catalog_listing && it.catalog_product_id) {
    Object.assign(body, { catalog_product_id: it.catalog_product_id, catalog_listing: true });
  } else {
    body.title = it.title; body.pictures = pics;
    if (it.video_id) body.video_id = it.video_id;
  }
  return { body, description, title: it.title, catalog: !!(it.catalog_listing && it.catalog_product_id) };
}
async function publishCopy(srcAcc, dstAcc, id, ov) {
  const errText = require('./publish').errText;
  const { body, description, catalog } = await build(srcAcc, id, ov);
  let r = await retry(() => post(dstAcc, '/items', body));
  // si ML no acepta el título en esa categoría (usa "familia"), reintenta con family_name
  if (!r.ok && /family_name/i.test(errText(r)) && body.title) { const b2 = { ...body, family_name: body.title }; delete b2.title; r = await retry(() => post(dstAcc, '/items', b2)); }
  // si alguna ficha técnica no la acepta, reintenta sin los atributos que rechazó
  if (!r.ok && /attribute|atribut/i.test(errText(r)) && Array.isArray(r.data?.cause)) {
    const bad = new Set(r.data.cause.map(c => (String(c.message || '').match(/\b([A-Z][A-Z0-9_]{2,})\b/) || [])[1]).filter(Boolean));
    if (bad.size) { const b3 = { ...body, attributes: body.attributes.filter(a => !bad.has(a.id)) }; r = await retry(() => post(dstAcc, '/items', b3)); }
  }
  if (!r.ok) throw new Error(errText(r));
  const nid = r.data.id;
  if (description && !catalog) await retry(() => post(dstAcc, `/items/${nid}/description`, { plain_text: description }));
  return { id: nid, link: r.data.permalink || '' };
}

function start(b, by) {
  const cur = S();
  if (cur && cur.running) throw new Error('Ya hay una copia en curso. Esperá a que termine.');
  const from = String(b.from || ''), to = [...new Set((b.to || []).map(String))].filter(t => t !== from);
  if (!accOf(from)) throw new Error('Elegí la cuenta de origen.');
  if (!to.length || !to.every(accOf)) throw new Error('Elegí al menos una cuenta de destino.');
  const items = (b.items || []).slice(0, 500).filter(x => x && x.id);
  if (!items.length) throw new Error('No elegiste ninguna publicación.');
  const tasks = [];
  for (const t of to) for (const x of items) tasks.push({ id: String(x.id), to: t, price: x.price ?? null, stock: x.stock ?? null, title: String(x.title || '').slice(0, 120), state: 'pending' });
  // Segunda versión del mismo producto (ej. sin cuotas + 3 cuotas sin interés), con su precio ajustado por %
  const sec = b.second && b.second.listing_type ? { listing_type: String(b.second.listing_type), pct: Number(b.second.pct) || 0 } : null;
  if (sec) for (const t of to) for (const x of items) tasks.push({ id: String(x.id), to: t, price: x.price != null ? Math.round(Number(x.price) * (1 + sec.pct / 100)) : null, price_pct: x.price == null ? sec.pct : 0, stock: x.stock ?? null, title: String(x.title || '').slice(0, 120), listing_type: sec.listing_type, state: 'pending' });
  const job = { running: true, from, to, listing_type: b.listing_type || '', started_at: now(), by: by || '', tasks, done: 0, ok: 0, failed: 0 };
  save(job);
  return view();
}
async function lock() {
  if (!kv.enabled) { if (lock.local) return false; lock.local = true; return true; }
  try { return (await kv.cmd('SET', 'bg:copylock', '1', 'NX', 'EX', 45)) === 'OK'; } catch { return false; }
}
async function unlock() { lock.local = false; if (kv.enabled) await kv.cmd('DEL', 'bg:copylock').catch(() => {}); }
// Procesa publicaciones durante ~20 segundos
async function tick() {
  const job = S();
  if (!job || !job.running) return view();
  if (!(await lock())) return view();
  const t0 = Date.now();
  try {
    const srcAcc = accOf(job.from);
    for (const t of job.tasks) {
      if (Date.now() - t0 > 20e3) break;
      if (t.state !== 'pending') continue;
      t.state = 'working'; save(job); await store.flush();
      try {
        const dst = accOf(t.to); if (!dst) throw new Error('La cuenta de destino no está conectada.');
        const r = await publishCopy(srcAcc, dst, t.id, { price: t.price, price_pct: t.price_pct, stock: t.stock, listing_type: t.listing_type || job.listing_type });
        Object.assign(t, { state: 'ok', new_id: r.id, link: r.link }); job.ok++;
      } catch (e) { Object.assign(t, { state: 'error', error: String(e.message || e).slice(0, 300) }); job.failed++; }
      job.done++; save(job);
    }
    // una tarea que quedó "trabajando" por un corte: no se reintenta sola, para no duplicar
    if (!job.tasks.some(t => t.state === 'pending')) {
      for (const t of job.tasks) if (t.state === 'working') { t.state = 'error'; t.error = 'Se cortó a mitad: revisá en la cuenta de destino si se publicó antes de volver a copiarla.'; job.failed++; job.done++; }
      job.running = false; job.finished_at = now();
      if (job.ok) require('./listings').sync && require('./listings').sync();
    }
    save(job); await store.flush();
  } finally { await unlock(); }
  return view();
}
function view() {
  const job = S();
  const names = Object.fromEntries(store.getAccounts().map(a => [String(a.user_id), a.nickname || String(a.user_id)]));
  return { job: job ? { ...job, from_name: names[job.from] || job.from, tasks: job.tasks.map(t => ({ ...t, to_name: names[t.to] || t.to, title: t.listing_type ? `${t.title} · ${({ cuotas3: '3 cuotas sin interés', gold_special: 'sin cuotas', gold_pro: 'Premium' })[t.listing_type] || t.listing_type}` : t.title })) } : null };
}
function clear() { const job = S(); if (job && job.running) throw new Error('Hay una copia en curso.'); save(null); return view(); }
function cancel() { const job = S(); if (!job || !job.running) return view(); for (const t of job.tasks) if (t.state === 'pending') { t.state = 'error'; t.error = 'Cancelada'; job.failed++; job.done++; } save(job); return view(); }
module.exports = { source, start, tick, view, clear, cancel };
