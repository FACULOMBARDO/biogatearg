// Antigüedad del stock en Full, riesgo de descarte y vencimientos.
// Mercado Libre no informa por API la antigüedad ni el vencimiento de cada unidad: se calcula con los ingresos al depósito
// (operaciones "inbound_reception") suponiendo que primero se venden las unidades más viejas (como hace Full).
// Reglas de Full: cargo mensual por stock antiguo desde 2 meses (60 días) en suplementos/supermercado, como en las cuentas de Biogate; descarte de productos sin ventas en 90 días
// (te avisan y quedan 30 días más); descarte de lo que lleva 30 días "no apto"; perecederos con menos de 30 días de vencimiento.
const store = require('./store');
const { get } = require('./ml');

const DAY = 86400000;
const iso = (d) => new Date(d).toISOString().slice(0, 10);

// Operaciones del depósito de un Código ML en una ventana de hasta 60 días (máximo que permite Mercado Libre).
// Mercado Libre limita mucho esta consulta (error 429 "over quota"): se va de a una, despacio, y se reintenta.
const CACHE_V = 2; // subir si cambia el cálculo, para volver a consultar
const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function window60(acc, inv, from, to) {
  const out = [];
  let scroll = '';
  for (let page = 0; page < 10; page++) {
    let r;
    for (let t = 0; t < 5; t++) {
      r = await get(acc, `/stock/fulfillment/operations/search?seller_id=${acc.user_id}&inventory_id=${encodeURIComponent(inv)}&date_from=${iso(from)}&date_to=${iso(to)}&limit=1000${scroll ? '&scroll=' + encodeURIComponent(scroll) : ''}`);
      if (r.status !== 429) break;
      await wait(2000 * (t + 1));
    }
    if (!r.ok) { const e = new Error(r.status === 429 ? 'Mercado Libre pidió esperar (demasiadas consultas); probá de nuevo en unos minutos' : `${r.status} ${(r.data && (r.data.message || r.data.error)) || ''}`.trim()); e.status = r.status; throw e; }
    const res = (r.data && r.data.results) || [];
    out.push(...res);
    scroll = r.data && r.data.paging ? r.data.paging.scroll : null;
    if (!res.length || !scroll) break;
  }
  await wait(350);
  return out;
}
const T = (o) => String(o.type || '').toUpperCase();
// Movimientos que Mercado Libre cuenta como unidades nuevas en el depósito (ingresos, ajustes que suman y devoluciones)
const ARRIVAL = (o) => /^(INBOUND_RECEPTION|AJUSTEMENT|ADJUSTMENT|AJUSTMENT|SALE_RETURN)$/.test(T(o));

// Para un Código ML: ingresos que explican las unidades que hay hoy (yendo hacia atrás de a 60 días, hasta ~14 meses)
// y la última venta. Solo se pide lo necesario para no gastar consultas.
async function forInventory(acc, inv, units) {
  const now = Date.now();
  const ops = [];
  let inQty = 0, lastSale = null;
  for (let end = now, n = 0; n < 8; n++, end -= 60 * DAY) {
    const from = end - 59 * DAY;
    const res = await window60(acc, inv, new Date(from), new Date(end));
    ops.push(...res);
    if (!lastSale) { const s = res.filter(o => T(o) === 'SALE_CONFIRMATION').map(o => o.date_created).sort().pop(); if (s) lastSale = s; }
    inQty = inboundsFrom(ops).reduce((a, x) => a + x.qty, 0);
    // Ya alcanzan los ingresos para explicar el stock actual y sabemos la última venta (o pasaron 120 días)
    if (inQty >= units && (lastSale || n >= 1)) break;
  }
  return { inbounds: inboundsFrom(ops), last_sale: lastSale };
}
// Unidades que entraron en cada ingreso = cuánto subió el total del depósito con esa operación
function inboundsFrom(ops) {
  const list = ops.slice().sort((a, b) => String(a.date_created).localeCompare(String(b.date_created)));
  const out = [];
  let prev = null;
  for (const o of list) {
    const total = Number(o.result && o.result.total);
    if (ARRIVAL(o)) {
      const before = prev !== null ? prev : T(o) === 'INBOUND_RECEPTION' ? 0 : total;
      const q = Number.isFinite(total) ? total - before : Number(o.detail && o.detail.available_quantity) || 0;
      if (q > 0) out.push({ date: o.date_created, qty: q });
    }
    if (Number.isFinite(total)) prev = total;
  }
  return out;
}

// Lo ya consultado se guarda: Mercado Libre limita estas consultas, así que cada actualización
// solo pide lo que falta o lo que tiene más de 12 horas (y si ML corta, la próxima sigue desde ahí).
async function forAccount(acc, list) {
  const full = store.getFull() || {};
  const cache = full.age_cache || {};
  const inbounds = {}, last_sale = {};
  let failed = 0, lastErr = '', stopped = false;
  const fresh = (c, g) => c && c.v === CACHE_V && Date.now() - new Date(c.at) < 12 * 3600e3 && c.units === (Number(g.available) || 0) + (Number(g.not_available) || 0);
  const order = list.slice().sort((a, b) => (cache[a.inventory_id] ? new Date(cache[a.inventory_id].at) : 0) - (cache[b.inventory_id] ? new Date(cache[b.inventory_id].at) : 0));
  for (const g of order) {
    const c = cache[g.inventory_id];
    const units = (Number(g.available) || 0) + (Number(g.not_available) || 0);
    if (fresh(c, g) || stopped) { if (c) { inbounds[g.inventory_id] = c.inbounds; last_sale[g.inventory_id] = c.last_sale; } else failed++; continue; }
    try {
      const r = await forInventory(acc, g.inventory_id, units);
      inbounds[g.inventory_id] = r.inbounds; last_sale[g.inventory_id] = r.last_sale;
      cache[g.inventory_id] = { v: CACHE_V, inbounds: r.inbounds, last_sale: r.last_sale, units, at: new Date().toISOString() };
    } catch (e) {
      lastErr = e.message;
      if (c) { inbounds[g.inventory_id] = c.inbounds; last_sale[g.inventory_id] = c.last_sale; } else failed++;
      if (e.status === 429) stopped = true;
    }
  }
  return { inbounds, last_sale, cache, failed, error: lastErr };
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

// De fondo (cada 20 minutos): completa de a poco la antigüedad que falte o esté vieja, sin pasarse del límite de ML
let ticking = false;
async function tick(max = 6) {
  if (ticking) return 0;
  const f = JSON.parse(JSON.stringify(store.getFull() || {}));
  const invs = (f.inventories || []).filter(g => !g.error && (g.available || 0) + (g.not_available || 0) > 0);
  if (!invs.length) return 0;
  ticking = true;
  let done = 0;
  try {
    f.age_cache = f.age_cache || {};
    const stale = (g) => { const c = f.age_cache[g.inventory_id]; return !c || c.v !== CACHE_V || Date.now() - new Date(c.at) > 12 * 3600e3 || c.units !== (g.available || 0) + (g.not_available || 0); };
    const todo = invs.filter(stale).slice(0, max);
    for (const g of todo) {
      const acc = store.getAccounts().find(a => String(a.user_id) === String(g.account_id)); if (!acc) continue;
      try {
        const units = (g.available || 0) + (g.not_available || 0);
        const r = await forInventory(acc, g.inventory_id, units);
        f.age_cache[g.inventory_id] = { v: CACHE_V, inbounds: r.inbounds, last_sale: r.last_sale, units, at: new Date().toISOString() };
        done++;
      } catch (e) { if (e.status === 429) break; }
    }
    if (done) {
      // Se vuelve a leer lo guardado por si se actualizó mientras tanto: solo se toca la antigüedad
      const cur = store.getFull() || {};
      cur.age_cache = { ...(cur.age_cache || {}), ...f.age_cache };
      store.saveFull(cur);
    }
  } finally { ticking = false; }
  return done;
}

function progress() {
  const f = store.getFull() || {}; const c = f.age_cache || {};
  const invs = (f.inventories || []).filter(g => !g.error && (g.available || 0) + (g.not_available || 0) > 0);
  return { total: invs.length, known: invs.filter(g => c[g.inventory_id] && c[g.inventory_id].v === CACHE_V).length, running: ticking };
}
// Para mostrar: la antigüedad guardada de cada Código ML
function withAge(g) {
  const c = ((store.getFull() || {}).age_cache || {})[g.inventory_id];
  return c && c.v === CACHE_V ? { ...g, inbounds: c.inbounds, last_sale_at: c.last_sale, sales_ok: true } : { ...g, inbounds: undefined, last_sale_at: null, sales_ok: false };
}

module.exports = { progress, withAge, inboundsFrom, tick, forAccount, analyze, setExpiry, BUCKETS, CHARGE_DAYS };
