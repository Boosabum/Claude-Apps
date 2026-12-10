// Datos da viaxe en localStorage e fusión para Google Drive.
// Cada elemento leva "u" (última edición) e os borrados quedan como marca (del: true)
// para que a sincronización entre dispositivos os respecte.
const KEY = 'roteiro.v1';

export const TRIP_DEFAULTS = {
  name: '',
  dest: '',
  start: '',
  end: '',
  agency: '',
  agencyPhone: '',
  guide: '',
  guidePhone: '',
  emergency: '',
  agencyNotes: '',
  fuelL100: 6.5,
  fuelPrice: 1.6,
  u: 0,
};

function defaults() {
  const now = Date.now();
  return {
    v: 1,
    updatedAt: now,
    // "local" non se sube a Drive: preferencias deste dispositivo.
    local: { clientId: '', fileId: '', lastSync: 0, tab: 'inicio', packTab: 'levar' },
    trip: { ...TRIP_DEFAULTS },
    items: {}, // id -> { type: event|pay|carry|buy|doc|task, ..., u, del }
    done: {}, // id de tarefa automática ou aviso ignorado -> { v: bool, u }
    meta: { created: now },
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
  data.trip = { ...TRIP_DEFAULTS, ...(data.trip || {}) };
  data.meta = { ...d.meta, ...(data.meta || {}) };
  if (!data.items || typeof data.items !== 'object') data.items = {};
  if (!data.done || typeof data.done !== 'object') data.done = {};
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

/** Elementos vivos dun tipo. */
export const list = (type) => Object.values(data.items).filter((i) => i.type === type && !i.del);
export const get = (id) => (data.items[id] && !data.items[id].del ? data.items[id] : null);

export function put(item) {
  const cur = data.items[item.id] || {};
  const next = { ...cur, ...item, u: Date.now() };
  for (const k of Object.keys(next)) if (next[k] === '' || next[k] == null) delete next[k];
  data.items[item.id] = next;
  save();
}

export function remove(id) {
  const cur = data.items[id];
  if (!cur) return;
  data.items[id] = { id, type: cur.type, del: true, u: Date.now() };
  save();
}

export function setTrip(patch) {
  data.trip = { ...data.trip, ...patch, u: Date.now() };
  save();
}

export const isDone = (id) => !!data.done[id]?.v;
export function setDone(id, v) {
  data.done[id] = { v: !!v, u: Date.now() };
  save();
}

export function exportable() {
  const { local, ...rest } = data;
  return rest;
}

/** Fusiona datos remotos: por elemento gaña a edición máis recente. */
export function merge(remote) {
  if (!remote || typeof remote !== 'object' || !remote.items) return;
  const out = structuredClone(data);
  for (const [id, r] of Object.entries(remote.items)) {
    const l = out.items[id];
    if (!l || (r.u || 0) > (l.u || 0)) out.items[id] = r;
  }
  for (const [id, r] of Object.entries(remote.done || {})) {
    const l = out.done[id];
    if (!l || (r.u || 0) > (l.u || 0)) out.done[id] = r;
  }
  if (remote.trip && (remote.trip.u || 0) > (out.trip.u || 0)) out.trip = remote.trip;
  data = out;
  migrate();
}

export function importBackup(obj) {
  if (!obj || typeof obj !== 'object' || typeof obj.items !== 'object') throw new Error('O ficheiro non é unha copia de Roteiro.');
  merge(obj);
}

/** Borra a viaxe. Deixa marcas de borrado para que Drive non a recupere ao sincronizar. */
export function resetAll() {
  const now = Date.now();
  for (const [id, it] of Object.entries(data.items)) if (!it.del) data.items[id] = { id, type: it.type, del: true, u: now };
  data.trip = { ...TRIP_DEFAULTS, u: now };
  save();
}
