// Mensajes de los compradores por la mensajería de la compra (post venta) de Mercado Libre.
// Llegan por las notificaciones de ML (tópico "messages") y, por si se pierde alguna, el panel
// repasa cada pocos minutos los mensajes sin leer de cada cuenta. Se responden desde el panel.
const store = require('./store');
const ml = require('./ml');
const { get, post, pick } = ml;

const MAX_TEXT = 350;        // límite de Mercado Libre por mensaje
const KEEP_DAYS = 60;
const I = () => store.getInbox();
const convs = () => I().convs || (I().convs = {});
const now = () => new Date().toISOString();
const keyOf = (acc, pack) => `${acc}:${pack}`;
const accOf = (id) => store.getAccount(String(id)) || store.getAccounts().find(a => String(a.user_id) === String(id));

function slimMsg(m, me) {
  return {
    id: String(m.id), mine: String(m.from?.user_id) === String(me), text: String(m.text || '').slice(0, 4000),
    date: m.message_date?.created || m.message_date?.received || m.date_created || now(),
    read: m.message_date?.read || null,
    files: (m.message_attachments || []).map(a => ({ name: a.original_filename || a.filename || 'archivo', type: a.type || '' })),
    status: m.status || '',
  };
}
// Datos de la venta (producto, comprador) para mostrar en la lista.
async function orderInfo(acc, pack) {
  let orderId = pack;
  const p = await get(acc, `/packs/${pack}`).catch(() => null);
  if (p && p.ok && (p.data.orders || []).length) orderId = pick(p.data.orders[0].id);
  const o = await get(acc, `/orders/${orderId}`).catch(() => null);
  if (!o || !o.ok) return null;
  const d = o.data, it = (d.order_items || [])[0] || {};
  return {
    order_id: String(d.id), buyer_id: String(d.buyer?.id || ''), buyer: d.buyer?.nickname || '',
    buyer_name: [d.buyer?.first_name, d.buyer?.last_name].filter(Boolean).join(' '),
    title: it.item?.title || '', item_id: it.item?.id || '', qty: it.quantity || 1, total: d.total_amount || d.paid_amount || 0,
    date: d.date_created || '', status: d.status || '', shipping_id: d.shipping?.id ? String(d.shipping.id) : '',
  };
}
// De dónde es el comprador: ciudad/provincia del envío (de la venta guardada o, si no está, del envío en ML).
const LOGI = { fulfillment: 'Full', self_service: 'Flex', cross_docking: 'Colecta', drop_off: 'Correo (despacho)', xd_drop_off: 'Punto de despacho' };
function placeOf(c) {
  const o = c.order || {}, sale = o.order_id ? store.getSale(o.order_id) : null;
  const city = (sale && sale.city) || o.city || '', state = (sale && sale.state) || o.state || '';
  if (!city && !state) return null;
  let zone = '';
  try { const zones = require('./zones'); const z = zones.zoneFor({ city, state }, store.getSettings()); if (z.zone) zone = zones.ZONES[z.zone].label; } catch {}
  const logistic = (sale && sale.logistic) || o.logistic || '';
  return { city, state, zone, logistic: LOGI[logistic] || logistic || '' };
}
async function fillPlace(acc, c) {
  if (placeOf(c) || !c.order) return;
  // reintenta cada 10 minutos si la vez anterior no se pudo
  if (c.order.place_try && Date.now() - new Date(c.order.place_try).getTime() < 10 * 60e3) return;
  c.order.place_try = now(); c.order.place_err = '';
  const fromShip = (d) => { const ra = d.receiver_address || d.destination?.shipping_address || {}; return { city: pick(ra.city?.name, typeof ra.city === 'string' ? ra.city : '') || '', state: pick(ra.state?.name, typeof ra.state === 'string' ? ra.state : '') || '', logistic: d.logistic_type || d.logistic?.type || d.logistic?.mode || '' }; };
  let sid = c.order.shipping_id;
  if (!sid) {
    const o = await get(acc, `/orders/${c.order.order_id}`).catch(() => null);
    sid = o && o.ok && o.data.shipping?.id ? String(o.data.shipping.id) : '';
    if (!sid) { c.order.place_err = o && !o.ok ? `venta: ${o.data?.message || o.status}` : 'la venta no tiene envío (retiro o a coordinar)'; return; }
    c.order.shipping_id = sid;
  }
  let p = null, err = '';
  for (const h of [undefined, { 'x-format-new': 'true' }]) {
    const sh = await get(acc, `/shipments/${sid}`, h).catch(e => ({ ok: false, data: { message: e.message } }));
    if (sh && sh.ok) { p = fromShip(sh.data); if (p.city || p.state) break; err = 'el envío no trae la dirección'; }
    else err = `envío: ${(sh && sh.data && (sh.data.message || sh.data.error)) || (sh && sh.status) || 'sin respuesta'}`;
  }
  if (p && (p.city || p.state)) { c.order.city = p.city; c.order.state = p.state; c.order.logistic = p.logistic; }
  else c.order.place_err = err;
}
// Trae (o actualiza) una conversación. Devuelve los mensajes nuevos del comprador.
async function fetchConv(acc, pack) {
  const r = await get(acc, `/messages/packs/${pack}/sellers/${acc.user_id}?tag=post_sale&mark_as_read=false&limit=100`);
  if (!r.ok) throw new Error(r.data?.message || 'error ' + r.status);
  const k = keyOf(acc.user_id, pack), cur = convs()[k] || {};
  const msgs = (r.data.messages || []).map(m => slimMsg(m, acc.user_id)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const known = new Set((cur.messages || []).map(m => m.id));
  const fresh = msgs.filter(m => !m.mine && !known.has(m.id));
  let info = cur.order;
  if (!info) info = await orderInfo(acc, pack);
  const st = r.data.conversation_status || {};
  const last = msgs[msgs.length - 1];
  convs()[k] = {
    ...cur, key: k, pack_id: String(pack), account_id: String(acc.user_id), account: acc.nickname || String(acc.user_id),
    order: info || cur.order || null, messages: msgs.slice(-100),
    blocked: st.status === 'blocked' ? (st.substatus || 'bloqueada') : '',
    last_at: last ? last.date : cur.last_at || now(), last_from_buyer: last ? !last.mine : false,
    // sin leer = mensajes del comprador posteriores a la última vez que se abrió en el panel o se respondió
    seen_at: cur.seen_at || (cur.messages ? null : (fresh.length ? null : now())), updated_at: now(),
  };
  return fresh;
}
function unreadOf(c) {
  return (c.messages || []).filter(m => !m.mine && (!c.seen_at || String(m.date) > String(c.seen_at))).length;
}
async function notify(c, fresh) {
  if (!fresh.length) return;
  const o = c.order || {};
  await require('./push').send('messages', { title: `Mensaje de ${o.buyer || 'un comprador'} · ${c.account}`, body: `${o.title ? o.title + '\n' : ''}${fresh[fresh.length - 1].text}`.slice(0, 240), tag: 'm' + c.key, once: 'msg:' + fresh[fresh.length - 1].id, url: '/#mensajes', icon: '/logo' }).catch(() => {});
}
// Notificación de ML: resource = /messages/<id> (o el id solo).
async function onNotify(b) {
  const acc = accOf(b.user_id); if (!acc) return;
  const id = String(b.resource || '').split('/').filter(Boolean).pop();
  let pack = null;
  if (id) {
    const r = await get(acc, `/messages/${id}?tag=post_sale`).catch(() => null);
    const d = r && r.ok ? (Array.isArray(r.data?.messages) ? r.data.messages[0] : r.data) : null;
    const res = d ? (d.message_resources || []) : [];
    pack = pick((res.find(x => x.name === 'packs') || res.find(x => x.name === 'orders') || {}).id);
  }
  if (!pack) { await syncAccount(acc); return; }
  const fresh = await fetchConv(acc, pack);
  const c = convs()[keyOf(acc.user_id, pack)];
  I().webhook_at = now(); store.saveInbox();
  await notify(c, fresh);
}
// Repaso: los sin leer de cada cuenta (según ML).
async function syncAccount(acc) {
  const r = await get(acc, `/messages/unread?role=seller&tag=post_sale`);
  if (!r.ok) throw new Error(r.data?.message || 'error ' + r.status);
  const list = (r.data.results || []).map(x => (String(x.resource || '').match(/packs\/(\d+)/) || [])[1]).filter(Boolean).slice(0, 40);
  for (const pack of list) {
    try { const fresh = await fetchConv(acc, pack); await notify(convs()[keyOf(acc.user_id, pack)], fresh); } catch (e) { /* sigue con las demás */ }
  }
  return list.length;
}
let syncing = null;
function syncAll() {
  if (syncing) return syncing;
  syncing = (async () => {
    const errors = [];
    for (const acc of store.getAccounts()) {
      if (acc.needs_reconnect) continue;
      try { await syncAccount(acc); } catch (e) { errors.push(`${acc.nickname || acc.user_id}: ${e.message}`); }
    }
    prune();
    I().last_sync = now(); I().errors = errors; store.saveInbox();
    return errors;
  })().finally(() => { syncing = null; });
  return syncing;
}
function prune() {
  const lim = new Date(Date.now() - KEEP_DAYS * 86400e3).toISOString();
  const all = Object.values(convs()).sort((a, b) => String(b.last_at).localeCompare(String(a.last_at)));
  all.forEach((c, i) => { if ((i >= 500 || String(c.last_at) < lim) && !unreadOf(c)) delete convs()[c.key]; });
}
function list(account) {
  const out = Object.values(convs()).filter(c => !account || c.account_id === String(account)).map(c => {
    const last = (c.messages || [])[c.messages.length - 1] || {};
    return { key: c.key, account: c.account, account_id: c.account_id, pack_id: c.pack_id, order: c.order, place: placeOf(c), unread: unreadOf(c), blocked: c.blocked,
      last_at: c.last_at, last_text: last.text || '', last_mine: !!last.mine, waiting: c.last_from_buyer, count: (c.messages || []).length };
  }).sort((a, b) => String(b.last_at).localeCompare(String(a.last_at)));
  return { items: out, last_sync: I().last_sync || null, webhook_at: I().webhook_at || null, errors: I().errors || [] };
}
function count() {
  const all = Object.values(convs());
  return { unread: all.reduce((n, c) => n + unreadOf(c), 0), waiting: all.filter(c => c.last_from_buyer).length };
}
async function open(key, refresh) {
  const c = convs()[key]; if (!c) throw new Error('No encontré esa conversación.');
  const acc = accOf(c.account_id);
  if (refresh && acc) await fetchConv(acc, c.pack_id).catch(() => {});
  const cc = convs()[key];
  if (acc) await fillPlace(acc, cc).catch(() => {});
  cc.seen_at = now(); store.saveInbox();
  return { conv: { ...cc, place: placeOf(cc), place_err: placeOf(cc) ? '' : (cc.order && cc.order.place_err) || '' } };
}
async function reply(key, text, by) {
  text = String(text || '').trim();
  if (!text) throw new Error('El mensaje está vacío.');
  if (text.length > MAX_TEXT) throw new Error(`Mercado Libre deja mandar hasta ${MAX_TEXT} caracteres por mensaje (tenés ${text.length}).`);
  const c = convs()[key]; if (!c) throw new Error('No encontré esa conversación.');
  const acc = accOf(c.account_id); if (!acc) throw new Error('La cuenta no está conectada.');
  const buyer = (c.order && c.order.buyer_id) || ((c.messages || []).find(m => !m.mine) || {}).from;
  if (!buyer) throw new Error('No encontré al comprador de esta venta.');
  const r = await post(acc, `/messages/packs/${c.pack_id}/sellers/${acc.user_id}?tag=post_sale`, { from: { user_id: Number(acc.user_id) }, to: { user_id: Number(buyer) }, text });
  if (!r.ok) {
    const m = r.data?.message || r.data?.error || 'error ' + r.status;
    throw new Error(/blocked|bloque/i.test(m) ? 'Mercado Libre bloqueó la conversación de esta venta: no se puede responder.' : 'Mercado Libre no aceptó el mensaje: ' + m);
  }
  await fetchConv(acc, c.pack_id).catch(() => {});
  const cc = convs()[key]; cc.seen_at = now(); cc.replied_by = by || ''; store.saveInbox();
  return { conv: { ...cc, place: placeOf(cc) } };
}
module.exports = { onNotify, syncAll, list, count, open, reply, MAX_TEXT };
