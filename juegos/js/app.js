// Ludoteca: colección de juegos de mesa con filtros, dado que elige por ti y notas propias.
import { $, $$, esc, n1, today, ago, shortDate, norm, diffDays, download } from './utils.js';
import { actions, on, toast, openSheet, closeSheet, sheetHead, sheetOpen } from './ui.js';
import { data, load, save, onChange, note, setNote, exportable, importNotes, DEFAULT_FILTERS, DEFAULT_REPO, DEFAULT_USER, validUser } from './store.js';
import { sync, scheduleAutoSync, onStatus, preloadGis, FILE_NAME } from './drive.js';

let games = [];
let meta = { generatedAt: null, count: 0 };
let isDemo = false;
let noData = false; // el usuario aún no tiene archivo de datos
const F = () => data.local.filters;
const bggUser = () => (validUser(data.local.user) ? data.local.user : DEFAULT_USER);

// ---------- Carga de datos ----------
async function loadGames() {
  const src = data.local.demo ? 'data/demo.json' : `data/users/${bggUser().toLowerCase()}.json`;
  noData = false;
  try {
    const r = await fetch(src, { cache: 'no-cache' });
    if (r.status === 404) {
      games = [];
      meta = { generatedAt: null, count: 0, user: bggUser() };
      isDemo = false;
      noData = true;
      return;
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    games = Array.isArray(j.games) ? j.games : [];
    meta = j;
    isDemo = !!j.demo;
  } catch (e) {
    games = [];
    toast('No se pudieron cargar los juegos. ¿Hay conexión?', 'err');
  }
}

// ---------- Datos derivados ----------
const PLAYER_COLORS = ['#3f9a5a', '#2f6fb5', '#d7443e', '#c48a12'];
const colorOf = (g) => PLAYER_COLORS[g.id % PLAYER_COLORS.length];
const initials = (name) => {
  const w = String(name).replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)).toUpperCase();
};
/** Última partida: la más reciente entre la app y las registradas en BGG. */
function lastOf(g) {
  const a = note(g.id).last || null;
  const b = g.bggLast || null;
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}
const timeOf = (g) => g.time || g.maxTime || g.minTime || null;
function timeLabel(g) {
  if (g.minTime && g.maxTime && g.minTime !== g.maxTime) return `${g.minTime}–${g.maxTime}′`;
  const t = timeOf(g);
  return t ? `${t}′` : '¿?′';
}
function playersLabel(g) {
  if (!g.minP) return '¿?';
  return g.maxP && g.maxP !== g.minP ? `${g.minP}–${g.maxP}` : `${g.minP}`;
}
function countsLabel(arr) {
  if (!arr?.length) return '';
  // Agrupa consecutivos: [2,3,4,6] -> "2–4, 6"
  const out = [];
  let s = arr[0];
  let p = arr[0];
  for (const n of [...arr.slice(1), null]) {
    if (n === p + 1) {
      p = n;
      continue;
    }
    out.push(s === p ? `${s}` : `${s}–${p}`);
    s = p = n;
  }
  return out.join(', ');
}
const weightOk = (w) => w && w > 0;

function meeples(w, big = false) {
  if (!weightOk(w)) return '<span class="small">sin weight</span>';
  let html = '';
  for (let i = 0; i < 5; i++) html += `<i class="mp" style="--f:${Math.round(Math.max(0, Math.min(1, w - i)) * 100)}%"></i>`;
  return `<span class="meeples${big ? ' big' : ''}" role="img" aria-label="Weight ${n1(w)} de 5" title="Weight ${n1(w)} / 5">${html}</span>`;
}

function artHtml(g, large = false) {
  const local = g.thumb;
  const remote = large ? g.image || g.thumbSrc : g.thumbSrc;
  const src = large ? remote || local : local || remote;
  const fallback = large && local ? local : '';
  const ph = `<span aria-hidden="true">${esc(initials(g.name))}</span>`;
  if (!src) return `<div class="art" style="background:${colorOf(g)}">${ph}</div>`;
  return `<div class="art" style="background:${colorOf(g)}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"
    onerror="${fallback ? `if(!this.dataset.f){this.dataset.f=1;this.src='${esc(fallback)}';return;}` : ''}this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${esc(initials(g.name))}'}))"></div>`;
}

// ---------- Filtros ----------
const WEIGHTS = [
  { k: 'l', label: 'Ligero', hint: '< 2', test: (w) => w < 2 },
  { k: 'm', label: 'Medio', hint: '2–3', test: (w) => w >= 2 && w < 3 },
  { k: 'h', label: 'Duro', hint: '3–4', test: (w) => w >= 3 && w < 4 },
  { k: 'x', label: 'Muy duro', hint: '4+', test: (w) => w >= 4 },
];
const TIMES = [20, 30, 45, 60, 90, 120];
const AGES = [6, 8, 10, 12, 14];
const RANKS = [100, 500, 1000, 2500];
const SORTS = { name: 'Nombre', rank: 'Ranking BGG', weight: 'Weight', time: 'Duración', last: 'Menos jugados', players: 'Jugadores' };

function matches(g, f = F()) {
  if (f.q && !norm(g.name).includes(norm(f.q))) return false;
  if (f.players) {
    const n = f.players;
    if (f.best) {
      if (n >= 8 ? !g.best?.some((b) => b >= 8) : !g.best?.includes(n)) return false;
    } else {
      if (!g.minP || g.minP > n) return false;
      if (n >= 8 ? (g.maxP || 0) < 8 : g.maxP && g.maxP < n) return false;
    }
  } else if (f.best) {
    if (!g.best?.length) return false;
  }
  if (f.time) {
    const t = timeOf(g);
    if (!t || t > f.time) return false;
  }
  if (f.weights.length) {
    if (!weightOk(g.weight)) return false;
    if (!WEIGHTS.some((w) => f.weights.includes(w.k) && w.test(g.weight))) return false;
  }
  if (f.age && g.age && g.age > f.age) return false;
  if (f.rank && (!g.rank || g.rank > f.rank)) return false;
  return true;
}

function sorted(list) {
  const s = F().sort;
  const byName = (a, b) => a.name.localeCompare(b.name, 'es');
  const nullLast = (va, vb) => (va == null) - (vb == null);
  const cmp = {
    name: byName,
    rank: (a, b) => nullLast(a.rank, b.rank) || (a.rank || 0) - (b.rank || 0) || byName(a, b),
    weight: (a, b) => nullLast(weightOk(a.weight) ? 1 : null, weightOk(b.weight) ? 1 : null) || (b.weight || 0) - (a.weight || 0) || byName(a, b),
    time: (a, b) => nullLast(timeOf(a), timeOf(b)) || (timeOf(a) || 0) - (timeOf(b) || 0) || byName(a, b),
    last: (a, b) => (lastOf(a) || '0000') .localeCompare(lastOf(b) || '0000') || byName(a, b),
    players: (a, b) => (b.maxP || 0) - (a.maxP || 0) || byName(a, b),
  }[s] || byName;
  return list.slice().sort(cmp);
}

const filtered = () => sorted(games.filter((g) => matches(g)));

function activeTokens() {
  const f = F();
  const t = [];
  if (f.players) t.push({ key: 'players', label: `${f.players >= 8 ? '8+' : f.players} jugador${f.players === 1 ? '' : 'es'}` });
  if (f.best) t.push({ key: 'best', label: 'Best' });
  if (f.time) t.push({ key: 'time', label: `≤ ${f.time}′` });
  if (f.weights.length) t.push({ key: 'weights', label: `Weight: ${WEIGHTS.filter((w) => f.weights.includes(w.k)).map((w) => w.label.toLowerCase()).join(', ')}` });
  if (f.age) t.push({ key: 'age', label: `Hasta ${f.age}+ años` });
  if (f.rank) t.push({ key: 'rank', label: `Top ${f.rank}` });
  return t;
}

// ---------- Render ----------
function renderTokens() {
  const box = $('#tokens');
  const act = activeTokens();
  box.innerHTML =
    `<button class="tok${act.length ? '' : ' on'}" data-act="filters">Filtros${act.length ? ` · ${act.length}` : ''}</button>` +
    `<button class="tok" data-act="sortMenu">↕ ${esc(SORTS[F().sort])}</button>` +
    act.map((t) => `<button class="tok on x" data-act="clearFilter" data-key="${t.key}" aria-label="Quitar filtro ${esc(t.label)}">${esc(t.label)}</button>`).join('') +
    (act.length > 1 ? '<button class="tok ghost" data-act="clearAll">Limpiar</button>' : '');
}

function cardHtml(g) {
  const n = note(g.id);
  const last = lastOf(g);
  const desc = n.desc || shortDesc(g.desc);
  const best = g.best?.length ? `<span class="best">best ${countsLabel(g.best)}</span>` : '';
  return `<button class="card" data-act="detail" data-id="${g.id}">
    ${artHtml(g)}
    <div>
      <p class="name">${esc(g.name)}${g.year ? `<small>${g.year}</small>` : ''}</p>
      ${desc ? `<p class="desc">${esc(desc)}</p>` : ''}
      <div class="stats"><span>${playersLabel(g)} jug.</span>${best}<span>${timeLabel(g)}</span>${g.age ? `<span>${g.age}+</span>` : ''}${g.rank ? `<span>#${g.rank}</span>` : ''}${meeples(g.weight)}</div>
      ${n.comment ? `<div class="comment">${esc(n.comment)}</div>` : `<div class="last">Última partida: ${last ? ago(last) : 'nunca'}</div>`}
    </div>
  </button>`;
}

function shortDesc(d) {
  if (!d) return '';
  const first = d.split(/\n\s*\n|\n/)[0].trim();
  return first.length > 220 ? first.slice(0, 217).replace(/\s+\S*$/, '') + '…' : first;
}

function emptyHtml() {
  if (!games.length && noData) {
    const u = esc(bggUser());
    return `<section class="empty">
      <h2>Todavía no hay juegos de ${u}</h2>
      <p>La colección de <b>${u}</b> en BoardGameGeek aún no se ha descargado. Quien gestiona la app tiene que hacerlo una vez:</p>
      <ol>
        <li>Abrir la Action <b>Ludoteca · actualizar desde BGG</b> en GitHub.</li>
        <li>Pulsar <b>Run workflow</b>, escribir <b>${u}</b> en «Usuario de BGG» y lanzarla.</li>
        <li>En unos minutos, pulsar aquí <b>Recargar datos</b>.</li>
      </ol>
      <div class="row-btns">
        <button class="btn primary" data-act="reload">Recargar datos</button>
        <button class="btn" data-act="demo">Probar con datos de ejemplo</button>
      </div>
      <p class="muted small">¿No es tu usuario? Cámbialo en Ajustes.</p>
    </section>`;
  }
  if (!games.length) {
    return `<section class="empty">
      <h2>Tu ludoteca está vacía</h2>
      <p>Los juegos llegan desde tu colección de BoardGameGeek con una GitHub Action. Pasos, una sola vez:</p>
      <ol>
        <li>Registra la app en BGG y guarda el token como secreto <b>BGG_TOKEN</b> del repositorio.</li>
        <li>Lanza la Action <b>Ludoteca · actualizar desde BGG</b>.</li>
        <li>En unos minutos tus juegos aparecen aquí.</li>
      </ol>
      <div class="row-btns">
        <button class="btn primary" data-act="settings">Ver cómo actualizar</button>
        <button class="btn" data-act="demo">Probar con datos de ejemplo</button>
      </div>
    </section>`;
  }
  return `<section class="empty">
    <h2>Ningún juego cumple estos filtros</h2>
    <p>Prueba a quitar alguno. El que más descarta suele ser «Best».</p>
    <div class="row-btns"><button class="btn yel" data-act="clearAll">Quitar todos los filtros</button></div>
  </section>`;
}

function render() {
  const list = filtered();
  $('#count-pill').textContent = isDemo ? 'DEMO' : `${games.length} juego${games.length === 1 ? '' : 's'}`;
  $('#count-pill').classList.toggle('demo', isDemo);
  if (document.activeElement !== $('#q')) $('#q').value = F().q;
  renderTokens();
  $('#pick').disabled = !list.length;
  const main = $('#main');
  if (!list.length) {
    main.innerHTML = emptyHtml();
    return;
  }
  const demoNote = isDemo ? '<span>Datos de ejemplo con valores aproximados</span>' : '';
  main.innerHTML = `<p class="count-line"><span>${list.length === games.length ? `${list.length} juegos` : `${list.length} de ${games.length}`}</span>${demoNote}</p>
    <div class="list">${list.map(cardHtml).join('')}</div>`;
}

// ---------- Hoja de filtros ----------
function tokBtn(label, act, attrs, on) {
  return `<button class="tok${on ? ' on' : ''}" data-act="${act}" ${attrs}>${label}</button>`;
}
function filtersSheet() {
  const f = F();
  const players = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => tokBtn(n === 8 ? '8+' : n, 'setF', `data-k="players" data-v="${n}"`, f.players === n)).join('');
  const times = TIMES.map((t) => tokBtn(`≤ ${t}′`, 'setF', `data-k="time" data-v="${t}"`, f.time === t)).join('');
  const weights = WEIGHTS.map((w) => tokBtn(`${w.label} <span class="small">${w.hint}</span>`, 'toggleW', `data-v="${w.k}"`, f.weights.includes(w.k))).join('');
  const ages = AGES.map((a) => tokBtn(`${a}${a === 14 ? '+' : ''}`, 'setF', `data-k="age" data-v="${a}"`, f.age === a)).join('');
  const ranks = RANKS.map((r) => tokBtn(`Top ${r}`, 'setF', `data-k="rank" data-v="${r}"`, f.rank === r)).join('');
  const n = games.filter((g) => matches(g)).length;
  return `${sheetHead('Filtros')}
    <div class="sec"><h3>Jugadores</h3><div class="tokens">${players}</div>
      <div class="tokens">${tokBtn('Solo donde es «best»', 'setF', 'data-k="best" data-v="1"', f.best)}</div>
      <p class="muted small">«Best» sale de la encuesta de la comunidad de BGG. En juegos con pocos votos puede faltar.</p></div>
    <div class="sec"><h3>Duración máxima</h3><div class="tokens">${times}</div></div>
    <div class="sec"><h3>Weight (complejidad sobre 5)</h3><div class="tokens">${weights}</div></div>
    <div class="sec"><h3>Edad de la persona más joven</h3><div class="tokens">${ages}</div></div>
    <div class="sec"><h3>Ranking BGG</h3><div class="tokens">${ranks}</div></div>
    <div class="row-btns"><button class="btn" data-act="clearAll">Limpiar</button><button class="btn red" data-act="closeSheet">Ver ${n} juego${n === 1 ? '' : 's'}</button></div>`;
}
function refreshFilters() {
  save({ touch: false, local: true });
  render();
  if (sheetOpen() && $('.sheet [data-act="toggleW"]')) $('.sheet').innerHTML = filtersSheet();
}
on('filters', () => openSheet(filtersSheet()));
on('setF', (el) => {
  const f = F();
  const k = el.dataset.k;
  const v = Number(el.dataset.v);
  if (k === 'best') f.best = !f.best;
  else f[k] = f[k] === v ? null : v;
  refreshFilters();
});
on('toggleW', (el) => {
  const f = F();
  const v = el.dataset.v;
  f.weights = f.weights.includes(v) ? f.weights.filter((x) => x !== v) : [...f.weights, v];
  refreshFilters();
});
on('clearFilter', (el) => {
  const k = el.dataset.key;
  F()[k] = DEFAULT_FILTERS[k] instanceof Array ? [] : DEFAULT_FILTERS[k];
  refreshFilters();
});
on('clearAll', () => {
  const q = F().q;
  const sort = F().sort;
  data.local.filters = { ...DEFAULT_FILTERS, weights: [], q, sort };
  refreshFilters();
});
on('sortMenu', () => {
  openSheet(`${sheetHead('Ordenar por')}
    <div class="tokens" style="flex-wrap:wrap">${Object.entries(SORTS).map(([k, l]) => tokBtn(l, 'setSort', `data-v="${k}"`, F().sort === k)).join('')}</div>
    <p class="muted small">«Menos jugados» pone primero los que nunca has jugado y luego los que llevan más tiempo en la estantería.</p>`);
});
on('setSort', (el) => {
  F().sort = el.dataset.v;
  save({ touch: false, local: true });
  closeSheet();
  render();
});

// ---------- Ficha del juego ----------
function detailSheet(g) {
  const n = note(g.id);
  const last = lastOf(g);
  const cats = [...(g.categories || []), ...(g.mechanics || [])].slice(0, 8);
  const bggDesc = g.desc || '';
  const longDesc = bggDesc.length > 420;
  return `${sheetHead('')}
    <div class="hero">${artHtml(g, true)}
      <div><h2>${esc(g.name)}</h2>
        <p class="muted small">${[g.year, g.designers?.join(', ')].filter(Boolean).map(esc).join(' · ')}</p>
        ${cats.length ? `<div class="chips" style="margin-top:8px">${cats.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>` : ''}
      </div></div>
    <div class="grid-stats">
      <div class="st"><span>Jugadores</span><b>${playersLabel(g)}</b></div>
      <div class="st"><span>Best</span><b>${countsLabel(g.best) || '—'}</b></div>
      <div class="st"><span>Duración</span><b>${timeLabel(g)}</b></div>
      <div class="st"><span>Edad</span><b>${g.age ? `${g.age}+` : '—'}</b></div>
      <div class="st"><span>Ranking</span><b>${g.rank ? `#${g.rank}` : '—'}</b></div>
      <div class="st"><span>Nota BGG</span><b>${g.rating ? n1(g.rating) : '—'}</b></div>
      <div class="st wide"><span>Weight</span>${meeples(g.weight, true)}<b>${weightOk(g.weight) ? `${n1(g.weight)} / 5` : '—'}</b></div>
    </div>
    ${g.rec?.length ? `<p class="muted small">Recomendado por la comunidad con ${countsLabel(g.rec)} jugadores.</p>` : ''}

    <div class="sec"><h3>Última partida</h3>
      <div class="played">
        <label class="field"><span>Fecha</span><input type="date" id="n-last" value="${esc(n.last || '')}" max="${today()}"></label>
        <button class="btn go" data-act="playedToday" data-id="${g.id}">Jugado hoy</button>
      </div>
      <p class="muted small">${last ? `${ago(last)} (${shortDate(last)})` : 'Nunca'}${g.bggLast ? ` · en BGG: ${shortDate(g.bggLast)}` : ''}${n.plays || g.numplays ? ` · Partidas: ${[n.plays ? `${n.plays} en la app` : '', g.numplays ? `${g.numplays} en BGG` : ''].filter(Boolean).join(', ')}` : ''}</p>
    </div>

    <div class="sec"><h3>Mis comentarios</h3>
      <label class="field"><textarea id="n-comment" placeholder="Con quién funciona, reglas que se os olvidan, variantes...">${esc(n.comment || '')}</textarea></label></div>

    <div class="sec"><h3>Descripción</h3>
      <label class="field"><span>Mi descripción <span class="hint">(sustituye a la de BGG en la lista; las actualizaciones no la tocan)</span></span>
        <textarea id="n-desc" placeholder="${esc(shortDesc(bggDesc) || 'Escribe una descripción breve')}">${esc(n.desc || '')}</textarea></label>
      ${bggDesc ? `<p class="longdesc${longDesc ? ' clamp' : ''}" id="bgg-desc">${esc(bggDesc)}</p>${longDesc ? '<button class="linkish" data-act="moreDesc">Leer entera</button>' : ''}` : ''}
    </div>
    <div class="row-btns">
      ${g.demo ? '' : `<a class="btn" href="https://boardgamegeek.com/boardgame/${g.id}" target="_blank" rel="noopener">Ver en BGG</a>`}
      <button class="btn" data-act="closeSheet">Cerrar</button>
    </div>
    <p class="muted small">ID de BGG: ${g.id}${g.updated ? ` · datos del ${shortDate(g.updated)}` : ''}${g.manual ? ' · añadido por ID, no está en tu colección de BGG' : ''}</p>`;
}

let saveTimer = null;
function bindDetail(sheet, g) {
  const commit = () => {
    const n = note(g.id);
    const next = { comment: $('#n-comment', sheet).value.trim(), desc: $('#n-desc', sheet).value.trim(), last: $('#n-last', sheet).value };
    if (Object.keys(next).every((k) => (n[k] || '') === next[k])) return;
    setNote(g.id, next);
    save();
  };
  for (const id of ['#n-comment', '#n-desc']) {
    $(id, sheet).addEventListener('input', () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(commit, 500);
    });
  }
  $('#n-last', sheet).addEventListener('change', commit);
  return () => {
    clearTimeout(saveTimer);
    commit();
  };
}

function openDetail(id) {
  const g = games.find((x) => x.id === id);
  if (!g) return;
  let flush = () => {};
  const sheet = openSheet(detailSheet(g), { onClose: () => (flush(), render()) });
  flush = bindDetail(sheet, g);
}
on('detail', (el) => openDetail(Number(el.dataset.id)));
on('moreDesc', (el) => {
  $('#bgg-desc')?.classList.remove('clamp');
  el.remove();
});

function markPlayed(g) {
  const n = note(g.id);
  setNote(g.id, { last: today(), plays: (n.last === today() ? n.plays || 1 : (n.plays || 0) + 1) });
  save();
}
on('playedToday', (el) => {
  const g = games.find((x) => x.id === Number(el.dataset.id));
  if (!g) return;
  markPlayed(g);
  const inp = $('#n-last');
  if (inp) inp.value = today();
  toast(`Apuntada partida a ${g.name}.`);
});

// ---------- Elige por mí ----------
const PIPS = {
  1: [[50, 50]],
  2: [[25, 25], [75, 75]],
  3: [[25, 25], [50, 50], [75, 75]],
  4: [[25, 25], [75, 25], [25, 75], [75, 75]],
  5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]],
  6: [[25, 22], [75, 22], [25, 50], [75, 50], [25, 78], [75, 78]],
};
const pips = (n, size) => PIPS[n].map(([x, y]) => `<i style="left:calc(${x}% - ${size / 2}px);top:calc(${y}% - ${size / 2}px)"></i>`).join('');

/** Peso de cada juego en el sorteo: cuanto más tiempo sin jugarlo, más papeletas. */
function ticketWeight(g) {
  const l = lastOf(g);
  const days = l ? Math.max(0, diffDays(l, today())) : 730;
  return Math.sqrt(Math.max(7, Math.min(days, 730)));
}
function drawOne(list, exclude) {
  const pool = list.length > 1 && exclude ? list.filter((g) => g.id !== exclude) : list;
  const total = pool.reduce((s, g) => s + ticketWeight(g), 0);
  let r = Math.random() * total;
  for (const g of pool) {
    r -= ticketWeight(g);
    if (r <= 0) return g;
  }
  return pool[pool.length - 1];
}

let rerolls = 0;
let lastPick = null;
let rerollLocked = false;
function pickSheet(g, list) {
  const face = 1 + Math.floor(Math.random() * 6);
  const l = lastOf(g);
  const why = l ? `Última partida: ${ago(l)}.` : 'Todavía no lo habéis estrenado.';
  return `${sheetHead('El dado ha hablado')}
    <div class="roll-stage"><div class="big-die rolling">${pips(face, 14)}</div></div>
    <div class="result">${cardHtml(g)}</div>
    <p class="why">${esc(why)} Elegido entre ${list.length} juego${list.length === 1 ? '' : 's'}; los menos jugados tienen más papeletas.</p>
    <div class="row-btns">
      <button class="btn" data-act="reroll" ${rerollLocked || list.length < 2 ? 'disabled' : ''}>Otra tirada</button>
      <button class="btn go" data-act="playThis" data-id="${g.id}">¡Jugamos a este!</button>
    </div>`;
}
function doPick(inPlace = false) {
  const list = filtered();
  if (!list.length) return;
  const g = drawOne(list, lastPick);
  lastPick = g.id;
  const open = inPlace && $('.sheet [data-act="reroll"]');
  if (open) $('.sheet').innerHTML = pickSheet(g, list);
  else openSheet(pickSheet(g, list));
}
on('pick', () => {
  rerolls = 0;
  rerollLocked = false;
  doPick();
});
on('reroll', () => {
  rerolls++;
  if (rerolls >= 6) {
    rerollLocked = true;
    egg('analysis', 'Parálisis por análisis detectada. Tirada de salvación fallida: se juega a este.');
    $('.sheet [data-act="reroll"]')?.setAttribute('disabled', '');
    return;
  }
  doPick(true);
});
on('playThis', (el) => {
  const g = games.find((x) => x.id === Number(el.dataset.id));
  if (!g) return;
  markPlayed(g);
  closeSheet();
  toast(`¡A jugar a ${g.name}! Partida apuntada.`);
  render();
});

// ---------- Ajustes ----------
const repo = () => (data.local.repo || DEFAULT_REPO).trim();
const actionUrl = () => `https://github.com/${repo()}/actions/workflows/ludoteca-bgg.yml`;
function fmtStamp(s) {
  if (!s) return 'nunca';
  const d = new Date(s);
  return d.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
}
function settingsSheet() {
  const L = data.local;
  return `${sheetHead('Ajustes')}
    <div class="sec"><h3>Datos de BGG</h3>
      <p class="muted">${isDemo ? 'Estás viendo <b>datos de ejemplo</b>.' : noData ? `Aún no hay datos de <b>${esc(bggUser())}</b>.` : `${games.length} juegos de <b>${esc(meta.user || bggUser())}</b>. Última actualización: ${fmtStamp(meta.generatedAt)}.`}</p>
      <div class="row-btns">
        <a class="btn primary" href="${esc(actionUrl())}" target="_blank" rel="noopener">Actualizar desde BGG</a>
        <button class="btn" data-act="reload">Recargar datos</button>
      </div>
      <p class="muted small">Se abre GitHub (solo funciona para quien gestiona el repositorio): pulsa <b>Run workflow</b>, escribe <b>${esc(bggUser())}</b> en «Usuario de BGG», deja «IDs» vacío y vuelve a pulsar <b>Run workflow</b>. Tarda unos minutos; después pulsa <b>Recargar datos</b>.</p>
      ${isDemo || L.demo ? '<button class="btn yel" data-act="demoOff">Salir del modo demo</button>' : '<button class="btn" data-act="demo">Ver datos de ejemplo</button>'}
    </div>
    <div class="sec"><h3>Ludoteca de</h3>
      <div class="played">
        <label class="field"><span>Usuario de BGG</span><input id="bgg-user" value="${esc(bggUser())}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <button class="btn" data-act="changeUser">Cambiar</button>
      </div>
      <button class="btn" data-act="shareLink">Copiar enlace para compartir</button>
      <p class="muted small">El enlace abre la app directamente con la colección de este usuario. Tus comentarios y partidas se quedan en tu móvil.</p>
      <p class="muted small" id="share-out" hidden></p>
    </div>
    <div class="sec"><h3>Añadir o refrescar un juego por ID</h3>
      <label class="field"><span>ID de BGG <span class="hint">(el número de la URL: boardgamegeek.com/boardgame/<b>266192</b>/wingspan)</span></span>
        <input id="add-id" inputmode="numeric" placeholder="266192, 230802"></label>
      <button class="btn" data-act="addById">Copiar IDs y abrir GitHub</button>
      <p class="muted small">Pega los IDs en el campo «IDs» de la Action. Sirve para juegos que no están en tu colección de BGG o para refrescar solo unos pocos.</p>
    </div>
    <div class="sec"><h3>Google Drive</h3>
      <p class="muted small">Sincroniza tus comentarios, descripciones y partidas en <b>${FILE_NAME}</b>. Sirve el mismo Client ID que en FIN·OS: el origen es el mismo.</p>
      <label class="field"><span>Client ID de Google</span><input id="cid" value="${esc(L.clientId)}" placeholder="xxxx.apps.googleusercontent.com" autocomplete="off"></label>
      <div class="row-btns"><button class="btn primary" data-act="syncNow">Sincronizar ahora</button></div>
      <p class="muted small">Última sincronización: ${L.lastSync ? fmtStamp(L.lastSync) : 'nunca'}</p>
    </div>
    <div class="sec"><h3>Copia de seguridad</h3>
      <div class="row-btns"><button class="btn" data-act="exportNotes">Exportar notas</button>
        <label class="btn" for="imp">Importar notas</label><input type="file" id="imp" accept="application/json,.json" hidden></div>
    </div>
    <div class="sec"><h3>Repositorio</h3>
      <label class="field"><span>Repositorio de GitHub con la Action</span><input id="repo" value="${esc(repo())}" autocomplete="off"></label>
    </div>`;
}
on('settings', () => {
  const s = openSheet(settingsSheet(), {
    onClose: () => {
      const cid = $('#cid', s)?.value.trim();
      const rp = $('#repo', s)?.value.trim();
      if (cid !== undefined) data.local.clientId = cid;
      if (rp && /^[\w.-]+\/[\w.-]+$/.test(rp)) data.local.repo = rp;
      save({ touch: false, local: true });
      updateSyncBtn();
    },
  });
  $('#imp', s).addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      importNotes(JSON.parse(await file.text()));
      save();
      toast('Notas importadas.');
      render();
    } catch (err) {
      toast(err.message || 'No se pudo leer el archivo.', 'err');
    }
  });
});
async function switchUser(u) {
  data.local.user = u;
  data.local.demo = false;
  save({ touch: false, local: true });
  await loadGames();
  render();
}
on('changeUser', async () => {
  const u = $('#bgg-user').value.trim();
  if (!validUser(u)) return toast('Usuario no válido: solo letras, números, punto, guion y guion bajo.', 'err');
  closeSheet();
  await switchUser(u);
  toast(noData ? `Aún no hay datos de ${u}.` : `Ludoteca de ${u}: ${games.length} juegos.`);
});
const shareUrl = () => `${location.origin}${location.pathname}?u=${encodeURIComponent(bggUser())}`;
on('shareLink', async () => {
  const url = shareUrl();
  const out = $('#share-out');
  if (out) {
    out.textContent = url;
    out.hidden = false;
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Enlace copiado.');
  } catch {
    toast('Copia el enlace que aparece debajo.');
  }
});
on('reload', async () => {
  await loadGames();
  render();
  closeSheet();
  toast(`Datos recargados: ${games.length} juegos.`);
});
on('demo', async () => {
  data.local.demo = true;
  save({ touch: false, local: true });
  await loadGames();
  closeSheet();
  render();
  toast('Modo demo: datos de ejemplo con valores aproximados.');
});
on('demoOff', async () => {
  data.local.demo = false;
  save({ touch: false, local: true });
  await loadGames();
  closeSheet();
  render();
});
on('addById', async () => {
  const raw = $('#add-id').value;
  const ids = [...new Set((raw.match(/\d+/g) || []).map(Number))].filter((n) => n > 0);
  if (!ids.length) return toast('Escribe al menos un ID numérico.', 'err');
  const txt = ids.join(', ');
  try {
    await navigator.clipboard.writeText(txt);
    toast(`Copiado: ${txt}. Pégalo en «IDs» de la Action.`);
  } catch {
    toast(`Pega esto en «IDs»: ${txt}`);
  }
  window.open(actionUrl(), '_blank', 'noopener');
});
on('syncNow', async () => {
  const cid = $('#cid')?.value.trim();
  if (cid !== undefined) data.local.clientId = cid;
  save({ touch: false, local: true });
  updateSyncBtn();
  if (await sync(true)) render();
});
on('sync', async () => {
  if (await sync(true)) render();
});
on('exportNotes', () => download(`ludoteca-notas-${today()}.json`, JSON.stringify(exportable(), null, 2)));

function updateSyncBtn() {
  $('#btn-sync').hidden = !data.local.clientId;
}

// ---------- Easter eggs ----------
function egg(key, msg) {
  toast(msg, 'egg');
  if (!data.meta.eggs[key]) {
    data.meta.eggs[key] = Date.now();
    save();
  }
}
let sixes = 0;
on('logo', (el) => {
  const face = 1 + Math.floor(Math.random() * 6);
  el.innerHTML = pips(face, 6);
  el.classList.remove('rolling');
  void el.offsetWidth;
  el.classList.add('rolling');
  sixes = face === 6 ? sixes + 1 : 0;
  if (sixes === 3) {
    sixes = 0;
    egg('triple6', '¡Triple seis! Hoy eliges tú el juego y nadie protesta.');
    meepleRain();
  }
});
function meepleRain() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'rain';
  const cols = ['#d7443e', '#2f6fb5', '#f1b52c', '#3f9a5a', '#7a4fb5', '#1f2a44'];
  for (let i = 0; i < 40; i++) {
    const m = document.createElement('i');
    m.style.left = `${Math.random() * 100}%`;
    m.style.background = cols[i % cols.length];
    m.style.animationDuration = `${1.6 + Math.random() * 1.8}s`;
    m.style.animationDelay = `${Math.random() * 0.8}s`;
    m.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    box.append(m);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 4000);
}
const SEARCH_EGGS = {
  meeple: () => (meepleRain(), egg('meeple', 'Meeples por todas partes.')),
  'tira un dado': () => actions.logo($('#logo-die')),
  xyzzy: () => egg('xyzzy', 'Una voz hueca dice: «Tonto».'),
};

// ---------- Arranque ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) {
    e.preventDefault();
    fn(el, e);
  }
});
// Los enlaces reales (Actualizar, Ver en BGG) no llevan data-act, así que abren con normalidad.

let qTimer = null;
$('#q').addEventListener('input', (e) => {
  clearTimeout(qTimer);
  qTimer = setTimeout(() => {
    const v = e.target.value;
    const hit = SEARCH_EGGS[norm(v)];
    if (hit) hit();
    F().q = v;
    save({ touch: false, local: true });
    render();
  }, 150);
});

onChange((opts) => {
  if (!opts.local && opts.sync !== false) scheduleAutoSync();
});
onStatus((s) => $('#btn-sync').setAttribute('data-state', s));

async function start() {
  load();
  // Enlace compartido: ?u=usuario fija la colección y se recuerda (la app instalada abre sin el parámetro).
  const qu = new URLSearchParams(location.search).get('u');
  if (qu && validUser(qu)) {
    data.local.user = qu;
    data.local.demo = false;
    save({ touch: false, local: true });
    history.replaceState(null, '', location.pathname);
  }
  $('#logo-die').innerHTML = pips(5, 6);
  $('.pick .die').innerHTML = pips(3, 5);
  updateSyncBtn();
  render();
  await loadGames();
  render();
  preloadGis();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();
