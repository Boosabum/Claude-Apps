// Ludoteca · sincronización con BoardGameGeek.
// Se ejecuta en una GitHub Action (o en local) y genera ../data/users/<usuario>.json y ../data/img/.
// Cada usuario de BGG tiene su archivo; las miniaturas se comparten entre todos.
//
// Variables de entorno:
//   BGG_TOKEN  Token de aplicación de BGG (obligatorio). https://boardgamegeek.com/applications
//   BGG_USER   Usuario de BGG cuya colección se descarga (por defecto: boosabum)
//   BGG_IDS    Opcional. IDs separados por comas: solo se actualizan o añaden esos juegos.
//   BGG_FIXTURES  Solo para pruebas: carpeta con respuestas XML guardadas (no llama a BGG).

import { XMLParser } from 'fast-xml-parser';
import { readFile, writeFile, mkdir, readdir, unlink, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(HERE, '../data');
const USERS = path.join(DATA, 'users');
const IMG = path.join(DATA, 'img');
const BASE = 'https://boardgamegeek.com/xmlapi2';

const TOKEN = (process.env.BGG_TOKEN || '').trim();
const USER = (process.env.BGG_USER || 'boosabum').trim();
const OUT = path.join(USERS, `${USER.toLowerCase()}.json`);
const IDS_RAW = (process.env.BGG_IDS || '').trim();
const FIXTURES = process.env.BGG_FIXTURES || '';

const THING_BATCH = 20; // BGG acepta como mucho 20 IDs por petición a /thing
const GAP_MS = FIXTURES ? 0 : 5000; // pausa entre peticiones para no saturar BGG
const MAX_DESC = 3000;

const log = (...a) => console.log('[ludoteca]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function fail(msg) {
  console.error(`\n::error::${msg}\n`);
  process.exit(1);
}

// ---------- Validación de entrada ----------
if (!/^[A-Za-z0-9_.-]{1,60}$/.test(USER)) fail(`Usuario de BGG no válido: "${USER}"`);
let IDS = [];
if (IDS_RAW) {
  if (!/^[\d,\s]+$/.test(IDS_RAW)) fail('BGG_IDS solo admite números separados por comas, por ejemplo: 266192, 230802');
  IDS = [...new Set(IDS_RAW.split(/[,\s]+/).filter(Boolean).map(Number))].filter((n) => n > 0);
}
if (!TOKEN && !FIXTURES) {
  fail('Falta el secreto BGG_TOKEN. Regístrala en https://boardgamegeek.com/applications y guárdalo en Settings > Secrets and variables > Actions del repositorio.');
}

// ---------- HTTP ----------
let lastCall = 0;
async function getXml(urlPath, fixtureName) {
  if (FIXTURES) return readFile(path.join(FIXTURES, fixtureName), 'utf8');
  const url = `${BASE}/${urlPath}`;
  for (let attempt = 1; attempt <= 12; attempt++) {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    let res;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${TOKEN}`, 'User-Agent': 'Ludoteca/1.0 (uso personal; GitHub Action)', Accept: 'application/xml' },
      });
    } catch (e) {
      log(`Error de red (${e.message}). Reintento ${attempt}...`);
      await sleep(5000 * attempt);
      continue;
    }
    if (res.status === 200) return res.text();
    if (res.status === 202) {
      // BGG prepara la colección en segundo plano y pide volver más tarde.
      log('BGG está preparando la colección, espero...');
      await sleep(Math.min(5000 * attempt, 30000));
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      fail(`BGG rechazó el token (HTTP ${res.status}). Revisa que BGG_TOKEN sea correcto y que la aplicación esté aprobada en https://boardgamegeek.com/applications`);
    }
    if (res.status === 429 || res.status >= 500) {
      log(`BGG respondió ${res.status}. Espero y reintento (${attempt})...`);
      await sleep(Math.min(10000 * attempt, 60000));
      continue;
    }
    fail(`BGG respondió HTTP ${res.status} para ${url}`);
  }
  fail(`BGG no respondió tras varios intentos: ${url}`);
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  processEntities: true,
  htmlEntities: true,
  parseAttributeValue: false,
  isArray: (name, _jpath, _leaf, isAttribute) => !isAttribute && ['item', 'name', 'link', 'poll', 'results', 'result', 'rank', 'play', 'poll-summary'].includes(name),
});

// ---------- Utilidades de parseo ----------
const num = (v) => {
  const n = Number(typeof v === 'object' && v !== null ? v.value : v);
  return Number.isFinite(n) ? n : null;
};
const text = (v) => (typeof v === 'string' ? v : v?.['#text'] ?? '').toString().trim();

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bull: '•', times: '×', eacute: 'é', aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß', egrave: 'è', agrave: 'à', ccedil: 'ç', deg: '°', frac12: '½', copy: '©', reg: '®', trade: '™' };
function decodeEntities(s) {
  // BGG suele escapar dos veces las descripciones (&amp;#10;), así que se decodifica hasta que no cambie.
  for (let i = 0; i < 3; i++) {
    const next = s
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
      .replace(/&([a-z]+\d*);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);
    if (next === s) break;
    s = next;
  }
  return s;
}

function cleanDesc(raw) {
  let s = decodeEntities(text(raw)).replace(/\r/g, '');
  s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (s.length > MAX_DESC) s = s.slice(0, MAX_DESC).replace(/\s+\S*$/, '') + '…';
  return s;
}

/** Recomendación de jugadores a partir de la encuesta de la comunidad. */
function playerPoll(item) {
  const poll = (item.poll || []).find((p) => p.name === 'suggested_numplayers');
  const best = [];
  const rec = [];
  let votes = 0;
  if (poll) {
    votes = Number(poll.totalvotes) || 0;
    let top = null;
    for (const r of poll.results || []) {
      if (String(r.numplayers).includes('+')) continue; // "5+" significa más que el máximo
      const n = Number(r.numplayers);
      if (!Number.isFinite(n)) continue;
      const v = Object.fromEntries((r.result || []).map((x) => [x.value, Number(x.numvotes) || 0]));
      const B = v['Best'] || 0;
      const R = v['Recommended'] || 0;
      const N = v['Not Recommended'] || 0;
      const total = B + R + N;
      if (!total) continue;
      if (B > 0 && B >= R && B > N) best.push(n);
      if (B + R > N) rec.push(n);
      if (!top || B / total > top.ratio) top = { n, ratio: B / total };
    }
    if (!best.length && top && top.ratio > 0) best.push(top.n);
  }
  if (!best.length) {
    // Respaldo: resumen que BGG añade a la ficha ("Best with 3–4 players").
    const sum = (item['poll-summary'] || []).find((p) => p.name === 'suggested_numplayers');
    const bw = (sum?.result || []).find((x) => x.name === 'bestwith')?.value || '';
    best.push(...parseCounts(bw));
    if (!rec.length) {
      const rw = (sum?.result || []).find((x) => /recom+endedwith/.test(x.name))?.value || '';
      rec.push(...parseCounts(rw));
    }
  }
  return { best: [...new Set(best)].sort((a, b) => a - b), rec: [...new Set(rec)].sort((a, b) => a - b), pollVotes: votes };
}

function parseCounts(str) {
  const out = [];
  const body = String(str).replace(/^[^\d]*/, '');
  for (const part of body.split(/,|\bor\b|\band\b/)) {
    const m = part.match(/(\d+)\s*[–-]\s*(\d+)/);
    if (m) for (let i = Number(m[1]); i <= Number(m[2]) && i < 30; i++) out.push(i);
    else {
      const d = part.match(/(\d+)/);
      if (d) out.push(Number(d[1]));
    }
  }
  return out;
}

function parseThing(item) {
  const names = item.name || [];
  const primary = names.find((n) => n.type === 'primary') || names[0] || {};
  const links = item.link || [];
  const linkVals = (type, max = 99) => links.filter((l) => l.type === type).map((l) => decodeEntities(l.value)).slice(0, max);
  const ratings = item.statistics?.ratings || {};
  const ranks = ratings.ranks?.rank || [];
  const main = ranks.find((r) => r.name === 'boardgame');
  const rankNum = main && /^\d+$/.test(String(main.value)) ? Number(main.value) : null;
  const weight = num(ratings.averageweight);
  return {
    id: Number(item.id),
    type: item.type,
    name: decodeEntities(primary.value || ''),
    year: num(item.yearpublished),
    image: text(item.image),
    thumbSrc: text(item.thumbnail),
    desc: cleanDesc(item.description),
    minP: num(item.minplayers),
    maxP: num(item.maxplayers),
    ...playerPoll(item),
    time: num(item.playingtime),
    minTime: num(item.minplaytime),
    maxTime: num(item.maxplaytime),
    age: num(item.minage),
    rank: rankNum,
    rating: round(num(ratings.average), 2),
    bayes: round(num(ratings.bayesaverage), 2),
    usersRated: num(ratings.usersrated),
    weight: weight ? round(weight, 2) : null, // 0 = sin votos
    weightVotes: num(ratings.numweights),
    categories: linkVals('boardgamecategory', 6),
    mechanics: linkVals('boardgamemechanic', 8),
    designers: linkVals('boardgamedesigner', 3),
  };
}
const round = (n, d) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

// ---------- Descargas ----------
async function fetchCollection() {
  log(`Descargando la colección de ${USER}...`);
  const xml = await getXml(`collection?username=${encodeURIComponent(USER)}&own=1&excludesubtype=boardgameexpansion`, 'collection.xml');
  const doc = parser.parse(xml);
  if (doc.errors) fail(`BGG: ${text(doc.errors?.error?.message) || 'error en la colección'}`);
  if (doc.message) fail(`BGG: ${text(doc.message)}`);
  const items = doc.items?.item || [];
  const out = new Map();
  for (const it of items) {
    const id = Number(it.objectid);
    if (!id) continue;
    out.set(id, { numplays: Number(it.numplays) || 0, collName: text(it.name?.[0]) });
  }
  log(`Colección: ${out.size} juegos en propiedad (sin expansiones).`);
  return out;
}

async function fetchThings(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += THING_BATCH) {
    const chunk = ids.slice(i, i + THING_BATCH);
    log(`Fichas ${i + 1}-${i + chunk.length} de ${ids.length}...`);
    const xml = await getXml(`thing?id=${chunk.join(',')}&stats=1`, `thing-${i / THING_BATCH}.xml`);
    const doc = parser.parse(xml);
    for (const it of doc.items?.item || []) out.push(parseThing(it));
  }
  return out;
}

async function fetchLastPlays() {
  const last = new Map();
  try {
    for (let page = 1; page <= 20; page++) {
      const xml = await getXml(`plays?username=${encodeURIComponent(USER)}&page=${page}`, `plays-${page}.xml`);
      const doc = parser.parse(xml);
      const plays = doc.plays?.play || [];
      for (const p of plays) {
        const id = Number([].concat(p.item || [])[0]?.objectid);
        const date = String(p.date || '');
        if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date === '0000-00-00') continue;
        if (!last.has(id) || last.get(id) < date) last.set(id, date);
      }
      const total = Number(doc.plays?.total) || 0;
      if (!plays.length || page * 100 >= total) break;
    }
  } catch (e) {
    log(`No se pudieron leer las partidas registradas: ${e.message}`);
  }
  log(`Partidas registradas en BGG: última fecha de ${last.size} juegos.`);
  return last;
}

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function saveThumb(game, prev) {
  if (!game.thumbSrc) return prev?.thumb || null;
  const ext = (game.thumbSrc.match(/\.(jpe?g|png|webp|gif)(?:$|\?)/i)?.[1] || 'jpg').toLowerCase().replace('jpeg', 'jpg');
  const rel = `data/img/${game.id}.${ext}`;
  const abs = path.join(DATA, '..', rel);
  if (prev?.thumbSrc === game.thumbSrc && prev?.thumb === rel && (await exists(abs))) return rel;
  if (FIXTURES) return prev?.thumb || null;
  try {
    const r = await fetch(game.thumbSrc, { headers: { 'User-Agent': 'Ludoteca/1.0 (uso personal)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    await writeFile(abs, Buffer.from(await r.arrayBuffer()));
    return rel;
  } catch (e) {
    log(`Sin miniatura para ${game.name}: ${e.message}`);
    return prev?.thumb || null;
  }
}

// ---------- Principal ----------
async function main() {
  await mkdir(IMG, { recursive: true });
  await mkdir(USERS, { recursive: true });
  let prev = { games: [] };
  try {
    prev = JSON.parse(await readFile(OUT, 'utf8'));
  } catch {
    /* primera ejecución */
  }
  const byId = new Map((prev.games || []).map((g) => [g.id, g]));

  let targetIds;
  let collection = null;
  if (IDS.length) {
    log(`Modo por IDs: ${IDS.join(', ')}`);
    targetIds = IDS;
  } else {
    collection = await fetchCollection();
    targetIds = [...collection.keys()];
    // Fuera los que ya no están en la colección, salvo los añadidos a mano por ID.
    for (const [id, g] of byId) if (!collection.has(id) && !g.manual) byId.delete(id);
    // Los añadidos a mano que siguen en la lista también se refrescan.
    for (const [id, g] of byId) if (g.manual && !targetIds.includes(id)) targetIds.push(id);
  }

  const things = await fetchThings(targetIds);
  const found = new Set(things.map((t) => t.id));
  const missing = targetIds.filter((id) => !found.has(id));
  if (missing.length) log(`BGG no devolvió ficha para: ${missing.join(', ')}`);

  const plays = await fetchLastPlays();

  for (const t of things) {
    const old = byId.get(t.id);
    const inColl = collection ? collection.has(t.id) : !!(old && !old.manual);
    const g = {
      ...t,
      numplays: collection?.get(t.id)?.numplays ?? old?.numplays ?? 0,
      bggLast: plays.get(t.id) || old?.bggLast || null,
      manual: !inColl,
      updated: new Date().toISOString().slice(0, 10),
    };
    g.thumb = await saveThumb(g, old);
    byId.set(t.id, g);
  }
  for (const [id, g] of byId) if (plays.has(id)) g.bggLast = plays.get(id);

  const games = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const head = { generatedAt: new Date().toISOString(), user: USER, count: games.length };
  const body = `{${JSON.stringify(head).slice(1, -1)},"games":[\n${games.map((g) => JSON.stringify(g)).join(',\n')}\n]}\n`;
  await writeFile(OUT, body);
  log(`Listo: ${games.length} juegos en data/users/${path.basename(OUT)}`);

  // Limpia miniaturas que ya no usa ningún usuario.
  const keep = new Set();
  for (const f of await readdir(USERS)) {
    if (!f.endsWith('.json')) continue;
    try {
      const other = JSON.parse(await readFile(path.join(USERS, f), 'utf8'));
      for (const g of other.games || []) if (g.thumb) keep.add(path.basename(g.thumb));
    } catch {
      log(`No se pudo leer ${f}; no borro miniaturas por si acaso.`);
      return;
    }
  }
  for (const f of await readdir(IMG)) if (!keep.has(f) && f !== '.gitkeep') await unlink(path.join(IMG, f));
}

main().catch((e) => fail(e.stack || e.message));
