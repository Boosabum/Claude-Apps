// Estado, persistencia local, motor de pagos periódicos y fusión para la sincronización.
import { today, addDays, addMonths, parseISO } from './utils.js';

const KEY = 'finos.v1';

export const DEFAULT_CARDS = ['cats', 'projection', 'upcoming', 'calendar', 'compare', 'hours', 'goals', 'top', 'audit', 'movs'];

export const DEFAULT_CATS = [
  { id: 'c-vivienda', name: 'Vivienda', icon: 'home', color: '#3CE6FF', type: 'expense' },
  { id: 'c-comida', name: 'Comida', icon: 'cart', color: '#FF7AE0', type: 'expense' },
  { id: 'c-transporte', name: 'Transporte', icon: 'car', color: '#FFD166', type: 'expense' },
  { id: 'c-ocio', name: 'Ocio', icon: 'gamepad', color: '#A99BFF', type: 'expense' },
  { id: 'c-cafe', name: 'Café', icon: 'coffee', color: '#E0A96D', type: 'expense' },
  { id: 'c-salud', name: 'Salud', icon: 'heart', color: '#FF6B8A', type: 'expense' },
  { id: 'c-ropa', name: 'Ropa', icon: 'shirt', color: '#7CFFB2', type: 'expense' },
  { id: 'c-tech', name: 'Tecnología', icon: 'chip', color: '#6FA8FF', type: 'expense' },
  { id: 'c-subs', name: 'Suscripciones', icon: 'repeat', color: '#FFB547', type: 'expense' },
  { id: 'c-varios', name: 'Varios', icon: 'dots', color: '#8FA3C7', type: 'expense' },
  { id: 'c-nomina', name: 'Nómina', icon: 'wallet', color: '#7CFFB2', type: 'income' },
  { id: 'c-extra', name: 'Extra', icon: 'star', color: '#FFD166', type: 'income' },
  { id: 'c-otros', name: 'Otros ingresos', icon: 'gift', color: '#3CE6FF', type: 'income' },
];

function defaults() {
  const now = Date.now();
  return {
    v: 1,
    updatedAt: now,
    settings: { budget: 0, salary: 0, hours: 160, theme: 'cyan', u: now },
    // "local" nunca se sube a Drive: preferencias de este dispositivo.
    local: { privacy: false, clientId: '', fileId: '', lastSync: 0, cards: DEFAULT_CARDS.slice(), hidden: [] },
    categories: DEFAULT_CATS.map((c) => ({ ...c, budget: 0, u: now })),
    tx: [],
    subs: [],
    goals: [],
    ach: {},
    deleted: {},
    meta: { logDays: [], eggs: {}, created: now },
  };
}

export let data = null;
const listeners = new Set();

export function load() {
  try {
    data = JSON.parse(localStorage.getItem(KEY));
  } catch {
    data = null;
  }
  if (!data || typeof data !== 'object') data = defaults();
  migrate();
}

function migrate() {
  const d = defaults();
  data.settings = { ...d.settings, ...(data.settings || {}) };
  data.local = { ...d.local, ...(data.local || {}) };
  data.meta = { ...d.meta, ...(data.meta || {}) };
  for (const k of ['tx', 'subs', 'goals']) if (!Array.isArray(data[k])) data[k] = [];
  if (!Array.isArray(data.categories) || !data.categories.length) data.categories = d.categories;
  data.ach ||= {};
  data.deleted ||= {};
  for (const c of DEFAULT_CARDS) if (!data.local.cards.includes(c)) data.local.cards.push(c);
  data.local.cards = data.local.cards.filter((c) => DEFAULT_CARDS.includes(c));
}

export function replaceData(next) {
  data = next;
  migrate();
}

/** Guarda en localStorage y avisa a los oyentes. opts.sync=false evita disparar la auto-sincronización. */
export function save(opts = {}) {
  if (opts.touch !== false) data.updatedAt = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) {
    console.error(e);
  }
  listeners.forEach((f) => f(opts));
}
export const onChange = (f) => listeners.add(f);

export function upsert(coll, item) {
  item.u = Date.now();
  const arr = data[coll];
  const i = arr.findIndex((x) => x.id === item.id);
  if (i >= 0) arr[i] = item;
  else arr.push(item);
  return item;
}

export function remove(coll, id) {
  data[coll] = data[coll].filter((x) => x.id !== id);
  data.deleted[id] = Date.now();
}

export function logActivity() {
  const t = today();
  const days = data.meta.logDays;
  if (!days.includes(t)) days.push(t);
  if (days.length > 500) days.splice(0, days.length - 500);
}

// ---------- Pagos periódicos ----------
export function nextDate(d, s) {
  const e = Math.max(1, s.every || 1);
  switch (s.freq) {
    case 'week': return addDays(d, 7 * e);
    case 'year': return addMonths(d, 12 * e, s.day);
    case 'day': return addDays(d, e);
    default: return addMonths(d, e, s.day);
  }
}

/** Cuotas que faltan por cobrar (incluida la próxima). null si no tiene fecha de fin. */
export function remaining(s) {
  if (!s.end) return null;
  let d = s.next, n = 0;
  while (d <= s.end && n < 1000) { n++; d = nextDate(d, s); }
  return n;
}
/** Fecha de la cuota número n contando desde `next` (n=1 es la propia `next`). */
export function nthDate(s, n) {
  let d = s.next;
  for (let i = 1; i < n && i < 1000; i++) d = nextDate(d, s);
  return d;
}
/** Coste en los próximos 12 meses: respeta la fecha de fin de los pagos fraccionados. */
export function yearCost(s) {
  if (!s.end) return monthlyEq(s) * 12;
  return occurrences(s, s.next, addDays(addMonths(today(), 12), -1)).length * s.amount;
}
export function monthlyEq(s) {
  const e = Math.max(1, s.every || 1);
  switch (s.freq) {
    case 'week': return (s.amount * 52) / 12 / e;
    case 'year': return s.amount / 12 / e;
    case 'day': return (s.amount * 30.4375) / e;
    default: return s.amount / e;
  }
}

export function occurrences(s, from, to) {
  const out = [];
  let d = s.next;
  let g = 0;
  const last = s.end && s.end < to ? s.end : to;
  while (d <= last && g++ < 500) {
    if (d >= from) out.push(d);
    d = nextDate(d, s);
  }
  return out;
}

/** Gasto apuntado a mano ese mes por el mismo importe: se considera el cobro de la órbita (evita duplicados). */
export function manualMatch(s, date, taken = new Set()) {
  const ym = date.slice(0, 7);
  return data.tx.find((t) => !t.sub && !taken.has(t.id) && t.type === 'expense' && t.date.slice(0, 7) === ym && Math.abs(t.amount - s.amount) < 0.005);
}

/** Genera los cargos vencidos de cada suscripción activa. IDs deterministas: sin duplicados entre dispositivos. */
export function runRecurring() {
  const t = today();
  let n = 0;
  for (const s of data.subs) {
    if (!s.active) continue;
    let g = 0;
    while (s.next <= t && (!s.end || s.next <= s.end) && g++ < 600) {
      const id = `r-${s.id}-${s.next}`;
      const manual = manualMatch(s, s.next);
      if (manual) {
        manual.sub = s.id;
        manual.u = Date.now();
      } else if (!data.tx.some((x) => x.id === id) && !data.deleted[id]) {
        data.tx.push({ id, type: 'expense', amount: s.amount, cat: s.cat, date: s.next, note: s.name, sub: s.id, u: Date.now() });
        n++;
      }
      s.next = nextDate(s.next, s);
      s.u = Date.now();
    }
    // Pago fraccionado: tras la última cuota la órbita queda completada.
    if (s.end && s.next > s.end) {
      s.active = false;
      s.done = s.end;
      s.u = Date.now();
    }
  }
  return n;
}

export const anchorDay = (iso) => parseISO(iso).getDate();

// ---------- Sincronización ----------
export function exportable() {
  const { local, ...rest } = data;
  return rest;
}

/** Fusiona datos remotos: gana la versión más reciente de cada elemento; los borrados se respetan. */
export function merge(remote) {
  if (!remote || typeof remote !== 'object') return;
  const out = structuredClone(data);
  const del = { ...(remote.deleted || {}) };
  for (const [k, v] of Object.entries(data.deleted)) del[k] = Math.max(del[k] || 0, v);
  for (const c of ['tx', 'subs', 'goals', 'categories']) {
    const m = new Map();
    for (const it of [...(remote[c] || []), ...data[c]]) {
      const p = m.get(it.id);
      if (!p || (it.u || 0) > (p.u || 0)) m.set(it.id, it);
    }
    out[c] = [...m.values()].filter((it) => !(del[it.id] && del[it.id] >= (it.u || 0)));
  }
  out.deleted = del;
  if (remote.settings && (remote.settings.u || 0) > (data.settings.u || 0)) out.settings = { ...data.settings, ...remote.settings };
  out.ach = { ...(remote.ach || {}), ...data.ach };
  const rm = remote.meta || {};
  out.meta.logDays = [...new Set([...(rm.logDays || []), ...data.meta.logDays])].sort();
  out.meta.eggs = { ...(rm.eggs || {}), ...data.meta.eggs };
  data = out;
  migrate();
}
