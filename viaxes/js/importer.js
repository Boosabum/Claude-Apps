// Importar unha viaxe desde JSON. Acepta dous formatos:
//  1. Viaxe (fácil de escribir a man): { "trip": {...}, "events": [...], "payments": [...], "carry": [...], "buy": [...], "docs": [...], "tasks": [...] }
//     Substitúe a viaxe actual. O formato está no README.
//  2. Copia de seguridade de Roteiro ("Exportar JSON"): { "items": {...} }. Fusiónase coa viaxe actual.
import { uid, validISO } from './utils.js';
import { data, save, resetAll, importBackup, TRIP_DEFAULTS } from './store.js';
import { KINDS, DOC_KINDS, CARRY_CATS } from './logic.js';

export const isTripFile = (o) => !!o && typeof o === 'object' && !o.items && (o.trip || o.events || o.payments || o.carry);

const TRIP_KEYS = Object.keys(TRIP_DEFAULTS).filter((k) => k !== 'u');
const EVENT_KEYS = ['kind', 'by', 'title', 'date', 'time', 'endDate', 'endTime', 'from', 'to', 'place', 'ref', 'notes', 'km', 'mins', 'tolls', 'checkinH', 'deposit'];
const time = (v) => (/^\d{1,2}:\d{2}$/.test(String(v || '')) ? String(v).padStart(5, '0') : '');
const date = (v) => (validISO(v) ? v : '');
const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? '' : Number(v));
const str = (v) => (v == null ? '' : String(v).trim());

function pick(src, keys) {
  const out = {};
  for (const k of keys) if (src[k] != null && src[k] !== '') out[k] = src[k];
  return out;
}

/** Comproba e converte o ficheiro. Lanza un erro en galego se algo non encaixa. */
function parse(o) {
  const errors = [];
  const t = { ...pick(o.trip || {}, TRIP_KEYS) };
  if (t.start && !validISO(t.start)) errors.push('trip.start debe ser AAAA-MM-DD');
  if (t.end && !validISO(t.end)) errors.push('trip.end debe ser AAAA-MM-DD');
  if (t.fuelL100 != null) t.fuelL100 = num(t.fuelL100);
  if (t.fuelPrice != null) t.fuelPrice = num(t.fuelPrice);

  const items = [];
  const list = (k) => (Array.isArray(o[k]) ? o[k] : []);
  list('events').forEach((e, i) => {
    if (!str(e.title)) return errors.push(`events[${i}] non ten title`);
    if (!validISO(e.date)) return errors.push(`events[${i}] (${e.title}): date debe ser AAAA-MM-DD`);
    const ev = pick(e, EVENT_KEYS);
    items.push({
      ...ev,
      type: 'event',
      kind: KINDS[e.kind] ? e.kind : 'other',
      by: e.by === 'axencia' ? 'axencia' : 'eu',
      time: time(e.time),
      endTime: time(e.endTime),
      endDate: date(e.endDate),
      km: num(e.km),
      mins: num(e.mins),
      tolls: num(e.tolls),
      checkinH: num(e.checkinH),
      deposit: num(e.deposit),
    });
  });
  list('payments').forEach((p, i) => {
    if (!str(p.title)) return errors.push(`payments[${i}] non ten title`);
    items.push({ type: 'pay', kind: p.kind === 'cancel' ? 'cancel' : 'pay', title: str(p.title), amount: num(p.amount), due: date(p.due), paid: p.paid ? true : '', ref: str(p.ref), notes: str(p.notes) });
  });
  list('carry').forEach((c) => {
    const title = typeof c === 'string' ? c : str(c.title);
    if (!title) return;
    const cat = CARRY_CATS.includes(c.cat) ? c.cat : 'Outros';
    items.push({ type: 'carry', title, cat, done: c.done ? true : '' });
  });
  list('buy').forEach((b) => {
    const title = typeof b === 'string' ? b : str(b.title);
    if (title) items.push({ type: 'buy', title, price: num(b.price), by: date(b.by), atDest: b.atDest ? true : '', done: b.done ? true : '' });
  });
  list('docs').forEach((d) => {
    if (!str(d.title)) return;
    items.push({ type: 'doc', kind: DOC_KINDS[d.kind] ? d.kind : 'other', title: str(d.title), expires: date(d.expires), notes: str(d.notes) });
  });
  list('tasks').forEach((t2) => {
    const title = typeof t2 === 'string' ? t2 : str(t2.title);
    if (title) items.push({ type: 'task', title, due: date(t2.due), notes: str(t2.notes), done: t2.done ? true : '' });
  });
  if (errors.length) throw new Error(`O ficheiro ten erros:\n${errors.slice(0, 6).join('\n')}`);
  return { trip: t, items };
}

/** Importa texto JSON. Devolve un resumo para mostrar. */
export function importJSON(text, { confirmReplace = () => true } = {}) {
  let o;
  try {
    o = JSON.parse(text);
  } catch {
    throw new Error('Non é JSON válido. Revisa comas e comiñas.');
  }
  if (o && typeof o === 'object' && o.items) {
    importBackup(o);
    save();
    return 'Copia de seguridade fusionada coa viaxe actual.';
  }
  if (!isTripFile(o)) throw new Error('Non recoñezo o formato. Mira o exemplo no README.');
  const parsed = parse(o);
  const hasData = !!data.trip.start || Object.values(data.items).some((i) => !i.del);
  if (hasData && !confirmReplace()) return null;
  resetAll();
  const now = Date.now();
  data.trip = { ...TRIP_DEFAULTS, ...parsed.trip, u: now };
  for (const it of parsed.items) {
    const id = uid();
    const clean = { id, u: now };
    for (const [k, v] of Object.entries(it)) if (v !== '' && v != null) clean[k] = v;
    data.items[id] = clean;
  }
  save();
  const n = (t) => parsed.items.filter((i) => i.type === t).length;
  return `Viaxe importada: ${n('event')} no programa, ${n('pay')} pagos, ${n('carry')} para levar, ${n('task')} tarefas.`;
}
