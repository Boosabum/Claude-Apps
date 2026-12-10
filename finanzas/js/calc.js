// Cálculos derivados.
import { data, occurrences, manualMatch } from './store.js';
import { today, addDays, mkey, daysInMonth, pad, round2 } from './utils.js';

const FALLBACK = { name: 'Sin categoría', icon: 'dots', color: '#8FA3C7', type: 'expense' };
export const cat = (id) => data.categories.find((c) => c.id === id) || { id, ...FALLBACK };
export const cats = (type) => data.categories.filter((c) => c.type === type);

export const txIn = (prefix) => data.tx.filter((t) => t.date.startsWith(prefix));

export function totals(list) {
  let inc = 0;
  let exp = 0;
  for (const t of list) t.type === 'income' ? (inc += t.amount) : (exp += t.amount);
  return { inc: round2(inc), exp: round2(exp), bal: round2(inc - exp) };
}

export function groupCat(list, type = 'expense') {
  const m = new Map();
  for (const t of list) if (t.type === type) m.set(t.cat, (m.get(t.cat) || 0) + t.amount);
  return [...m].map(([id, v]) => ({ cat: cat(id), v: round2(v) })).sort((a, b) => b.v - a.v);
}

export const prevMonth = (y, m) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 });

export function hourlyRate() {
  const s = data.settings;
  const h = s.hours > 0 ? s.hours : 160;
  if (s.salary > 0) return s.salary / h;
  const now = new Date();
  let sum = 0;
  let n = 0;
  for (let i = 0; i <= 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const v = txIn(mkey(d.getFullYear(), d.getMonth()))
      .filter((t) => t.type === 'income' && t.cat === 'c-nomina')
      .reduce((a, t) => a + t.amount, 0);
    if (v > 0) {
      sum += v;
      n++;
    }
  }
  return n ? sum / n / h : 0;
}

export function streak() {
  const set = new Set(data.meta.logDays);
  let d = today();
  if (!set.has(d)) d = addDays(d, -1);
  let n = 0;
  while (set.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function upcoming(days) {
  const t = today();
  const end = addDays(t, days);
  const out = [];
  for (const s of data.subs) {
    if (!s.active) continue;
    for (const date of occurrences(s, t, end)) out.push({ s, date });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function projection(y, m) {
  const key = mkey(y, m);
  const list = txIn(key);
  const { inc, exp } = totals(list);
  const dim = daysInMonth(y, m);
  const day = new Date().getDate();
  const variable = list.filter((t) => t.type === 'expense' && !t.sub).reduce((a, t) => a + t.amount, 0);
  const rate = variable / day;
  const remainingDays = dim - day;
  const end = `${key}-${pad(dim)}`;
  let pendingSubs = 0;
  for (const s of data.subs) if (s.active) pendingSubs += occurrences(s, addDays(today(), 1), end).length * s.amount;
  const projExp = exp + rate * remainingDays + pendingSubs;
  return { inc, exp, rate, remainingDays, pendingSubs: round2(pendingSubs), projExp: round2(projExp), projBal: round2(inc - projExp) };
}

export const isCurrentMonth = (y, m) => {
  const n = new Date();
  return n.getFullYear() === y && n.getMonth() === m;
};

/** Cobros de órbitas activas que caen en ese mes y aún no se han registrado (de mañana en adelante). */
export function pendingIn(y, m) {
  const key = mkey(y, m);
  const start = `${key}-01`;
  const end = `${key}-${pad(daysInMonth(y, m))}`;
  const tomorrow = addDays(today(), 1);
  const from = start > tomorrow ? start : tomorrow;
  if (from > end) return [];
  const out = [];
  const taken = new Set();
  for (const s of data.subs) {
    if (!s.active) continue;
    for (const d of occurrences(s, from, end)) {
      const manual = manualMatch(s, d, taken);
      if (manual) {
        taken.add(manual.id);
        continue;
      }
      out.push({ id: `p-${s.id}-${d}`, type: 'expense', amount: s.amount, cat: s.cat, date: d, note: s.name, sub: s.id, pending: true });
    }
  }
  return out;
}

/** Movimientos del mes + cobros recurrentes previstos: la salida real comprometida. */
export const monthList = (y, m) => txIn(mkey(y, m)).concat(pendingIn(y, m));

/** Último mes "en uso": el actual o el último con movimientos registrados, si es posterior. */
export function horizonKey() {
  const n = new Date();
  let k = mkey(n.getFullYear(), n.getMonth());
  for (const t of data.tx) if (t.date.slice(0, 7) > k) k = t.date.slice(0, 7);
  return k;
}

/** En la vista anual, los previstos cuentan hasta el mes en uso (no se proyecta el año entero sin ingresos). */
const yearMonthList = (y, m, h) => (mkey(y, m) <= h ? monthList(y, m) : txIn(mkey(y, m)));

export function yearList(y) {
  const h = horizonKey();
  return Array.from({ length: 12 }, (_, m) => yearMonthList(y, m, h)).flat();
}

export function yearSeries(y) {
  const h = horizonKey();
  return Array.from({ length: 12 }, (_, m) => ({ m, ...totals(yearMonthList(y, m, h)) }));
}
