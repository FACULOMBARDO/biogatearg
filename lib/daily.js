// Resumen del día al celular (21 h de Argentina): ventas de Mercado Libre y la web,
// preguntas y mensajes sin responder, reclamos, stock y opiniones malas.
const store = require('./store');
const AR = 'America/Argentina/Buenos_Aires';
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: AR });
const hourAR = () => Number(new Date().toLocaleString('en-US', { timeZone: AR, hour: '2-digit', hour12: false })) % 24;
const money = (n) => '$ ' + Math.round(Number(n) || 0).toLocaleString('es-AR');
const SEND_HOUR = 21;

function build(day = today()) {
  const ml = store.getSales(day, day).filter(s => !s.cancelled);
  const mlGross = ml.reduce((t, s) => t + (Number(s.gross) || 0), 0), mlNet = ml.reduce((t, s) => t + (Number(s.net) || 0), 0);
  const packs = new Set(ml.map(s => s.pack_id || s.order_id)).size;
  const byAcc = {}; for (const s of ml) byAcc[s.account_nickname || s.account_id] = (byAcc[s.account_nickname || s.account_id] || 0) + (Number(s.gross) || 0);
  const web = Object.values((store.getWoo() || {}).orders || {}).filter(o => o.counted && new Date(o.date).toLocaleDateString('sv-SE', { timeZone: AR }) === day);
  const webTotal = web.reduce((t, o) => t + (Number(o.total) || 0), 0);
  const safe = (f, d) => { try { return f(); } catch { return d; } };
  const q = safe(() => require('./questions').count().unanswered, 0);
  const m = safe(() => require('./inbox').count().waiting, 0);
  const cl = safe(() => require('./claims').count(), { opened: 0, to_reply: 0 });
  const sv = safe(() => require('./stockalert').view(), { last_now: [], out_now: [] });
  const rv = safe(() => require('./reviews').view().list.filter(e => e.bad && new Date(e.date).toLocaleDateString('sv-SE', { timeZone: AR }) === day).length, 0);
  return { day, ml: { orders: packs, units: ml.reduce((t, s) => t + (Number(s.qty) || 1), 0), gross: mlGross, net: mlNet, by_account: byAcc }, web: { orders: web.length, total: webTotal },
    total: mlGross + webTotal, questions: q, messages: m, claims: cl, last_unit: sv.last_now.length, out: sv.out_now.length, bad_reviews: rv };
}
function text(d) {
  const lines = [
    `Ventas: ${money(d.total)} (ML ${d.ml.orders} · ${money(d.ml.gross)}${d.web.orders ? ` | Web ${d.web.orders} · ${money(d.web.total)}` : ''})`,
    d.ml.net ? `Neto ML: ${money(d.ml.net)}` : '',
    [d.questions ? `${d.questions} preguntas sin responder` : '', d.messages ? `${d.messages} mensajes para responder` : ''].filter(Boolean).join(' · '),
    d.claims.to_reply ? `${d.claims.to_reply} reclamos para responder (${d.claims.opened} abiertos)` : d.claims.opened ? `${d.claims.opened} reclamos abiertos` : '',
    [d.out ? `${d.out} sin stock` : '', d.last_unit ? `${d.last_unit} con la última unidad` : ''].filter(Boolean).join(' · '),
    d.bad_reviews ? `${d.bad_reviews} opiniones malas hoy` : '',
  ].filter(Boolean);
  return lines.join('\n');
}
async function send(force) {
  const p = store.getPush(), d = build();
  if (!force && p.daily_sent === d.day) return { sent: false };
  if (!force) { p.daily_sent = d.day; store.savePush(); }
  const r = await require('./push').send('daily', { title: `Resumen del día · ${new Date(d.day + 'T12:00:00').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'numeric' })}`, body: text(d), tag: 'daily', url: '/#ventas', ...(force ? { force: true } : { once: 'day:' + d.day }) });
  return { sent: true, result: r, summary: d };
}
// Se llama seguido (cron / panel abierto): manda una vez por día después de las 21 h.
function maybeSend() { if (hourAR() >= SEND_HOUR && store.getPush().daily_sent !== today()) return send(false); return null; }
module.exports = { build, text, send, maybeSend };
