// Pantallas: Inicio, Programa, Pagos, Equipaxe e Documentos. Só xeran HTML; as accións viven en app.js.
import { esc, eur, today, validISO, diffDays, daysBetween, dayLabel, shortDate, longDate, rangeLabel, rel, toMin, durLabel, addDays } from './utils.js';
import { KINDS, DOC_KINDS, CARRY_CATS, events, ofType, phase, warnings, tasks, money, payTimeline, driveInfo, nextEvent, stayFor } from './logic.js';
import { data } from './store.js';
import { ic } from './icons.js';

export const state = () => ({ trip: data.trip, items: Object.values(data.items), done: data.done });
const nowMin = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

// ---------- Pezas comúns ----------
const cardHead = (title, right = '') => `<div class="card-head"><h2>${title}</h2>${right}</div>`;
const link = (act, label, extra = '') => `<button class="link" data-act="${act}" ${extra}>${label}</button>`;
const bar = (pct) => `<div class="bar" role="img" aria-label="${Math.round(pct * 100)} %"><span style="width:${Math.max(0, Math.min(100, pct * 100)).toFixed(1)}%"></span></div>`;
const tagOf = (e) => (KINDS[e.kind] || KINDS.other).tag;

function eventSub(e) {
  const t = state().trip;
  const bits = [];
  if (e.kind === 'fly' || e.kind === 'transfer') {
    if (e.from || e.to) bits.push([e.from, e.to].filter(Boolean).join(' → '));
    if (e.endTime) bits.push(`chegada ${e.endTime}`);
  }
  if (e.kind === 'drive') {
    const d = driveInfo(e, t);
    if (d.mins) bits.push(durLabel(d.mins));
    if (d.km) bits.push(`${d.km} km`);
    if (d.stops.length) bits.push(`${d.stops.length} parada${d.stops.length > 1 ? 's' : ''}`);
  }
  if (e.kind === 'stay' && validISO(e.endDate)) {
    const n = diffDays(e.date, e.endDate);
    bits.push(`${n} noite${n === 1 ? '' : 's'} · saída ${shortDate(e.endDate)}`);
  }
  if (e.kind === 'car' && validISO(e.endDate)) bits.push(`devolución ${shortDate(e.endDate)}${e.endTime ? ` ${e.endTime}` : ''}`);
  if (e.place) bits.push(e.place);
  if (e.ref) bits.push(`ref. ${e.ref}`);
  return bits.join(' · ');
}

function evRow(e, { detail = false } = {}) {
  const t = state().trip;
  const src = e.by === 'axencia' ? '<span class="src">AXENCIA</span>' : '';
  let extra = '';
  if (detail && e.kind === 'drive') {
    const d = driveInfo(e, t);
    const parts = [];
    if (d.stops.length) parts.push(`Paradas: ${d.stops.join(', ')}`);
    if (d.arrival) parts.push(`chegada estimada ${d.arrival}`);
    if (d.cost) parts.push(`combustible ${eur(Math.round(d.fuel))} + peaxes ${eur(d.tolls)}`);
    extra = `<div class="ev-extra">${esc(parts.join(' · '))}${d.maps ? ` <a href="${esc(d.maps)}" target="_blank" rel="noopener">${ic('map', 14)} Abrir en Google Maps</a>` : ''}</div>`;
  }
  if (detail && e.notes) extra += `<div class="ev-extra">${esc(e.notes)}</div>`;
  return `<button class="ev" data-act="editEvent" data-id="${esc(e.id)}">
<span class="ev-time">${esc(e.time || '--:--')}</span>
<span class="ev-body"><span class="ev-title">${esc(e.title)}</span><span class="ev-sub">${esc(eventSub(e))}</span>${extra}</span>
<span class="ev-tags"><span class="tag">${tagOf(e)}</span>${src}</span>
</button>`;
}

function taskRow(t, now) {
  const late = t.due && t.due < now && !t.done;
  const d = t.due ? diffDays(now, t.due) : null;
  const when = d == null ? 'sen data' : late ? 'vencida' : d <= 7 ? rel(t.due, now) : shortDate(t.due);
  return `<label class="task ${t.done ? 'is-done' : ''}">
<input type="checkbox" data-act="toggleTask" data-id="${esc(t.id)}" ${t.done ? 'checked' : ''}>
<span class="task-body"><span class="task-title">${esc(t.title)}</span>${t.sub ? `<span class="task-sub">${esc(t.sub)}</span>` : ''}</span>
<span class="chip ${late ? 'err' : d != null && d <= 7 ? 'due' : 'line'}">${esc(when)}</span>
</label>`;
}

function alertBox(w) {
  return `<div class="alert ${w.level}">
${ic('alert', 18)}
<div class="alert-body"><strong>${esc(w.title)}</strong><span>${esc(w.sub)}</span></div>
<button class="link" data-act="ignoreWarn" data-id="${esc(w.id)}">Ignorar</button>
</div>`;
}

function payChip(p) {
  if (p.kind === 'cancel') return `<span class="chip line">${p.days == null ? 'PRAZO' : p.days < 0 ? 'PASOU' : p.days === 0 ? 'HOXE' : `${p.days} D`}</span>`;
  if (p.paid) return `<span class="chip paid">${esc(eur(p.amount))}</span>`;
  if (p.days != null && p.days < 0) return `<span class="chip err">${esc(eur(p.amount))}</span>`;
  return `<span class="chip due">${esc(eur(p.amount))}</span>`;
}

function payRow(p) {
  const label = p.kind === 'cancel' ? `Último día para cancelar: ${p.title}` : p.title;
  return `<div class="pay">
<button class="pay-main" data-act="editPay" data-id="${esc(p.id)}">
<span class="pay-date">${validISO(p.due) ? esc(shortDate(p.due).toUpperCase()) : '—'}</span>
<span class="pay-title">${esc(label)}</span>
${payChip(p)}
</button>
${p.kind === 'cancel' ? '' : `<button class="icon-btn sm ${p.paid ? 'on' : ''}" data-act="togglePaid" data-id="${esc(p.id)}" aria-label="${p.paid ? 'Marcar como pendente' : 'Marcar como pagado'}" aria-pressed="${p.paid ? 'true' : 'false'}">${ic('check', 18)}</button>`}
</div>`;
}

// ---------- Inicio ----------
export function home() {
  const s = state();
  const now = today();
  const { trip } = s;
  const ph = phase(trip, now);
  if (ph === 'none') {
    return `<section class="card empty">
<h2>Aínda non hai viaxe</h2>
<p>Pon as datas e o destino. Despois engade o programa da axencia, os pagos e a equipaxe.</p>
<div class="btns"><button class="btn primary" data-act="editTrip">Configurar a viaxe</button><button class="btn" data-act="importTrip">Importar (JSON)</button><button class="btn" data-act="loadDemo">Ver un exemplo</button></div>
</section>`;
  }

  const evs = events(s);
  const fly = evs.find((e) => e.kind === 'fly' && e.date >= (ph === 'during' ? now : '')) || evs.find((e) => e.kind === 'fly');
  const total = validISO(trip.end) ? diffDays(trip.start, trip.end) + 1 : 1;
  let hero;
  if (ph === 'before') {
    const d = diffDays(now, trip.start);
    const first = evs.find((e) => e.date >= trip.start) || evs[0];
    const sub = fly ? `Facturación en liña: ${shortDate(addDays(fly.date, -Math.max(1, Math.ceil((Number(fly.checkinH) || 24) / 24))))}` : first ? `Primeiro: ${first.title}` : `Saída: ${dayLabel(trip.start)}`;
    hero = heroBox('SAÍDA EN', d === 1 ? '1' : String(d), d === 1 ? 'día' : 'días', sub, fly);
  } else if (ph === 'during') {
    const n = diffDays(trip.start, now) + 1;
    const nx = nextEvent(s, now, nowMin());
    let big = '—';
    let unit = '';
    let sub = 'Non queda nada no programa';
    if (nx) {
      const mins = diffDays(now, nx.date) * 1440 + (toMin(nx.time) ?? 0) - nowMin();
      if (nx.date === now && nx.time) {
        big = mins < 60 ? String(Math.max(0, mins)) : String(Math.floor(mins / 60));
        unit = mins < 60 ? 'min' : `h ${String(mins % 60).padStart(2, '0')} min`;
      } else {
        big = nx.time || shortDate(nx.date);
        unit = nx.date === now ? '' : rel(nx.date, now);
      }
      sub = `${nx.time ? `${nx.time} · ` : ''}${nx.title}`;
    }
    hero = heroBox(`DÍA ${n} DE ${total} · SEGUINTE EN`, big, unit, sub, nx && (nx.kind === 'fly' || nx.kind === 'transfer' || nx.kind === 'drive') ? nx : null, nx);
  } else {
    hero = heroBox('VIAXE REMATADA', '✓', 'de volta', `${rangeLabel(trip.start, trip.end)}`, null);
  }

  const warns = warnings(s, now);
  const m = money(s);
  const pays = payTimeline(s, now);
  const upcoming = pays.filter((p) => !(p.paid || (p.kind === 'cancel' && p.days != null && p.days < 0)));
  const shownPays = [...pays.filter((p) => p.paid).slice(-1), ...upcoming].slice(0, 4);
  const ts = openTasks(s, now).slice(0, 4);
  const focus = ph === 'during' ? now : trip.start;
  const dayEvs = evs.filter((e) => e.date === focus);
  const dayN = diffDays(trip.start, focus) + 1;
  const carry = ofType(s, 'carry');
  const buy = ofType(s, 'buy');
  const buyLeft = buy.filter((b) => !b.done);

  return `${hero}
${warns.length ? `<section class="stack" aria-label="Avisos">${warns.slice(0, 3).map(alertBox).join('')}${warns.length > 3 ? `<button class="link" data-act="tab" data-tab="programa">Ver ${warns.length - 3} avisos máis</button>` : ''}</section>` : ''}
${ph === 'during' ? agencyCard(trip) : ''}
<section class="card">
${cardHead('Pagos', `<span class="mono muted">${m.total ? `faltan ${esc(eur(m.pending))}` : ''}</span>`)}
${m.total ? bar(m.pct) : ''}
${shownPays.length ? shownPays.map(payRow).join('') : '<p class="muted small">Sen pagos aínda. Engade os prazos da axencia.</p>'}
${link('tab', 'Ver todos os pagos', 'data-tab="pagos"')}
</section>
<section class="card">
${cardHead('Próximas tarefas', link('allTasks', 'Todas'))}
${ts.length ? ts.map((t) => taskRow(t, now)).join('') : '<p class="muted small">Todo feito por agora.</p>'}
</section>
${ph !== 'after' ? `<section class="stack">
<div class="sec-head"><h2>Día ${dayN} · ${esc(dayLabel(focus))}</h2>${link('tab', 'Programa completo', 'data-tab="programa"')}</div>
${dayEvs.length ? dayEvs.map((e) => evRow(e)).join('') : '<p class="muted small">Nada no programa para este día.</p>'}
${stayLine(s, focus)}
</section>` : ''}
<section class="grid2">
<button class="tile" data-act="tab" data-tab="equipaxe" data-pack="levar"><span class="muted small">Levar</span><span class="tile-num">${carry.filter((c) => c.done).length}<small> / ${carry.length} na maleta</small></span></button>
<button class="tile" data-act="tab" data-tab="equipaxe" data-pack="mercar"><span class="muted small">Mercar</span><span class="tile-num">${buyLeft.length}<small> ${buyLeft.length === 1 ? 'cousa' : 'cousas'} · ${esc(eur(buyLeft.reduce((a, b) => a + (Number(b.price) || 0), 0)))}</small></span></button>
</section>
${ph !== 'during' ? agencyCard(trip) : ''}`;
}

function heroBox(kicker, big, unit, sub, leg, nx) {
  const stub = leg && (leg.from || leg.to)
    ? `<div class="stub"><span>${esc(short(leg.from) || '···')}</span>${ic('down', 18)}<span>${esc(short(leg.to) || '···')}</span></div>`
    : nx ? `<div class="stub"><span class="tag inv">${tagOf(nx)}</span></div>` : '';
  return `<section class="hero">
<div class="hero-main"><span class="kicker">${esc(kicker)}</span>
<div class="hero-big"><span class="num">${esc(big)}</span><span class="unit">${esc(unit)}</span></div>
<span class="hero-sub">${esc(sub)}</span></div>
${stub ? `<div class="perf" aria-hidden="true"></div>${stub}` : ''}
</section>`;
}
/** "Aeroporto de Madrid-Barajas (MAD)" -> "MAD"; senón, as 3 primeiras letras. */
function short(s) {
  if (!s) return '';
  const code = String(s).match(/\b[A-Z]{3}\b/);
  return code ? code[0] : String(s).trim().slice(0, 3).toUpperCase();
}

function stayLine(s, d) {
  const st = stayFor(s, d);
  return st ? `<div class="stay-line">${ic('bed', 16)} Durmes en ${esc(st.title)}${st.place ? ` · ${esc(st.place)}` : ''}</div>` : '';
}

function agencyCard(trip) {
  if (!trip.agency && !trip.guide && !trip.emergency) return '';
  const tel = (n, label) => (n ? `<a class="btn sm" href="tel:${esc(String(n).replace(/[^\d+]/g, ''))}">${ic('phone', 16)} ${label}</a>` : '');
  return `<section class="card">
${cardHead('Axencia', link('editTrip', 'Editar'))}
<p class="small"><strong>${esc(trip.agency || 'Axencia')}</strong>${trip.guide ? ` · guía: ${esc(trip.guide)}` : ''}</p>
${trip.agencyNotes ? `<p class="small muted pre">${esc(trip.agencyNotes)}</p>` : ''}
<div class="btns">${tel(trip.agencyPhone, 'Axencia')}${tel(trip.guidePhone, 'Guía')}${tel(trip.emergency, 'Emerxencias')}</div>
</section>`;
}

// ---------- Programa ----------
export function programa() {
  const s = state();
  const now = today();
  const { trip } = s;
  const evs = events(s);
  const warns = warnings(s, now);
  const head = `<div class="sec-head"><h2>Programa</h2><button class="btn sm primary" data-act="newEvent">${ic('plus', 16)} Engadir</button></div>`;
  if (!validISO(trip.start)) return `${head}<p class="muted">Configura primeiro as datas da viaxe.</p><button class="btn primary" data-act="editTrip">Configurar a viaxe</button>`;
  const days = daysBetween(trip.start, validISO(trip.end) ? trip.end : trip.start);
  const before = evs.filter((e) => !validISO(e.date) || e.date < trip.start);
  const after = evs.filter((e) => validISO(e.date) && e.date > days[days.length - 1]);
  const block = (title, list, d) => `<section class="day ${d === now ? 'is-today' : ''}" id="d-${esc(d || title)}">
<h3>${title}</h3>
${list.length ? list.map((e) => evRow(e, { detail: true })).join('') : '<p class="muted small">Nada no programa.</p>'}
${d ? stayLine(s, d) : ''}
</section>`;
  return `${head}
${warns.length ? `<section class="stack" aria-label="Avisos">${warns.map(alertBox).join('')}</section>` : ''}
${before.length ? block('Antes da viaxe', before) : ''}
${days.map((d, i) => block(`Día ${i + 1} · ${esc(dayLabel(d))}${d === now ? ' · HOXE' : ''}`, evs.filter((e) => e.date === d), d)).join('')}
${after.length ? block('Despois', after) : ''}`;
}

// ---------- Pagos ----------
export function pagos() {
  const s = state();
  const now = today();
  const m = money(s);
  const pays = payTimeline(s, now);
  const months = {};
  for (const p of pays) {
    const k = validISO(p.due) ? p.due.slice(0, 7) : 'sen-data';
    (months[k] ||= []).push(p);
  }
  const MONTHS = ['Xaneiro', 'Febreiro', 'Marzo', 'Abril', 'Maio', 'Xuño', 'Xullo', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Decembro'];
  const mLabel = (k) => (k === 'sen-data' ? 'Sen data' : `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`);
  const road = events(s).filter((e) => e.kind === 'drive');
  return `<div class="sec-head"><h2>Pagos</h2><div class="btns"><button class="btn sm" data-act="newPay" data-kind="cancel">+ Prazo</button><button class="btn sm primary" data-act="newPay">${ic('plus', 16)} Pago</button></div></div>
<section class="hero money">
<div class="hero-main"><span class="kicker">FALTA POR PAGAR</span>
<div class="hero-big"><span class="num">${esc(eur(m.pending))}</span></div>
<span class="hero-sub">Pagado ${esc(eur(m.paid))} de ${esc(eur(m.total))}</span>
${bar(m.pct)}</div>
</section>
<section class="card">
${cardHead('Previsión total')}
<dl class="kv">
<dt>Pagos da viaxe</dt><dd>${esc(eur(m.total))}</dd>
<dt>Estrada (combustible e peaxes)</dt><dd>${esc(eur(Math.round(m.roadCost)))}</dd>
<dt>Compras</dt><dd>${esc(eur(m.buyPending + m.buyDone))}</dd>
<dt class="strong">Total</dt><dd class="strong">${esc(eur(Math.round(m.forecast)))}</dd>
${m.deposits ? `<dt>Fianzas retidas (devólvense)</dt><dd>${esc(eur(m.deposits))}</dd>` : ''}
</dl>
</section>
${pays.length ? Object.entries(months).map(([k, list]) => `<section class="card"><h3 class="month">${mLabel(k)}</h3>${list.map(payRow).join('')}</section>`).join('') : '<p class="muted">Engade os pagos da axencia (reserva, segundo pago, resto) e os prazos de cancelación gratuíta.</p>'}
${road.length ? `<section class="card">${cardHead('Estrada')}${road.map((e) => {
    const d = driveInfo(e, s.trip);
    return `<div class="kv-row"><span>${esc(e.title)}<br><span class="muted small">${d.km} km · ${esc(eur(Math.round(d.fuel)))} combustible + ${esc(eur(d.tolls))} peaxes</span></span><strong class="mono">${esc(eur(Math.round(d.cost)))}</strong></div>`;
  }).join('')}<p class="muted small">Consumo ${esc(String(s.trip.fuelL100))} l/100 km a ${esc(eur(s.trip.fuelPrice))}/l. Cámbiao en Axustes da viaxe.</p></section>` : ''}`;
}

// ---------- Equipaxe ----------
export function equipaxe() {
  const s = state();
  const tab = data.local.packTab === 'mercar' ? 'mercar' : 'levar';
  const carry = ofType(s, 'carry');
  const buy = ofType(s, 'buy');
  const seg = `<div class="seg" role="tablist">
<button role="tab" aria-selected="${tab === 'levar'}" data-act="packTab" data-pack="levar">Levar · ${carry.filter((c) => c.done).length}/${carry.length}</button>
<button role="tab" aria-selected="${tab === 'mercar'}" data-act="packTab" data-pack="mercar">Mercar · ${buy.filter((b) => !b.done).length}</button>
</div>`;
  if (tab === 'levar') {
    const groups = CARRY_CATS.map((c) => [c, carry.filter((i) => (i.cat || 'Outros') === c).sort((a, b) => a.title.localeCompare(b.title, 'gl'))]).filter(([, l]) => l.length);
    return `<div class="sec-head"><h2>Equipaxe</h2></div>${seg}
<form class="quick" data-form="carry">
<input name="title" placeholder="Engadir algo para levar" aria-label="Que levar" autocomplete="off" required>
<select name="cat" aria-label="Categoría">${CARRY_CATS.map((c) => `<option>${c}</option>`).join('')}</select>
<button class="btn primary" aria-label="Engadir">${ic('plus', 18)}</button>
</form>
${carry.length ? bar(carry.filter((c) => c.done).length / carry.length) : `<section class="card empty"><p>A lista está baleira.</p><button class="btn" data-act="carryTemplate">Cargar unha lista básica</button></section>`}
${groups.map(([c, l]) => `<section class="card"><h3 class="month">${c}</h3>${l.map((i) => `<div class="check-row ${i.done ? 'is-done' : ''}">
<label><input type="checkbox" data-act="toggleItem" data-id="${esc(i.id)}" ${i.done ? 'checked' : ''}><span>${esc(i.title)}</span></label>
<button class="icon-btn sm" data-act="delItem" data-id="${esc(i.id)}" aria-label="Borrar ${esc(i.title)}">${ic('x', 16)}</button>
</div>`).join('')}</section>`).join('')}`;
  }
  const sorted = buy.slice().sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.by || '9999').localeCompare(b.by || '9999'));
  const left = buy.filter((b) => !b.done).reduce((a, b) => a + (Number(b.price) || 0), 0);
  return `<div class="sec-head"><h2>Equipaxe</h2></div>${seg}
<form class="quick" data-form="buy">
<input name="title" placeholder="Que tes que mercar?" aria-label="Que mercar" autocomplete="off" required>
<input name="price" type="number" inputmode="decimal" min="0" step="0.01" placeholder="€" aria-label="Prezo aproximado" class="w-price">
<button class="btn primary" aria-label="Engadir">${ic('plus', 18)}</button>
</form>
<p class="muted small">Pendente: ${esc(eur(left))}. Toca unha cousa para poñerlle data límite ou marcala para mercar no destino.</p>
<section class="card">${sorted.length ? sorted.map((b) => `<div class="check-row ${b.done ? 'is-done' : ''}">
<label><input type="checkbox" data-act="toggleItem" data-id="${esc(b.id)}" ${b.done ? 'checked' : ''}><span>${esc(b.title)}</span></label>
<button class="buy-meta" data-act="editBuy" data-id="${esc(b.id)}">${b.atDest ? '<span class="chip line">NO DESTINO</span>' : validISO(b.by) ? `<span class="chip line">${esc(shortDate(b.by))}</span>` : ''}<span class="mono">${Number(b.price) ? esc(eur(b.price)) : '—'}</span></button>
</div>`).join('') : '<p class="muted small">Nada que mercar.</p>'}</section>`;
}

// ---------- Documentos ----------
export function docs() {
  const s = state();
  const now = today();
  const { trip } = s;
  const warns = warnings(s, now).filter((w) => w.id.startsWith('doc:'));
  const list = ofType(s, 'doc').sort((a, b) => (a.expires || '9999').localeCompare(b.expires || '9999'));
  const back = validISO(trip.end) ? trip.end : trip.start;
  const status = (d) => {
    if (!validISO(d.expires)) return '<span class="chip line">SEN CADUCIDADE</span>';
    if (d.expires < now) return '<span class="chip err">CADUCADO</span>';
    if (validISO(back) && d.expires < back) return '<span class="chip err">CADUCA NA VIAXE</span>';
    if (warns.some((w) => w.id === `doc:6m:${d.id}`)) return '<span class="chip due">&lt; 6 MESES</span>';
    return '<span class="chip ok">OK</span>';
  };
  return `<div class="sec-head"><h2>Documentos</h2><button class="btn sm primary" data-act="newDoc">${ic('plus', 16)} Engadir</button></div>
${warns.length ? `<section class="stack">${warns.map(alertBox).join('')}</section>` : ''}
<section class="card">
${list.length ? list.map((d) => `<button class="doc" data-act="editDoc" data-id="${esc(d.id)}">
<span class="doc-body"><span class="doc-title">${esc(d.title)}</span><span class="muted small">${esc(DOC_KINDS[d.kind] || 'Outro')}${validISO(d.expires) ? ` · caduca ${esc(shortDate(d.expires))} ${esc(d.expires.slice(0, 4))}` : ''}</span></span>
${status(d)}
</button>`).join('') : '<p class="muted small">Engade o pasaporte ou o DNI, o seguro e o carné. A app avisa se algún caduca antes da volta.</p>'}
</section>
<p class="muted small">Non fai falta gardar os números completos dos documentos: abonda co tipo e a data de caducidade.</p>
${agencyCard(trip) || `<section class="card">${cardHead('Axencia')}<p class="muted small">Garda o nome e os teléfonos da axencia e do guía para telos a man durante a viaxe.</p><button class="btn" data-act="editTrip">Engadir datos da axencia</button></section>`}`;
}

/** Tarefas pendentes. Unha vez empezada a viaxe, as de preparación que quedaron atrás xa non se mostran (os pagos si). */
function openTasks(s, now) {
  const started = validISO(s.trip.start) && now >= s.trip.start;
  return tasks(s).filter((t) => !t.done && !(started && t.auto && !t.payId && t.due && t.due < s.trip.start));
}

// ---------- Folla de tarefas ----------
export function tasksSheetBody() {
  const now = today();
  const s = state();
  const all = tasks(s);
  const open = openTasks(s, now);
  const done = all.filter((t) => t.done);
  return `${open.length ? open.map((t) => taskRow(t, now)).join('') : '<p class="muted small">Non hai tarefas pendentes.</p>'}
<button class="btn" data-act="newTask">${ic('plus', 16)} Tarefa propia</button>
${done.length ? `<details><summary>Feitas (${done.length})</summary>${done.map((t) => taskRow(t, now)).join('')}</details>` : ''}`;
}

export const headerInfo = () => {
  const t = data.trip;
  return { kicker: t.start ? `VIAXE · ${rangeLabel(t.start, t.end).toUpperCase()}` : longDate(today()), title: t.dest || t.name || 'Roteiro', demo: !!t.demo };
};
