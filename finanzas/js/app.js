// Arranque, navegación y acciones globales.
import { data, load, save, onChange, runRecurring, replaceData, merge, exportable, upsert, anchorDay, logActivity } from './store.js';
import { cat, cats } from './calc.js';
import { $, esc, eur, today, pad, uid, parseAmount, download, norm, daysInMonth, round2, shortDate, MONTHS } from './utils.js';
import { actions, on, setRender, toast, confirmSheet } from './ui.js';
import { icon } from './icons.js';
import { renderMes, renderAnio, renderOrbitas, renderAjustes } from './views.js';
import { checkAuto } from './achievements.js';
import { logoTap, initKonami } from './eggs.js';
import { sync, scheduleAutoSync, onStatus, preloadGis } from './drive.js';
import { openReport } from './report.js';
import './sheets.js';
import './console.js';

const now = new Date();
const ui = { tab: 'mes', y: now.getFullYear(), m: now.getMonth(), year: now.getFullYear(), upDays: 7, editCards: false };

const VIEWS = { mes: renderMes, anio: renderAnio, orbitas: renderOrbitas, ajustes: renderAjustes };

function render() {
  document.documentElement.dataset.theme = data.settings.theme || 'cyan';
  document.body.classList.toggle('privacy', !!data.local.privacy);
  $('#btn-privacy').innerHTML = icon(data.local.privacy ? 'eyeoff' : 'eye', 20);
  $('#btn-privacy').setAttribute('aria-label', data.local.privacy ? 'Mostrar cifras' : 'Ocultar cifras');
  $('#view').innerHTML = VIEWS[ui.tab](ui);
  document.querySelectorAll('.tabs [data-tab]').forEach((b) => {
    const on = b.dataset.tab === ui.tab;
    b.classList.toggle('on', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
  $('#btn-sync').hidden = !data.local.clientId;
}
setRender(render);

function go(tab) {
  ui.tab = tab;
  ui.editCards = false;
  render();
  scrollTo({ top: 0 });
}

// ---------- Navegación ----------
on('tab', (el) => go(el.dataset.tab));
on('prevMonth', () => {
  ui.m === 0 ? ((ui.m = 11), ui.y--) : ui.m--;
  render();
});
on('nextMonth', () => {
  ui.m === 11 ? ((ui.m = 0), ui.y++) : ui.m++;
  render();
});
on('prevYear', () => {
  ui.year--;
  render();
});
on('nextYear', () => {
  ui.year++;
  render();
});
on('goMonth', (el) => {
  ui.y = +el.dataset.y;
  ui.m = +el.dataset.m;
  go('mes');
});
on('allMovs', () => {
  ui.allMovs = !ui.allMovs;
  render();
});
on('upDays', (el) => {
  ui.upDays = +el.dataset.v;
  render();
});
on('day', (el) => {
  const d = el.dataset.d;
  const list = data.tx.filter((t) => t.date === d && t.type === 'expense');
  toast(`${shortDate(d)}: <b class="money">${eur(+el.dataset.v)}</b> en ${list.length} gasto(s)`);
});
on('barMonth', (el) => {
  const inc = +el.dataset.in;
  const out = +el.dataset.out;
  const m = +el.dataset.m;
  document.querySelectorAll('.bcol.sel').forEach((b) => b.classList.remove('sel'));
  el.classList.add('sel');
  toast(`<div><b>${MONTHS[m].charAt(0).toUpperCase() + MONTHS[m].slice(1)} ${el.dataset.y}</b><br>
    Entrada <b class="money in-c">${eur(inc)}</b> · Salida <b class="money out-c">${eur(out)}</b><br>
    Saldo <b class="money">${eur(inc - out)}</b></div>`);
});
on('logo', logoTap);
on('report', (el) => openReport(+el.dataset.y));

// ---------- Panel editable ----------
on('editCards', () => {
  ui.editCards = !ui.editCards;
  render();
});
on('cardMove', (el) => {
  const arr = data.local.cards;
  const i = arr.indexOf(el.dataset.id);
  const j = i + +el.dataset.d;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  save({ sync: false, touch: false });
});
on('cardToggle', (el) => {
  const h = data.local.hidden;
  const id = el.dataset.id;
  data.local.hidden = h.includes(id) ? h.filter((x) => x !== id) : [...h, id];
  save({ sync: false, touch: false });
});

// ---------- Ajustes ----------
on('theme', (el) => {
  data.settings.theme = el.dataset.v;
  data.settings.u = Date.now();
  save();
});
on('privacy', () => {
  data.local.privacy = !data.local.privacy;
  save({ sync: false, touch: false });
});
on('sync', () => sync(true));

document.addEventListener('change', (e) => {
  const k = e.target.dataset?.set;
  if (!k) return;
  const v = e.target.value;
  if (k === 'clientId') {
    data.local.clientId = v.trim();
    save({ sync: false, touch: false });
    preloadGis();
    return;
  }
  const n = parseAmount(v || '0');
  data.settings[k] = Number.isFinite(n) && n > 0 ? n : k === 'hours' ? 160 : 0;
  data.settings.u = Date.now();
  save();
  checkAuto();
});

// ---------- Exportar / importar ----------
const stamp = () => today();
on('exportJson', () => download(`fin-os-${stamp()}.json`, JSON.stringify(exportable(), null, 2)));
on('exportCsv', () => {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [...data.tx]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => [t.date, t.type === 'income' ? 'ingreso' : 'gasto', String(t.amount).replace('.', ','), q(cat(t.cat).name), q(t.note)].join(';'));
  download(`fin-os-${stamp()}.csv`, '﻿fecha;tipo;importe;categoria;nota\n' + rows.join('\n'), 'text/csv');
});

function pickFile(accept) {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    i.onchange = () => res(i.files[0] || null);
    i.click();
  });
}

on('importJson', async () => {
  const f = await pickFile('.json,application/json');
  if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (!j || !Array.isArray(j.tx)) throw new Error('formato');
    merge(j);
    runRecurring();
    save();
    toast(`Importado y fusionado: ${j.tx.length} movimientos.`);
  } catch {
    toast('El archivo no es una copia válida de FIN·OS.', 'err');
  }
});

function parseCsvLine(line, sep) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

on('importCsv', async () => {
  const f = await pickFile('.csv,text/csv');
  if (!f) return;
  const lines = (await f.text()).replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return;
  const sep = lines[0].split(';').length >= lines[0].split(',').length ? ';' : ',';
  const start = /fecha|date/i.test(lines[0]) ? 1 : 0;
  let n = 0;
  let bad = 0;
  for (const l of lines.slice(start)) {
    const [fecha, tipo, imp, catName, nota] = parseCsvLine(l, sep);
    let date = fecha || '';
    const dm = date.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dm) date = `${dm[3]}-${pad(+dm[2])}-${pad(+dm[1])}`;
    let raw = String(imp || '');
    if (raw.includes(',')) raw = raw.replace(/\./g, '');
    let amount = parseAmount(raw);
    // Sin columna de tipo (CSV de banco): negativo = gasto, positivo = ingreso.
    const type = /ingreso|income/i.test(tipo || '') ? 'income' : /gasto|expense/i.test(tipo || '') ? 'expense' : amount < 0 ? 'expense' : 'income';
    amount = Math.abs(amount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(amount > 0)) {
      bad++;
      continue;
    }
    const c = cats(type).find((k) => norm(k.name) === norm(catName || '')) || { id: type === 'income' ? 'c-otros' : 'c-varios' };
    upsert('tx', { id: uid(), type, amount: round2(amount), cat: c.id, date, note: nota || '' });
    n++;
  }
  save();
  toast(`CSV importado: ${n} movimientos${bad ? `, ${bad} líneas ignoradas` : ''}.`);
});

on('reset', () =>
  confirmSheet('Borrar todo', 'Se borran todos los datos de este dispositivo. Si sincronizas después, el archivo de Drive se mantiene y se volverá a fusionar.', 'Borrar todo', () => {
    const keep = { clientId: data.local.clientId };
    localStorage.removeItem('finos.v1');
    load();
    data.local.clientId = keep.clientId;
    save();
    toast('Sistema reiniciado.');
  }),
);

// ---------- Datos demo ----------
on('demo', () => {
  const doIt = () => {
    const y = new Date().getFullYear();
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const r = (a, b) => round2(a + rnd() * (b - a));
    const t = today();
    const tx = [];
    const add = (type, amount, c, date, note = '') => tx.push({ id: uid() + tx.length, type, amount, cat: c, date, note, u: Date.now() });
    for (let m = 0; m < 12; m++) {
      const pre = `${y}-${pad(m + 1)}`;
      if (`${pre}-01` > t) break;
      add('income', 2400, 'c-nomina', `${pre}-01`, 'Nómina');
      add('expense', 850, 'c-vivienda', `${pre}-01`, 'Alquiler');
      if (m === 5 && `${pre}-20` <= t) add('income', 1200, 'c-extra', `${pre}-20`, 'Paga extra');
      if (m === 2 && `${pre}-14` <= t) add('income', 150, 'c-extra', `${pre}-14`, 'Venta de segunda mano');
      const dim = daysInMonth(y, m);
      for (let d = 1; d <= dim; d++) {
        const iso = `${pre}-${pad(d)}`;
        if (iso > t) break;
        if (rnd() < 0.42) add('expense', r(8, 55), 'c-comida', iso, rnd() < 0.5 ? 'Supermercado' : '');
        if (rnd() < 0.35) add('expense', r(1.5, 4.2), 'c-cafe', iso, 'Café');
        if (rnd() < 0.1) add('expense', r(10, 45), 'c-transporte', iso, rnd() < 0.5 ? 'Gasolina' : 'Metro');
        if (rnd() < 0.09) add('expense', r(12, 60), 'c-ocio', iso, rnd() < 0.5 ? 'Cine' : 'Cena');
        if (rnd() < 0.025) add('expense', r(20, 80), 'c-ropa', iso);
        if (rnd() < 0.025) add('expense', r(15, 120), 'c-tech', iso, 'Gadget');
        if (rnd() < 0.02) add('expense', r(10, 50), 'c-salud', iso, 'Farmacia');
        if (rnd() < 0.04) add('expense', r(5, 30), 'c-varios', iso);
      }
    }
    const old = `${y}-01-01`;
    const mk = (name, amount, c, day, reviewed = t) => {
      const next = `${y}-01-${pad(day)}`;
      return { id: uid() + name.length, name, amount, cat: c, freq: 'month', every: 1, next, day: anchorDay(next), active: true, created: old, reviewed, u: Date.now() };
    };
    data.tx = tx;
    data.subs = [
      mk('Netflix', 13.99, 'c-subs', 1),
      mk('Gimnasio', 39.9, 'c-salud', 3),
      mk('Spotify', 11.99, 'c-subs', 5),
      mk('Prensa digital', 9.99, 'c-subs', 8, old),
      mk('Nube 2 TB', 9.99, 'c-tech', 12, old),
      mk('Seguro hogar', 16.91, 'c-vivienda', 15),
      mk('Móvil', 15, 'c-varios', 20),
    ];
    data.goals = [
      { id: uid() + 'g1', name: 'Viaje a Japón', target: 3000, saved: 1250, u: Date.now() },
      { id: uid() + 'g2', name: 'Fondo de emergencia', target: 6000, saved: 4100, u: Date.now() },
    ];
    data.settings.budget = 2000;
    data.settings.u = Date.now();
    data.meta.logDays = [];
    for (let i = 8; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      data.meta.logDays.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    }
    runRecurring();
    save();
    checkAuto({ silent: true });
    toast('Datos demo cargados. Explora y luego bórralos en Ajustes.');
  };
  if (data.tx.length) confirmSheet('Cargar demo', 'Reemplaza tus movimientos, órbitas y metas actuales por datos de ejemplo.', 'Reemplazar', doIt);
  else doIt();
});

// ---------- Eventos globales ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) {
    e.preventDefault();
    fn(el, e);
  }
});

onChange((opts) => {
  render();
  if (opts.sync !== false) scheduleAutoSync();
});

onStatus((s) => {
  const b = $('#btn-sync');
  b.dataset.state = s;
  b.setAttribute('aria-label', { syncing: 'Sincronizando', ok: 'Sincronizado', error: 'Error al sincronizar', idle: 'Sincronizar con Drive' }[s]);
});

setInterval(() => {
  const el = document.getElementById('countdown');
  if (!el) return;
  const n = new Date();
  const end = new Date(n.getFullYear() + 1, 0, 1);
  const s = Math.max(0, Math.floor((end - n) / 1000));
  el.textContent = `T−${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}, 1000);

// ---------- Arranque ----------
load();
const generated = runRecurring();
save({ sync: false, touch: generated > 0 });
initKonami();
checkAuto({ silent: true });
render();
preloadGis();
if (generated) toast(`${generated} cobro(s) recurrente(s) registrados automáticamente.`);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
