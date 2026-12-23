// Pantallas: Mes (N5 + W1-W7, W9), Año (N5 + W8), Órbitas (N2), Ajustes.
import { data, monthlyEq, yearCost, remaining, DEFAULT_CARDS } from './store.js';
import { cat, cats, txIn, totals, groupCat, prevMonth, hourlyRate, streak, upcoming, projection, isCurrentMonth, yearSeries, monthList, yearList, horizonKey } from './calc.js';
import { esc, eur, money, pct, n1, mkey, MONTHS, MONTHS_S, cap, daysInMonth, today, relDay, shortDate, diffDays, pad } from './utils.js';
import { gauge, segBar, barsInOut, line, sankey, progress, levels } from './charts.js';
import { icon } from './icons.js';
import { ACH, achCount } from './achievements.js';
import { FILE_NAME } from './drive.js';

const CARD_META = {
  cats: ['Distribución de carga', 'grid'],
  projection: ['Proyección de cierre', 'trend'],
  upcoming: ['Próximos cobros', 'calendar'],
  calendar: ['Mapa térmico diario', 'grid'],
  compare: ['Comparativa con el mes anterior', 'chart'],
  hours: ['Órbitas en horas de trabajo', 'clock'],
  goals: ['Metas de ahorro', 'target'],
  top: ['Top 5 gastos', 'bolt'],
  audit: ['Auditoría de órbitas', 'shield'],
  movs: ['Bitácora del mes', 'book'],
};

const card = (id, body, ui, head = '') => {
  const [title, ic] = CARD_META[id];
  const hidden = data.local.hidden.includes(id);
  if (hidden && !ui.editCards) return '';
  const ctrl = ui.editCards
    ? `<div class="card-ctrl">
        <button class="icon-btn" data-act="cardMove" data-id="${id}" data-d="-1" aria-label="Subir">${icon('up', 18)}</button>
        <button class="icon-btn" data-act="cardMove" data-id="${id}" data-d="1" aria-label="Bajar">${icon('down', 18)}</button>
        <button class="icon-btn" data-act="cardToggle" data-id="${id}" aria-label="${hidden ? 'Mostrar' : 'Ocultar'}">${icon(hidden ? 'eyeoff' : 'eye', 18)}</button></div>`
    : '';
  return `<section class="card${hidden ? ' is-hidden' : ''}" data-card="${id}">
    <div class="card-h"><h3>${icon(ic, 16)}${title}</h3>${ui.editCards ? ctrl : head}</div>
    ${ui.editCards ? '' : body}</section>`;
};

const rowAct = (t) => (t.pending ? `data-act="editSub" data-id="${t.sub}"` : `data-act="editTx" data-id="${t.id}"`);
const catDot = (c, size = 16) => `<span class="cdot" style="--c:${c.color}">${icon(c.icon, size)}</span>`;
const empty = (txt) => `<p class="muted small">${txt}</p>`;

// ===================== MES =====================
export function renderMes(ui) {
  const { y, m } = ui;
  const key = mkey(y, m);
  const list = monthList(y, m);
  const { inc, exp, bal } = totals(list);
  const pend = list.filter((t) => t.pending).reduce((a, t) => a + t.amount, 0);
  const budget = data.settings.budget;
  const base = inc > 0 ? inc : budget;
  const ratio = base > 0 ? exp / base : 0;
  const ctx = { y, m, key, list, inc, exp, bal, pend, cur: isCurrentMonth(y, m) };
  const saveRate = inc > 0 ? bal / inc : 0;

  const status = [];
  if (inc > 0 && saveRate >= 0.2) status.push(`<div class="status ok">${icon('shield', 16)}<b>ESCUDOS 100%</b><span>Ahorro del ${pct(saveRate)}. Trayectoria estable.</span></div>`);
  else if (inc > 0 && bal < 0) status.push(`<div class="status bad">${icon('alert', 16)}<b>BRECHA EN EL CASCO</b><span>Gastas más de lo que entra este mes.</span></div>`);
  const coffee = list.filter((t) => t.type === 'expense' && (t.cat === 'c-cafe' || /caf/i.test(cat(t.cat).name))).reduce((a, t) => a + t.amount, 0);
  if (coffee > 50) status.push(`<div class="status warn">${icon('coffee', 16)}<b>CAFEÍNA CRÍTICA</b><span>${money(coffee)} en café este mes.</span></div>`);
  const t = today();
  if (t.endsWith('-12-31') && ctx.cur) status.push(`<div class="status ok">${icon('rocket', 16)}<b>LANZAMIENTO ${y + 1}</b><span id="countdown">T−--:--:--</span></div>`);

  const cards = data.local.cards.map((id) => card(id, CARDS[id](ctx, ui), ui, CARD_HEAD[id]?.(ctx, ui) || '')).join('');

  return `
  <div class="period">
    <button class="icon-btn" data-act="prevMonth" aria-label="Mes anterior">${icon('chevl')}</button>
    <h1>${cap(MONTHS[m])} <span>${y}</span></h1>
    <button class="icon-btn" data-act="nextMonth" aria-label="Mes siguiente">${icon('chevr')}</button>
  </div>
  <div class="hero">
    ${gauge(ratio, { label: 'REACTOR', value: base > 0 ? pct(ratio) : '—', sub: inc > 0 ? 'de lo ingresado' : budget > 0 ? 'del presupuesto' : 'sin ingresos' })}
    <div class="hero-stats">
      <div><span class="k">Energía disponible</span><b class="big ${bal < 0 ? 'neg' : 'acc'}">${money(bal)}</b></div>
      <div><span class="k">Entrada</span><b class="in-c">${money(inc, { sign: true })}</b></div>
      <div><span class="k">Salida</span><b class="out-c">${money(-exp)}</b>${pend > 0 ? `<small class="pend-note">incluye ${money(pend)} de órbitas previstas</small>` : ''}</div>
    </div>
  </div>
  ${status.join('')}
  ${list.length === 0 && data.tx.length === 0 ? onboarding() : ''}
  ${cards}
  <button class="btn ghost wide" data-act="editCards">${icon(ui.editCards ? 'check' : 'grid', 18)} ${ui.editCards ? 'Listo' : 'Editar panel'}</button>`;
}

function onboarding() {
  return `<section class="card onboard">
    <h3>${icon('rocket', 18)} Sistemas en línea</h3>
    <p>Pulsa <b>+</b> para registrar tu primer gasto o ingreso. Añade tus suscripciones en <b>Órbitas</b>.</p>
    <div class="row-btns"><button class="btn primary" data-act="addTx">${icon('plus', 18)} Primer movimiento</button>
    <button class="btn ghost" data-act="demo">Cargar datos demo</button></div></section>`;
}

const CARD_HEAD = {
  upcoming: (c, ui) => `<div class="mini-seg"><button class="${ui.upDays === 7 ? 'on' : ''}" data-act="upDays" data-v="7">7d</button><button class="${ui.upDays === 30 ? 'on' : ''}" data-act="upDays" data-v="30">30d</button></div>`,
  goals: () => `<button class="icon-btn" data-act="addGoal" aria-label="Nueva meta">${icon('plus', 18)}</button>`,
};

const CARDS = {
  // N4: presupuestos global y por categoría
  cats(c) {
    const g = groupCat(c.list);
    const budget = data.settings.budget;
    const exp = cats('expense');
    const rows = exp
      .map((k) => ({ k, v: g.find((x) => x.cat.id === k.id)?.v || 0 }))
      .concat(g.filter((x) => !exp.some((k) => k.id === x.cat.id)).map((x) => ({ k: x.cat, v: x.v })))
      .filter((r) => r.v > 0 || r.k.budget > 0)
      .sort((a, b) => b.v - a.v);
    const glob = budget > 0
      ? `<div class="budget-g"><div class="row-sb"><span>Presupuesto global</span><span>${money(c.exp)} / ${money(budget, { dec: false })}</span></div>${progress(c.exp / budget)}</div>`
      : `<p class="muted small">Sin presupuesto global. <button class="link" data-act="tab" data-tab="ajustes">Definir</button></p>`;
    if (!rows.length) return glob + empty('Aún no hay gastos este mes.');
    return `${glob}${segBar(g.map((x) => ({ v: x.v, color: x.cat.color, label: x.cat.name })))}
      <ul class="catlist">${rows
        .map((r) => {
          const p = r.k.budget > 0 ? r.v / r.k.budget : c.exp ? r.v / c.exp : 0;
          return `<li>${catDot(r.k)}<div class="grow"><div class="row-sb"><span>${esc(r.k.name)}</span>
            <span>${money(r.v)}${r.k.budget > 0 ? ` <span class="dim">/ ${eur(r.k.budget, false)}</span>` : ''}</span></div>
            ${progress(p, { color: r.k.color, warn: r.k.budget > 0 })}</div></li>`;
        })
        .join('')}</ul>`;
  },

  // W2
  projection(c) {
    if (!c.cur) {
      const future = c.key > today().slice(0, 7);
      if (future) {
        return `<p>Mes futuro. La salida ya incluye <b class="out-c">${money(c.pend)}</b> de órbitas previstas.</p>`;
      }
      return `<p>Mes cerrado con <b class="${c.bal < 0 ? 'out-c' : 'acc'}">${money(c.bal)}</b>${c.inc > 0 ? ` (ahorro del ${pct(c.bal / c.inc)})` : ''}.</p>`;
    }
    const p = projection(c.y, c.m);
    const b = data.settings.budget;
    return `<p class="proj">A este ritmo cierras el mes con <b class="${p.projBal < 0 ? 'out-c' : 'acc'}">${money(p.projBal)}</b></p>
      <div class="kv3">
        <div><span>Gasto previsto</span><b>${money(p.projExp, { dec: false })}</b></div>
        <div><span>Ritmo diario</span><b>${money(p.rate)}</b></div>
        <div><span>Órbitas pendientes</span><b>${money(p.pendingSubs, { dec: false })}</b></div>
      </div>
      ${b > 0 ? `<p class="small ${p.projExp > b ? 'out-c' : 'muted'}">${p.projExp > b ? `Superarás el presupuesto en ${eur(p.projExp - b, false)}.` : `Dentro del presupuesto, con ${eur(b - p.projExp, false)} de margen.`}</p>` : ''}`;
  },

  // W1
  upcoming(c, ui) {
    const list = upcoming(ui.upDays);
    if (!data.subs.some((s) => s.active)) return `${empty('No hay órbitas activas.')}<button class="btn ghost sm" data-act="addSub">${icon('plus', 16)} Añadir suscripción</button>`;
    if (!list.length) return empty(`Nada en los próximos ${ui.upDays} días. Calma orbital.`);
    const tot = list.reduce((a, x) => a + x.s.amount, 0);
    return `<ul class="rows">${list
      .map(({ s, date }) => `<li><button class="row-btn" data-act="editSub" data-id="${s.id}">${catDot(cat(s.cat))}<span class="grow">${esc(s.name)}<small>${relDay(date)} · ${shortDate(date)}</small></span><b class="out-c">${money(-s.amount)}</b></button></li>`)
      .join('')}</ul><div class="row-sb total"><span>Total ${ui.upDays} días</span><b>${money(tot)}</b></div>`;
  },

  // W3
  calendar(c) {
    const dim = daysInMonth(c.y, c.m);
    const first = (new Date(c.y, c.m, 1).getDay() + 6) % 7; // lunes = 0
    const byDay = Array(dim + 1).fill(0);
    for (const t of c.list) if (t.type === 'expense') byDay[+t.date.slice(8, 10)] += t.amount;
    const lv = levels(byDay.slice(1));
    const td = today();
    let cells = '';
    for (let i = 0; i < first; i++) cells += '<span class="hc blank"></span>';
    for (let d = 1; d <= dim; d++) {
      const v = byDay[d];
      const lvl = lv(v);
      const iso = `${c.key}-${pad(d)}`;
      cells += `<button class="hc l${lvl}${iso === td ? ' today' : ''}" data-act="day" data-d="${iso}" data-v="${v}" aria-label="Día ${d}: ${eur(v)}">${d}</button>`;
    }
    return `<div class="heat-h">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}</div><div class="heat">${cells}</div>
      <div class="legend"><span>menos</span><i class="hc l1"></i><i class="hc l2"></i><i class="hc l3"></i><i class="hc l4"></i><span>más</span></div>`;
  },

  // W4
  compare(c) {
    const p = prevMonth(c.y, c.m);
    const prevList = monthList(p.y, p.m);
    const prevT = totals(prevList);
    if (!prevList.length) return empty(`Sin datos de ${MONTHS[p.m]} para comparar.`);
    const a = groupCat(prevList);
    const b = groupCat(c.list);
    const ids = new Set([...a, ...b].map((x) => x.cat.id));
    const rows = [...ids]
      .map((id) => {
        const va = a.find((x) => x.cat.id === id)?.v || 0;
        const vb = b.find((x) => x.cat.id === id)?.v || 0;
        return { c: cat(id), va, vb, d: vb - va };
      })
      .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))
      .slice(0, 6);
    const dt = c.exp - prevT.exp;
    return `<p>Gasto total: ${money(c.exp, { dec: false })} vs ${money(prevT.exp, { dec: false })} en ${MONTHS[p.m]}
      <b class="${dt > 0 ? 'out-c' : 'in-c'}">${dt > 0 ? '▲' : '▼'} ${money(Math.abs(dt), { dec: false })}</b></p>
      <ul class="rows compact">${rows
        .map((r) => `<li>${catDot(r.c, 14)}<span class="grow">${esc(r.c.name)}</span><span class="dim">${money(r.va, { dec: false })} → ${money(r.vb, { dec: false })}</span>
          <b class="delta ${r.d > 0 ? 'out-c' : 'in-c'}">${r.d > 0 ? '▲' : r.d < 0 ? '▼' : '='}${r.va > 0 ? pct(Math.abs(r.d) / r.va) : r.d ? 'nuevo' : ''}</b></li>`)
        .join('')}</ul>`;
  },

  // W5
  hours() {
    const rate = hourlyRate();
    const subs = data.subs.filter((s) => s.active);
    if (!subs.length) return empty('Sin órbitas activas.');
    if (!rate) return `<p class="small">Indica tu nómina neta en Ajustes (o registra una nómina) para traducir cada suscripción a horas de trabajo.</p><button class="btn ghost sm" data-act="tab" data-tab="ajustes">Ir a Ajustes</button>`;
    const rows = subs.map((s) => ({ s, h: monthlyEq(s) / rate })).sort((a, b) => b.h - a.h);
    const totH = rows.reduce((a, r) => a + r.h, 0);
    return `<p class="proj">Trabajas <b class="acc">${n1(totH)} h al mes</b> para pagar tus órbitas. Son <b>${n1((totH * 12) / 8)} jornadas</b> al año.</p>
      <ul class="rows compact">${rows.slice(0, 7).map((r) => `<li><span class="grow">${esc(r.s.name)}</span><b>${n1(r.h)} h/mes</b></li>`).join('')}</ul>
      <p class="muted small">Tarifa: ${money(rate)}/h</p>`;
  },

  // W6
  goals() {
    if (!data.goals.length) return `${empty('Crea una hucha virtual: viaje, fondo de emergencia, ese teclado mecánico…')}<button class="btn ghost sm" data-act="addGoal">${icon('plus', 16)} Nueva meta</button>`;
    return `<ul class="rows">${data.goals
      .map((g) => {
        const p = g.target ? g.saved / g.target : 0;
        return `<li><button class="row-btn col" data-act="goal" data-id="${g.id}"><div class="row-sb"><span>${esc(g.name)}${p >= 1 ? ` ${icon('check', 14, 'in-c')}` : ''}</span>
          <span>${money(g.saved, { dec: false })} <span class="dim">/ ${eur(g.target, false)}</span></span></div>${progress(p, { color: 'var(--good)', warn: false })}</button></li>`;
      })
      .join('')}</ul>`;
  },

  // W7
  top(c) {
    const top = c.list.filter((t) => t.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 5);
    if (!top.length) return empty('Sin gastos este mes.');
    return `<ol class="rows top">${top
      .map((t, i) => `<li><button class="row-btn${t.pending ? ' pend' : ''}" ${rowAct(t)}><span class="rank">${i + 1}</span>${catDot(cat(t.cat), 14)}<span class="grow">${esc(t.note || cat(t.cat).name)}<small>${shortDate(t.date)}${t.pending ? ' · previsto' : ''}</small></span><b>${money(t.amount)}</b></button></li>`)
      .join('')}</ol>`;
  },

  // W9
  audit() {
    const t = today();
    const due = data.subs.filter((s) => s.active && diffDays(s.reviewed || s.created || t, t) >= 90);
    if (!data.subs.some((s) => s.active)) return empty('Sin órbitas que auditar.');
    if (!due.length) return `<p class="small">${icon('check', 14, 'in-c')} Todas las órbitas revisadas en los últimos 90 días.</p>`;
    return `<p class="small">Llevas más de 90 días sin revisar estas suscripciones. ¿Siguen valiendo lo que cuestan?</p>
      <ul class="rows">${due
        .map((s) => `<li class="audit-row"><span class="grow">${esc(s.name)}<small>${money(monthlyEq(s))}/mes · ${money(monthlyEq(s) * 12, { dec: false })}/año</small></span>
          <button class="btn ghost sm" data-act="reviewSub" data-id="${s.id}">Sí, la uso</button>
          <button class="btn ghost sm danger-t" data-act="cancelSub" data-id="${s.id}">Cancelar</button></li>`)
        .join('')}</ul>`;
  },

  movs(c, ui) {
    if (!c.list.length) return empty('Sin movimientos este mes.');
    const all = [...c.list].sort((a, b) => b.date.localeCompare(a.date) || (b.u || 0) - (a.u || 0));
    const sorted = ui.allMovs ? all : all.slice(0, 12);
    let html = '';
    let last = '';
    for (const t of sorted) {
      if (t.date !== last) {
        html += `<li class="day-h">${relDay(t.date).startsWith('hace') || relDay(t.date).startsWith('en ') ? shortDate(t.date) : `${cap(relDay(t.date))} · ${shortDate(t.date)}`}</li>`;
        last = t.date;
      }
      const k = cat(t.cat);
      html += `<li><button class="row-btn${t.pending ? ' pend' : ''}" ${rowAct(t)}>${catDot(k)}<span class="grow">${esc(t.note || k.name)}<small>${esc(k.name)}${t.pending ? ' · <span class="tag-prev">previsto</span>' : t.sub ? ' · órbita' : ''}</small></span>
        <b class="${t.type === 'income' ? 'in-c' : ''}">${money(t.type === 'income' ? t.amount : -t.amount, { sign: true })}</b></button></li>`;
    }
    const more = all.length > 12 ? `<button class="btn ghost sm" data-act="allMovs">${ui.allMovs ? 'Ver menos' : `Ver los ${all.length}`}</button>` : '';
    return `<ul class="rows movs">${html}</ul>${more}`;
  },
};

// ===================== AÑO =====================
export function renderAnio(ui) {
  const y = ui.year;
  const list = yearList(y);
  const { inc, exp, bal } = totals(list);
  const series = yearSeries(y);
  const now = new Date();
  const curM = now.getFullYear() === y ? now.getMonth() : -1;
  const [hy, hm] = horizonKey().split('-').map(Number);
  const lastM = hy === y ? hm - 1 : hy > y ? 11 : -1;
  let acc = 0;
  const cum = series.map((r, i) => (i <= lastM ? (acc += r.bal) : null));
  const lvY = levels(series.map((r) => r.exp));
  const goalTarget = data.goals.reduce((a, g) => a + g.target, 0);

  // W8 Sankey
  const incG = groupCat(list, 'income').map((x) => ({ label: x.cat.name, v: x.v, color: x.cat.color }));
  let expG = groupCat(list).map((x) => ({ label: x.cat.name, v: x.v, color: x.cat.color }));
  if (expG.length > 6) {
    const rest = expG.slice(5).reduce((a, x) => a + x.v, 0);
    expG = expG.slice(0, 5).concat([{ label: 'Resto', v: rest, color: '#8FA3C7' }]);
  }
  if (bal > 0) expG.push({ label: 'Ahorro', v: bal, color: 'var(--acc)' });
  else if (bal < 0) incG.push({ label: 'Déficit', v: -bal, color: 'var(--out)' });

  let subsYear = 0;
  for (const s of data.subs) if (s.active) subsYear += yearCost(s);
  const catsY = groupCat(list).slice(0, 8);

  return `
  <div class="period">
    <button class="icon-btn" data-act="prevYear" aria-label="Año anterior">${icon('chevl')}</button>
    <h1>Trayectoria <span>${y}</span></h1>
    <button class="icon-btn" data-act="nextYear" aria-label="Año siguiente">${icon('chevr')}</button>
  </div>
  <div class="kgrid">
    <div class="kcard"><span>Ahorro neto</span><b class="${bal < 0 ? 'out-c' : 'acc'}">${money(bal, { dec: false })}</b></div>
    <div class="kcard"><span>Tasa de ahorro</span><b>${inc > 0 ? pct(bal / inc) : '—'}</b></div>
    <div class="kcard"><span>Entrada</span><b class="in-c">${money(inc, { dec: false })}</b></div>
    <div class="kcard"><span>Salida</span><b class="out-c">${money(exp, { dec: false })}</b></div>
  </div>
  <section class="card"><div class="card-h"><h3>${icon('chart', 16)}Entrada vs salida</h3><span class="legend-i"><i class="in"></i>entrada <i class="out"></i>salida</span></div>
    ${barsInOut(series.map((r) => ({ ...r, label: MONTHS_S[r.m].charAt(0).toUpperCase() })), { current: curM, year: y })}</section>
  <section class="card"><div class="card-h"><h3>${icon('trend', 16)}Ahorro acumulado</h3>${goalTarget ? `<span class="dim small">metas: ${money(goalTarget, { dec: false })}</span>` : ''}</div>
    <p class="big acc">${money(lastM >= 0 ? cum[lastM] : 0, { dec: false })}</p>
    ${line(cum, { labels: ['ENE', 'ABR', 'JUL', 'OCT', 'DIC'], goal: goalTarget || null })}</section>
  <section class="card"><div class="card-h"><h3>${icon('grid', 16)}Mapa térmico de gasto</h3></div>
    <div class="mheat">${series
      .map((r) => {
        const lvl = lvY(r.exp);
        return `<button class="mh l${lvl}${r.m === curM ? ' today' : ''}" data-act="goMonth" data-m="${r.m}" data-y="${y}"><span>${MONTHS_S[r.m].toUpperCase()}</span><b class="money">${r.exp ? `${n1(r.exp / 1000)}k` : '—'}</b></button>`;
      })
      .join('')}</div></section>
  <section class="card"><div class="card-h"><h3>${icon('orbit', 16)}Flujo de energía</h3></div>${sankey(incG, expG, { h: 300 })}</section>
  <section class="card"><div class="card-h"><h3>${icon('grid', 16)}Categorías del año</h3></div>
    ${catsY.length ? `<ul class="catlist">${catsY.map((x) => `<li>${catDot(x.cat)}<div class="grow"><div class="row-sb"><span>${esc(x.cat.name)}</span><span>${money(x.v, { dec: false })} <span class="dim">${pct(exp ? x.v / exp : 0)}</span></span></div>${progress(exp ? x.v / exp : 0, { color: x.cat.color, warn: false })}</div></li>`).join('')}</ul>` : empty('Sin gastos este año.')}
  </section>
  <section class="card warn-card"><div class="card-h"><h3>${icon('repeat', 16)}Órbitas al año</h3></div>
    <p>Tus suscripciones activas cuestan <b class="warn-c">${money(subsYear)}</b> al año.</p></section>
  <button class="btn primary wide report-btn${now.getMonth() === 11 ? ' glow' : ''}" data-act="report" data-y="${y}">${icon('film', 18)} Informe de misión ${y}</button>`;
}

// ===================== ÓRBITAS =====================
export function renderOrbitas() {
  const active = data.subs.filter((s) => s.active).sort((a, b) => a.next.localeCompare(b.next));
  const off = data.subs.filter((s) => !s.active && !s.done);
  const done = data.subs.filter((s) => s.done).sort((a, b) => b.done.localeCompare(a.done));
  const month = active.reduce((a, s) => a + monthlyEq(s), 0);
  const year = active.reduce((a, s) => a + yearCost(s), 0);
  const rate = hourlyRate();
  const cuotas = (s) => {
    const n = remaining(s);
    return `<br><span class="tag-cuotas">${n === 1 ? 'última cuota' : `quedan ${n} cuotas`} · hasta ${shortDate(s.end)} · ${money(n * s.amount)}</span>`;
  };
  const row = (s) => {
    const k = cat(s.cat);
    const f = { week: 'semana', month: 'mes', year: 'año', day: 'día' }[s.freq];
    const every = (s.every || 1) > 1 ? `cada ${s.every} ${s.freq === 'month' ? 'meses' : s.freq === 'year' ? 'años' : s.freq === 'week' ? 'semanas' : 'días'}` : `/${f}`;
    return `<li><button class="row-btn" data-act="editSub" data-id="${s.id}">${catDot(k)}<span class="grow">${esc(s.name)}
      <small>${s.active ? `próximo: ${relDay(s.next)} · ${shortDate(s.next)}` : s.done ? `completada el ${shortDate(s.done)}` : `cancelada${s.cancelled ? ` el ${shortDate(s.cancelled)}` : ''}`}${s.active && s.end ? cuotas(s) : ''}</small></span>
      <span class="r-amt"><b>${money(s.amount)}</b><small>${every}</small></span></button></li>`;
  };
  return `
  <div class="period"><h1>Órbitas <span>recurrentes</span></h1></div>
  <div class="kgrid three">
    <div class="kcard"><span>Al mes</span><b class="warn-c">${money(month)}</b></div>
    <div class="kcard"><span>Próx. 12 m</span><b>${money(year, { dec: false })}</b></div>
    <div class="kcard"><span>${rate ? 'Horas/mes' : 'Activas'}</span><b>${rate ? n1(month / rate) : active.length}</b></div>
  </div>
  <section class="card"><div class="card-h"><h3>${icon('orbit', 16)}Activas (${active.length})</h3><button class="icon-btn" data-act="addSub" aria-label="Nueva órbita">${icon('plus', 18)}</button></div>
    ${active.length ? `<ul class="rows">${active.map(row).join('')}</ul>` : `${empty('Añade suscripciones y pagos periódicos: alquiler, seguros, streaming, gimnasio… Se registrarán solos cada vez que toque.')}<button class="btn primary" data-act="addSub">${icon('plus', 18)} Nueva órbita</button>`}
  </section>
  ${off.length ? `<section class="card"><div class="card-h"><h3>${icon('x', 16)}Maldiciones rotas (${off.length})</h3></div><ul class="rows dimmed">${off.map(row).join('')}</ul></section>` : ''}
  ${done.length ? `<section class="card"><div class="card-h"><h3>${icon('check', 16)}Pagos completados (${done.length})</h3></div><ul class="rows dimmed">${done.map(row).join('')}</ul></section>` : ''}`;
}

// ===================== AJUSTES =====================
export function renderAjustes() {
  const s = data.settings;
  const L = data.local;
  const catRow = (c) => `<li><button class="row-btn" data-act="editCat" data-id="${c.id}">${catDot(c)}<span class="grow">${esc(c.name)}</span>${c.budget ? `<small class="dim">${eur(c.budget, false)}/mes</small>` : ''}${icon('chevr', 16)}</button></li>`;
  const lastSync = L.lastSync ? new Date(L.lastSync).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
  return `
  <div class="period"><h1>Ajustes <span>del sistema</span></h1></div>

  <section class="card"><div class="card-h"><h3>${icon('trophy', 16)}Logros ${achCount()}/${ACH.length}</h3><span class="dim small">racha ${streak()} d</span></div>
    <div class="ach-grid">${ACH.map((a) => {
      const got = !!data.ach[a.id];
      const show = got || !a.hidden;
      return `<div class="ach${got ? ' got' : ''}" title="${esc(show ? a.desc : 'Logro secreto')}">${icon(show ? a.icon : 'star', 20)}<b>${esc(show ? a.name : '???')}</b><small>${esc(show ? a.desc : 'Logro secreto')}</small></div>`;
    }).join('')}</div></section>

  <section class="card"><div class="card-h"><h3>${icon('eye', 16)}Tema</h3></div>
    <div class="themes">${[['cyan', '#3CE6FF'], ['verde', '#7CFFB2'], ['magenta', '#FF7AE0']]
      .map(([t, c]) => `<button class="theme-b${s.theme === t ? ' on' : ''}" data-act="theme" data-v="${t}" style="--c:${c}"><i></i>${cap(t)}</button>`)
      .join('')}</div></section>

  <section class="card"><div class="card-h"><h3>${icon('target', 16)}Presupuesto y nómina</h3></div>
    <div class="form">
      <label class="field"><span>Presupuesto mensual global (€)</span><input data-set="budget" inputmode="decimal" value="${s.budget ? String(s.budget).replace('.', ',') : ''}" placeholder="0 = sin límite"></label>
      <div class="form-row">
        <label class="field"><span>Nómina neta mensual (€)</span><input data-set="salary" inputmode="decimal" value="${s.salary ? String(s.salary).replace('.', ',') : ''}" placeholder="auto"></label>
        <label class="field"><span>Horas/mes</span><input data-set="hours" inputmode="numeric" value="${s.hours || 160}"></label>
      </div>
      <p class="hint">Sirve para traducir gastos a horas de trabajo. Si lo dejas vacío, se usa la media de tus nóminas registradas.</p>
    </div></section>

  <section class="card"><div class="card-h"><h3>${icon('grid', 16)}Categorías de gasto</h3><button class="icon-btn" data-act="addCat" data-type="expense" aria-label="Nueva categoría de gasto">${icon('plus', 18)}</button></div>
    <ul class="rows">${cats('expense').map(catRow).join('')}</ul></section>
  <section class="card"><div class="card-h"><h3>${icon('wallet', 16)}Categorías de ingreso</h3><button class="icon-btn" data-act="addCat" data-type="income" aria-label="Nueva categoría de ingreso">${icon('plus', 18)}</button></div>
    <ul class="rows">${cats('income').map(catRow).join('')}</ul></section>

  <section class="card"><div class="card-h"><h3>${icon('cloud', 16)}Google Drive</h3></div>
    <div class="form">
      <label class="field"><span>Client ID de Google</span><input data-set="clientId" autocomplete="off" spellcheck="false" value="${esc(L.clientId)}" placeholder="xxxx.apps.googleusercontent.com"></label>
      <p class="hint">Los datos se guardan en el archivo <b>${FILE_NAME}</b> de tu Drive. La app solo puede ver los archivos que crea ella misma. Última sincronización: ${lastSync}.</p>
      <button class="btn primary" data-act="sync" ${L.clientId ? '' : 'disabled'}>${icon('sync', 18)} Sincronizar ahora</button>
    </div></section>

  <section class="card"><div class="card-h"><h3>${icon('download', 16)}Datos</h3></div>
    <div class="btn-grid">
      <button class="btn ghost" data-act="exportJson">${icon('download', 16)} Exportar JSON</button>
      <button class="btn ghost" data-act="exportCsv">${icon('download', 16)} Exportar CSV</button>
      <button class="btn ghost" data-act="importJson">${icon('upload', 16)} Importar JSON</button>
      <button class="btn ghost" data-act="importCsv">${icon('upload', 16)} Importar CSV</button>
      <button class="btn ghost" data-act="demo">Cargar demo</button>
      <button class="btn ghost danger-t" data-act="reset">${icon('trash', 16)} Borrar todo</button>
    </div>
    <p class="hint">CSV: columnas fecha;tipo;importe;categoria;nota (separador ; y coma decimal, compatible con Excel en español).</p>
  </section>

  <p class="about">FIN·OS v1.0 · offline-first · tus datos viven en este dispositivo${L.clientId ? ' y en tu Drive' : ''}.<br><span class="dim">Pista: hay una terminal escondida a plena vista.</span></p>`;
}

export { DEFAULT_CARDS };
