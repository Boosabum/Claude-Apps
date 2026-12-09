// Datos personales (comentarios, descripción propia, partidas) y su fusión para Drive.
// Los datos de BGG viven aparte, en data/users/<usuario>.json, y nunca se mezclan con estos.
const KEY = 'ludoteca.v1';

export const DEFAULT_FILTERS = { q: '', players: null, best: false, time: null, weights: [], age: null, rank: null, sort: 'name' };
export const DEFAULT_REPO = 'Boosabum/Claude-Apps';
export const DEFAULT_USER = 'boosabum';
export const validUser = (u) => /^[A-Za-z0-9_.-]{1,60}$/.test(String(u || ''));

function defaults() {
  const now = Date.now();
  return {
    v: 1,
    updatedAt: now,
    // "local" no se sube a Drive: preferencias de este dispositivo.
    local: { clientId: '', fileId: '', lastSync: 0, filters: { ...DEFAULT_FILTERS }, repo: DEFAULT_REPO, demo: false, user: DEFAULT_USER },
    notes: {}, // id de BGG -> { comment, desc, last, plays, u }
    meta: { eggs: {}, created: now },
  };
}

export let data = null;
const listeners = new Set();
export const onChange = (f) => listeners.add(f);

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
  data.local = { ...d.local, ...(data.local || {}) };
  data.local.filters = { ...DEFAULT_FILTERS, ...(data.local.filters || {}) };
  data.meta = { ...d.meta, ...(data.meta || {}) };
  if (!data.notes || typeof data.notes !== 'object') data.notes = {};
}

export function save(opts = {}) {
  if (opts.touch !== false) data.updatedAt = Date.now();
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) {
    console.error(e);
  }
  listeners.forEach((f) => f(opts));
}

export const note = (id) => data.notes[id] || {};

/** Cambia campos de la nota de un juego. Una nota vacía se conserva con su marca de tiempo para que el borrado se sincronice. */
export function setNote(id, patch) {
  const cur = { ...(data.notes[id] || {}), ...patch, u: Date.now() };
  for (const k of Object.keys(cur)) if (cur[k] === '' || cur[k] == null) delete cur[k];
  data.notes[id] = cur;
}

export function exportable() {
  const { local, ...rest } = data;
  return rest;
}

/** Fusiona datos remotos: por juego gana la nota editada más recientemente. */
export function merge(remote) {
  if (!remote || typeof remote !== 'object' || !remote.notes) return;
  const out = structuredClone(data);
  for (const [id, r] of Object.entries(remote.notes)) {
    const l = out.notes[id];
    if (!l || (r.u || 0) > (l.u || 0)) out.notes[id] = r;
  }
  out.meta.eggs = { ...(remote.meta?.eggs || {}), ...data.meta.eggs };
  data = out;
  migrate();
}

export function importNotes(obj) {
  if (!obj || typeof obj !== 'object' || typeof obj.notes !== 'object') throw new Error('El archivo no es una copia de Ludoteca.');
  merge(obj);
}
