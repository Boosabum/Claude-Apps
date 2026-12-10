// Utilidades: selectores, escapes, datas e cartos en galego.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const eur0 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
const eur2 = new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
/** 1240 -> "1.240 €"; 12.5 -> "12,50 €". */
export const eur = (n) => {
  const v = Number(n) || 0;
  return `${Number.isInteger(v) ? eur0.format(v) : eur2.format(v)} €`;
};

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parseISO = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const validISO = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
export const diffDays = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
export const addDays = (s, n) => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const addMonths = (s, n) => {
  const d = parseISO(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return iso(d);
};
/** Todas as datas de a a b, ambas incluídas. */
export function daysBetween(a, b) {
  const out = [];
  if (!validISO(a) || !validISO(b) || b < a) return out;
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
}
export const toMin = (t) => {
  if (!/^\d{1,2}:\d{2}$/.test(String(t || ''))) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
export const fromMin = (m) => `${pad(Math.floor(((m % 1440) + 1440) % 1440 / 60))}:${pad(((m % 60) + 60) % 60)}`;
export const durLabel = (mins) => {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
};

export const MONTHS = ['xaneiro', 'febreiro', 'marzo', 'abril', 'maio', 'xuño', 'xullo', 'agosto', 'setembro', 'outubro', 'novembro', 'decembro'];
export const MONTHS_S = ['xan', 'feb', 'mar', 'abr', 'mai', 'xuñ', 'xul', 'ago', 'set', 'out', 'nov', 'dec'];
export const WEEKDAYS = ['domingo', 'luns', 'martes', 'mércores', 'xoves', 'venres', 'sábado'];
export const WEEKDAYS_S = ['dom', 'lun', 'mar', 'mér', 'xov', 'ven', 'sáb'];

/** "14 mar" */
export const shortDate = (s) => {
  if (!validISO(s)) return '';
  const d = parseISO(s);
  return `${d.getDate()} ${MONTHS_S[d.getMonth()]}`;
};
/** "sáb 14 mar" */
export const dayLabel = (s) => {
  if (!validISO(s)) return '';
  const d = parseISO(s);
  return `${WEEKDAYS_S[d.getDay()]} ${d.getDate()} ${MONTHS_S[d.getMonth()]}`;
};
/** "xoves, 10 de decembro" */
export const longDate = (s) => {
  const d = parseISO(s);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
};
/** "14 – 28 mar 2027" ou "28 feb – 7 mar 2027" */
export function rangeLabel(a, b) {
  if (!validISO(a)) return '';
  const da = parseISO(a);
  if (!validISO(b)) return `${da.getDate()} ${MONTHS_S[da.getMonth()]} ${da.getFullYear()}`;
  const db = parseISO(b);
  const sameMonth = da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear();
  const left = sameMonth ? `${da.getDate()}` : `${da.getDate()} ${MONTHS_S[da.getMonth()]}`;
  return `${left} – ${db.getDate()} ${MONTHS_S[db.getMonth()]} ${db.getFullYear()}`;
}
/** "hoxe", "mañá", "en 5 días", "onte", "hai 3 días" */
export function rel(s, from = today()) {
  const d = diffDays(from, s);
  if (d === 0) return 'hoxe';
  if (d === 1) return 'mañá';
  if (d === -1) return 'onte';
  return d > 0 ? `en ${d} días` : `hai ${-d} días`;
}

export const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function download(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}
