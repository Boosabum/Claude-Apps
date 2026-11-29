// Utilidades: formato, fechas, escapes.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

const fmt2 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const fmt0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const num1 = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

export const eur = (n, dec = true) => (dec ? fmt2 : fmt0).format(Math.round((n || 0) * 100) / 100);
export const n1 = (n) => num1.format(n || 0);
export const pct = (x) => `${num1.format((x || 0) * 100)}%`;

/** Importe envuelto en .money para el modo privado. */
export const money = (n, { sign = false, dec = true } = {}) =>
  `<span class="money">${sign && n > 0 ? '+' : ''}${eur(n, dec)}</span>`;

export const round2 = (n) => Math.round(n * 100) / 100;
export const parseAmount = (s) => {
  const v = parseFloat(String(s).trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(v) ? round2(v) : NaN;
};

export const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const parseISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate(); // m: 0-11
export const addDays = (s, n) => {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const addMonths = (s, n, anchorDay) => {
  const d = parseISO(s);
  const day = anchorDay || d.getDate();
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1);
  t.setDate(Math.min(day, daysInMonth(t.getFullYear(), t.getMonth())));
  return iso(t);
};
export const diffDays = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000);
export const mkey = (y, m) => `${y}-${pad(m + 1)}`;

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MONTHS_S = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export const relDay = (s) => {
  const d = diffDays(today(), s);
  if (d === 0) return 'hoy';
  if (d === 1) return 'mañana';
  if (d === -1) return 'ayer';
  if (d > 0) return `en ${d} días`;
  return `hace ${-d} días`;
};
export const shortDate = (s) => {
  const d = parseISO(s);
  return `${d.getDate()} ${MONTHS_S[d.getMonth()]}`;
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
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
