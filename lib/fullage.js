// Antigüedad del stock en Full, riesgo de descarte y vencimientos.
// Mercado Libre no informa por API la antigüedad ni el vencimiento de cada unidad: se calcula con los ingresos al depósito
// (operaciones "inbound_reception") suponiendo que primero se venden las unidades más viejas (como hace Full).
// Reglas de Full: cargo mensual por stock antiguo desde 2 meses (60 días) en suplementos/supermercado, como en las cuentas de Biogate; descarte de productos sin ventas en 90 días
// (te avisan y quedan 30 días más); descarte de lo que lleva 30 días "no apto"; perecederos con menos de 30 días de vencimiento.
const store = require('./store');
const { get } = require('./ml');

const DAY = 86400000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);

// Operaciones del depósito de una cuenta, en ventanas de 60 días (máximo que permite Mercado Libre).
// Mercado Libre exige indicar los Códigos ML (inventory_id): se piden de a varios juntos y, si no lo acepta, de a uno.
async function opsFor(acc, type, days, invParam) {
  const out = [];
  const now = Date.now();
  for (let end = now; end > now - days * DAY; end -= 60 * DAY) {
    const from = Math.max(end - 60 * DAY + DAY, now - days * DAY);
    let scroll = '';
    for (let page = 0; page < 30; page++) {
      const r = await get(acc, `/stock/fulfillment/operations/search?seller_id=${acc.user_id}&inventory_id=${encodeURIComponent(invParam)}&type=${type}&date_from=${iso(from)}&date_to=${iso(end)}&limit=1000${scroll ? '&scroll=' + encodeURIComponent(scroll) : ''}`);
      if (!r.ok) { const e = new Error(`${r.status} ${(r.data && (r.data.message || r.data.error)) || ''}`.trim()); e.status = r.status; throw e; }
      const res = (r.data && r.data.results) || [];
      out.push(...res);
      scroll = r.data && r.data.paging ? r.data.paging.scroll : r.data && r.data.scroll;
      if (!res.length || !scroll) break;
    }
  }
  return out;
}
let chunkOk = true;
async function ops(acc, type, days, invIds) {
  const out = [];
  const ids = [...new Set(invIds.filter(Boolean))];
  if (chunkOk) {
    try {
      for (let i = 0; i < ids.length; i += 10) out.push(...await opsFor(acc, type, days, ids.slice(i, i + 10).join(',')));
      return out;
    } catch (e) { if (e.status !== 400) throw e; chunkOk = false; out.length = 0; }
  }
  let next = 0;
  const worker = async () => { while (next < ids.length) { const id = ids[next++]; out.push(...await opsFor(acc, type, days, id)); } };
  await Promise.all([worker(), worker(), worker()]);
  return out;
}
const qtyOf = (o) => {
  const d = o.detail || {};
  const q = (Number(d.available_quantity) || 0) + (Number(d.not_available_quantity) || 0);
  return q > 0 ? q : Math.abs(Number(d.quantity ?? d.total ?? 0)) || 0;
};

// Ingresos (últimos ~14 meses) y última venta (últimos 120 días) de cada Código ML de la cuenta
async function forAccount(acc, invIds) {
  const inb = await ops(acc, 'inbound_reception', 430, invIds);
  const inbounds = {};
  for (const o of inb) {
    const q = qtyOf(o); if (!o.inventory_id || !(q > 0)) continue;
    (inbounds[o.inventory_id] = inbounds[o.inventory_id] || []).push({ date: o.date_created, qty: q });
  }
  const last_sale = {}; let sales_ok = false;
  try {
    for (const o of await ops(acc, 'sale_confirmation', 120, invIds)) {
      if (o.inventory_id && (!last_sale[o.inventory_id] || o.date_created > last_sale[o.inventory_id])) last_sale[o.inventory_id] = o.date_created;
    }
    sales_ok = true;
  } catch { /* sin dato de ventas: no se calcula el descarte por falta de ventas */ }
  return { inbounds, last_sale, sales_ok, any_inbound: inb.length > 0 };
}

const CHARGE_DAYS = 60; // desde acá Mercado Libre cobra stock antiguo
const BUCKETS = [['m2', 0, 60, 'Hasta 2 meses'], ['m4', 60, 120, 'De 2 a 4 meses'], ['m6', 120, 180, 'De 4 a 6 meses'], ['m12', 180, 365, 'De 6 a 12 meses'], ['m12p', 365, 1e9, 'Más de 12 meses']];

// Calcula todo para un Código ML (se hace al pedir la pantalla, así los días están siempre al día)
function analyze(g, now = Date.now()) {
  const units = (Number(g.available) || 0) + (Number(g.not_available) || 0);
  const out = { units, buckets: { m2: 0, m4: 0, m6: 0, m12: 0, m12p: 0 }, age_known: false, unknown_age: 0, lots: [], charged: 0, soon_charge: 0, next_charge_days: null, oldest_days: null };
  const inb = (g.inbounds || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (g.inbounds) {
    out.age_known = true;
    let left = units;
    for (const x of inb) {
      if (left <= 0) break;
      const q = Math.min(left, x.qty); left -= q;
      out.lots.push({ date: x.date, qty: q, days: Math.floor((now - new Date(x.date)) / DAY) });
    }
    out.unknown_age = left; // ingresó hace más de 14 meses (o Mercado Libre no lo informó)
  }
  for (const l of out.lots) {
    const b = BUCKETS.find(([, a, z]) => l.days >= a && l.days < z); out.buckets[b[0]] += l.qty;
    if (l.days >= CHARGE_DAYS) out.charged += l.qty;
    else if (l.days >= CHARGE_DAYS - 30) out.soon_charge += l.qty;
    if (l.days < CHARGE_DAYS) { const d = CHARGE_DAYS - l.days; if (out.next_charge_days === null || d < out.next_charge_days) out.next_charge_days = d; }
    out.oldest_days = Math.max(out.oldest_days || 0, l.days);
  }
  if (out.unknown_age) { out.buckets.m12p += out.unknown_age; out.charged += out.unknown_age; }
  // Sin ventas: descarte a los 90 días sin vender + 30 de aviso
  const last = g.last_sale_at ? new Date(g.last_sale_at) : null;
  out.days_since_sale = last ? Math.floor((now - last) / DAY) : null;
  const firstIn = inb.length ? new Date(inb[inb.length - 1].date) : null;
  if (units > 0 && g.sales_ok) {
    const ref = last || firstIn; // si nunca vendió en el período, se cuenta desde que entró
    if (ref) { const d = Math.floor((now - ref) / DAY); out.no_sale_days = d; out.discard_no_sale_days = d >= 90 ? Math.max(0, 120 - d) : null; out.no_sale_warn_in = d < 90 ? 90 - d : 0; }
  }
  // Vencimientos cargados a mano: Mercado Libre puede descartar cuando faltan 30 días para vencer
  const exp = ((store.getSettings().full_exp || {})[g.inventory_id] || []).filter(e => e.date);
  out.expiry = exp.map(e => { const dv = Math.floor((new Date(e.date + 'T12:00:00') - now) / DAY); return { ...e, days_to_expiry: dv, days_to_discard: dv - 30 }; }).sort((a, b) => a.days_to_discard - b.days_to_discard);
  out.expiry_discard_days = out.expiry.length ? out.expiry[0].days_to_discard : null;
  // Urgencia (días hasta lo primero que pasa) y qué hacer
  const cands = [];
  if (false && out.expiry_discard_days !== null) cands.push({ days: out.expiry_discard_days, what: 'vence', text: out.expiry_discard_days <= 0 ? 'Mercado Libre ya lo puede tirar por vencimiento' : `en ${out.expiry_discard_days} días ML lo puede tirar por vencimiento` });
  if (out.discard_no_sale_days !== null && out.discard_no_sale_days !== undefined) cands.push({ days: out.discard_no_sale_days, what: 'sin_ventas', text: `${out.no_sale_days} días sin ventas: descarte en ~${out.discard_no_sale_days} días` });
  if ((g.not_available || 0) > 0) cands.push({ days: 30, what: 'no_apto', text: `${g.not_available} u. no aptas: si siguen 30 días así, ML las descarta` });
  if (out.charged > 0) cands.push({ days: 0, what: 'cargo', text: `${out.charged} u. ya pagan stock antiguo` });
  else if (out.next_charge_days !== null && out.next_charge_days <= 30) cands.push({ days: out.next_charge_days, what: 'cargo_pronto', text: `en ${out.next_charge_days} días empiezan a pagar stock antiguo` });
  cands.sort((a, b) => a.days - b.days);
  out.alert = cands[0] || null;
  out.alerts = cands;
  out.level = !cands.length ? 'ok' : cands[0].days <= 15 ? 'red' : cands[0].days <= 45 ? 'yellow' : 'ok';
  const acts = [];
  if (cands.some(c => ['vence', 'sin_ventas', 'cargo', 'cargo_pronto'].includes(c.what) && c.days <= 45)) acts.push('Bajá el precio o sumalo a una promo para venderlo rápido');
  if (cands.some(c => (c.what === 'vence' && c.days <= 15) || (c.what === 'sin_ventas' && c.days <= 15))) acts.push('Si no llega a venderse, pedí el retiro en Mercado Libre (Control de stock → Retirar)');
  if (cands.some(c => c.what === 'no_apto')) acts.push('Revisá las no aptas en Control de stock y retiralas o descartalas');
  if (out.charged > 0 && !acts.length) acts.push('Retirá o vendé estas unidades para dejar de pagar stock antiguo');
  out.actions = acts;
  return out;
}

function setExpiry(inv, list) {
  const s = store.getSettings(); const all = s.full_exp || {};
  const clean = (Array.isArray(list) ? list : []).map(e => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')) ? e.date : '', qty: Math.max(0, Math.round(Number(e.qty) || 0)) || null, note: String(e.note || '').slice(0, 80) })).filter(e => e.date).slice(0, 10);
  if (clean.length) all[String(inv)] = clean; else delete all[String(inv)];
  store.saveSettings({ full_exp: all });
  return clean;
}

module.exports = { forAccount, analyze, setExpiry, BUCKETS, CHARGE_DAYS };
