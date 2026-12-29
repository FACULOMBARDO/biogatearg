// Control de despacho: compara lo que Mercado Libre muestra como despachado hoy (Flex, Colecta, Places,
// Correo / centro de envíos) con lo que se escaneó en el panel, y muestra el estado de cada envío.
const store = require('./store');
const ml = require('./ml');
const kv = require('./kv');
const { get, pick } = ml;

const DAYS = 7;
const TYPE = { self_service: 'Flex', cross_docking: 'Colecta', xd_drop_off: 'Places', drop_off: 'Centro de envíos / Correo' };
const ST = { ready_to_ship: 'Listo para despachar', shipped: 'En camino', delivered: 'Entregado', not_delivered: 'No entregado', cancelled: 'Cancelado', handling: 'Preparando', pending: 'Pendiente' };
const OUT = new Set(['dropped_off', 'picked_up', 'in_hub', 'in_transit', 'in_packing_list', 'authorized_by_carrier']);
const dayBA = (d) => new Date(new Date(d).getTime() - 3 * 3600e3).toISOString().slice(0, 10);
const now = () => new Date().toISOString();

async function pool(list, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; await fn(list[k], k); } }));
}
async function getRetry(acc, path) {
  let r = null;
  for (let i = 0; i < 4; i++) {
    r = await get(acc, path).catch(e => ({ ok: false, status: 0, data: { message: e.message } }));
    if (r.ok || (r.status && r.status !== 429 && r.status < 500)) return r;
    await new Promise(ok => setTimeout(ok, 700 * 2 ** i));
  }
  return r;
}

// Cache de envíos ya cerrados (entregados, cancelados o despachados otro día): no se vuelven a pedir.
let mem = null;
async function loadCache() {
  if (mem) return mem;
  mem = {};
  if (kv.enabled) { try { mem = JSON.parse(await kv.cmd('GET', 'bg:dispcache') || '{}') || {}; } catch { mem = {}; } }
  return mem;
}
async function saveCache() {
  const lim = Date.now() - (DAYS + 2) * 86400e3;
  for (const [k, v] of Object.entries(mem || {})) if (new Date(v.at).getTime() < lim) delete mem[k];
  if (kv.enabled) await kv.cmd('SET', 'bg:dispcache', JSON.stringify(mem), 'EX', 7 * 86400).catch(() => {});
}

function label(s) {
  if (s.status === 'ready_to_ship' && s.substatus === 'printed') return 'Listo para despachar (etiqueta impresa)';
  if (s.status === 'ready_to_ship' && s.substatus === 'ready_to_print') return 'Listo para despachar (falta imprimir)';
  if (s.status === 'shipped' && s.substatus === 'out_for_delivery') return 'En camino (en reparto)';
  if (s.status === 'ready_to_ship' && s.substatus === 'dropped_off') return 'Despachado (entregado en el centro de envíos)';
  if (s.status === 'ready_to_ship' && s.substatus === 'picked_up') return 'Despachado (lo retiró Mercado Libre)';
  if (s.status === 'ready_to_ship' && OUT.has(s.substatus)) return 'Despachado';
  return ST[s.status] || s.status || '?';
}

async function forAccount(acc, cache, today, scannedIds) {
  const from = new Date(Date.now() - DAYS * 86400e3).toISOString().replace('Z', '-00:00');
  const byShip = new Map();
  for (let offset = 0; offset < 2000; offset += 50) {
    const r = await getRetry(acc, `/orders/search?seller=${acc.user_id}&order.date_created.from=${encodeURIComponent(from)}&sort=date_desc&limit=50&offset=${offset}`);
    if (!r.ok) throw new Error(r.data?.message || 'error ' + r.status);
    for (const o of r.data.results || []) {
      if (o.status === 'cancelled') continue;
      const sid = String(pick(o.shipping?.id) || ''); if (!sid) continue;
      const cur = byShip.get(sid) || { orders: [], items: [] };
      cur.orders.push(String(o.id)); cur.pack_id = cur.pack_id || pick(o.pack_id); cur.buyer = cur.buyer || pick(o.buyer?.nickname); cur.date = cur.date || o.date_created;
      for (const i of o.order_items || []) cur.items.push(`${i.quantity || 1}x ${i.item?.title || ''}`.trim());
      byShip.set(sid, cur);
    }
    if (offset + 50 >= (r.data.paging?.total || 0)) break;
  }
  const rows = [];
  await pool([...byShip.keys()], 4, async (sid) => {
    let s = cache[sid];
    const closed = s && (s.type === 'fulfillment' || ['delivered', 'cancelled', 'not_delivered'].includes(s.status) || (s.shipped_at && dayBA(s.shipped_at) < today));
    if (!closed || scannedIds.has(sid)) {
      const r = await getRetry(acc, `/shipments/${sid}`);
      if (r && r.ok) {
        const sh = r.data, h = sh.status_history || {};
        // Despachado = salió (shipped) o ya lo dejaste en el centro de envíos / lo retiró ML (dropped_off, picked_up...).
        // La hora de despacho es cuando lo dejaste en el centro / lo retiró ML (la primera vez); si no hay, cuando pasó a "en camino".
        const hist = sh.substatus_history || [];
        const out = hist.find(x => ['dropped_off', 'picked_up'].includes(x.substatus)) || hist.find(x => OUT.has(x.substatus)) || hist.find(x => x.status === 'shipped');
        s = cache[sid] = {
          at: now(), type: pick(sh.logistic_type, sh.logistic?.type), status: pick(sh.status), substatus: pick(sh.substatus),
          shipped_at: pick(out && out.date, h.date_shipped), delivered_at: pick(h.date_delivered),
          deadline: pick(sh.shipping_option?.estimated_handling_limit?.date, s && s.deadline), city: pick(sh.receiver_address?.city?.name), state: pick(sh.receiver_address?.state?.name),
        };
        if (s.status === 'ready_to_ship' && !s.shipped_at && !s.deadline) {
          const lt = await getRetry(acc, `/shipments/${sid}/lead_time`);
          if (lt && lt.ok) s.deadline = pick(lt.data?.estimated_handling_limit?.date);
        }
      } else if (!s) return;
    }
    if (s.type === 'fulfillment') return;
    const o = byShip.get(sid);
    rows.push({
      account_id: String(acc.user_id), account: acc.nickname || String(acc.user_id), shipment_id: sid, order_id: o.pack_id || o.orders[0],
      buyer: o.buyer || '', items: o.items.join(' | '), sale_date: o.date, type: s.type, type_label: TYPE[s.type] || s.type || '',
      status: s.status, substatus: s.substatus, label: label(s), shipped_at: s.shipped_at || '', delivered_at: s.delivered_at || '',
      deadline: s.deadline || '', city: s.city || '', state: s.state || '',
    });
  });
  return rows;
}

let job = { running: false };
async function check() {
  if (job.running) return view();
  job = { running: true, started_at: now() };
  try {
    const cache = await loadCache();
    const today = dayBA(Date.now());
    const scans = store.getScans().filter(x => x.shipment_id && Date.now() - new Date(x.first_scanned_at || x.scanned_at).getTime() < (DAYS + 1) * 86400e3);
    const scannedIds = new Set(scans.map(x => String(x.shipment_id)));
    const rows = [], errors = [];
    await pool(store.getAccounts(), 3, async (acc) => {
      if (acc.needs_reconnect) { errors.push(`${acc.nickname || acc.user_id}: hay que volver a conectar la cuenta`); return; }
      try { rows.push(...await forAccount(acc, cache, today, scannedIds)); } catch (e) { errors.push(`${acc.nickname || acc.user_id}: ${e.message}`); }
    });
    await saveCache();
    const scanOf = new Map(scans.map(x => [String(x.shipment_id), x.first_scanned_at || x.scanned_at]));
    // Solo lo que importa hoy: lo que sigue por despachar, lo que salió hoy y lo escaneado en estos días.
    const keep = rows.filter(r => (r.status === 'ready_to_ship' && !r.shipped_at) || (r.shipped_at && dayBA(r.shipped_at) === today) || scanOf.has(r.shipment_id))
      .map(r => ({ ...r, scanned_at: scanOf.get(r.shipment_id) || '' }));
    const v = { at: now(), day: today, rows: keep, errors };
    store.saveSettings({ dispatch: v });
    return v;
  } finally { job.running = false; }
}
function scanTimes(x) {
  if (x.scan_times && x.scan_times.length) return x.scan_times;
  const f = x.first_scanned_at || x.scanned_at;
  return [f, ...((x.scan_count || 0) >= 2 && x.scanned_at && x.scanned_at !== f ? [x.scanned_at] : [])].filter(Boolean);
}
function view() {
  const v = store.getSettings().dispatch || { rows: [] };
  // El escaneo se re-mira en el momento (si escaneaste recién, ya cuenta).
  const scans = store.getScans().filter(x => x.shipment_id), scanOf = new Map(scans.map(x => [String(x.shipment_id), x.first_scanned_at || x.scanned_at]));
  const timesOf = new Map(scans.map(x => [String(x.shipment_id), scanTimes(x)]));
  return { ...v, rows: (v.rows || []).map(r => ({ ...r, scanned_at: scanOf.get(r.shipment_id) || '', scan_times: timesOf.get(r.shipment_id) || [] })), running: job.running, today: dayBA(Date.now()) };
}
// Estado de ML de cada envío escaneado (para mostrarlo en Envíos Flex).
function statusMap() {
  const out = {};
  for (const r of (store.getSettings().dispatch || {}).rows || []) out[r.shipment_id] = { status: r.shipped_at && r.status === 'ready_to_ship' ? 'shipped' : r.status, label: r.label };
  return out;
}

module.exports = { check, view, statusMap, TYPE };
