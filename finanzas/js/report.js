// F4: informe de misión anual (tipo resumen del año).
import { data } from './store.js';
import { totals, txIn, groupCat, yearSeries, hourlyRate, streak } from './calc.js';
import { esc, eur, pct, MONTHS, cap, n1 } from './utils.js';
import { ACH, unlock } from './achievements.js';
import { icon } from './icons.js';

export function openReport(y) {
  const list = txIn(String(y));
  const { inc, exp, bal } = totals(list);
  const series = yearSeries(y).filter((r) => r.exp > 0);
  const maxM = series.reduce((a, r) => (!a || r.exp > a.exp ? r : a), null);
  const minM = series.reduce((a, r) => (!a || r.exp < a.exp ? r : a), null);
  const top = groupCat(list)[0];
  const subsPaid = list.filter((t) => t.sub).reduce((a, t) => a + t.amount, 0);
  const rate = hourlyRate();
  const got = ACH.filter((a) => data.ach[a.id]).length;

  const slides = [
    `<p class="r-k">Transmisión entrante</p><h2>Informe de misión<br><span class="acc">${y}</span></h2><p class="muted">Toca para avanzar.</p>`,
    `<p class="r-k">Balance energético</p><h2 class="acc money">${esc(eur(bal, false))}</h2><p>de ahorro neto</p>
     <div class="r-grid"><div><span>Entrada</span><b class="money">${esc(eur(inc, false))}</b></div><div><span>Salida</span><b class="money">${esc(eur(exp, false))}</b></div><div><span>Tasa</span><b>${inc > 0 ? pct(bal / inc) : '—'}</b></div></div>`,
    maxM
      ? `<p class="r-k">Picos de consumo</p><h2>${cap(MONTHS[maxM.m])}</h2><p>fue tu mes más caro: <b class="money">${esc(eur(maxM.exp, false))}</b></p>
         <p class="muted">El más austero: ${cap(MONTHS[minM.m])}, con <span class="money">${esc(eur(minM.exp, false))}</span>.</p>`
      : `<p class="r-k">Picos de consumo</p><h2>Sin datos</h2><p class="muted">Registra gastos y aquí aparecerán.</p>`,
    top
      ? `<p class="r-k">Sector dominante</p><div class="r-ic" style="color:${top.cat.color}">${icon(top.cat.icon, 56)}</div><h2>${esc(top.cat.name)}</h2>
         <p>se llevó el <b>${pct(exp ? top.v / exp : 0)}</b> de tus gastos (<span class="money">${esc(eur(top.v, false))}</span>).</p>`
      : `<p class="r-k">Sector dominante</p><h2>—</h2>`,
    `<p class="r-k">Órbitas recurrentes</p><h2 class="money">${esc(eur(subsPaid, false))}</h2><p>pagados en suscripciones</p>
     ${rate > 0 ? `<p class="muted">Equivale a <b>${n1(subsPaid / rate)} horas</b> de tu trabajo.</p>` : ''}`,
    `<p class="r-k">Bitácora</p><h2>${list.length}</h2><p>movimientos registrados</p><p class="muted">Racha actual: ${streak()} días · Logros: ${got}/${ACH.length}</p>`,
    `<p class="r-k">Fin de la transmisión</p><h2>Buen viaje,<br>capitán/a.</h2><p class="muted">${bal > 0 ? 'Cierras el año en positivo. Los escudos aguantan.' : 'Año exigente. El próximo salto será mejor calibrado.'}</p>`,
  ];

  let i = 0;
  const el = document.createElement('div');
  el.className = 'report';
  const paint = () => {
    el.innerHTML = `<div class="r-bars">${slides.map((_, k) => `<span class="${k <= i ? 'on' : ''}"></span>`).join('')}</div>
      <button class="icon-btn r-x" aria-label="Cerrar informe">${icon('x', 22)}</button>
      <div class="r-slide">${slides[i]}</div>`;
  };
  el.addEventListener('click', (e) => {
    if (e.target.closest('.r-x')) return el.remove();
    const left = e.clientX < innerWidth / 3;
    if (left) i = Math.max(0, i - 1);
    else if (i < slides.length - 1) i++;
    else return el.remove();
    paint();
  });
  paint();
  document.body.append(el);
  unlock('report');
}
