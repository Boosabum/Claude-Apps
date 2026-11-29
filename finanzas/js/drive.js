// S1: sincronización con un archivo visible en Google Drive (permiso drive.file).
import { data, save, merge, exportable, runRecurring } from './store.js';
import { toast } from './ui.js';
import { unlock } from './achievements.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const FILE_NAME = 'finanzas-friki.json';
const API = 'https://www.googleapis.com/drive/v3/files';
const UP = 'https://www.googleapis.com/upload/drive/v3/files';

let token = null;
let exp = 0;
let busy = false;
let timer = null;
export let status = 'idle'; // idle | syncing | ok | error
const statusListeners = new Set();
export const onStatus = (f) => statusListeners.add(f);
function setStatus(s) {
  status = s;
  statusListeners.forEach((f) => f(s));
}

export const hasToken = () => !!token && Date.now() < exp - 60000;

export function preloadGis() {
  if (!data.local.clientId || window.google?.accounts?.oauth2 || !navigator.onLine) return Promise.resolve();
  return loadGis().catch(() => {});
}

function loadGis() {
  return new Promise((res, rej) => {
    if (window.google?.accounts?.oauth2) return res();
    const existing = document.getElementById('gis');
    if (existing) {
      existing.addEventListener('load', () => res());
      existing.addEventListener('error', () => rej(new Error('No se pudo cargar Google')));
      return;
    }
    const s = document.createElement('script');
    s.id = 'gis';
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => res();
    s.onerror = () => rej(new Error('No se pudo cargar Google. ¿Hay conexión?'));
    document.head.append(s);
  });
}

async function getToken(interactive) {
  if (hasToken()) return token;
  if (!interactive) return null;
  const cid = data.local.clientId.trim();
  if (!cid) throw new Error('Falta el Client ID de Google (Ajustes, Google Drive).');
  await loadGis();
  return new Promise((res, rej) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: cid,
      scope: SCOPE,
      callback: (r) => {
        if (r.error) return rej(new Error(r.error_description || r.error));
        token = r.access_token;
        exp = Date.now() + (Number(r.expires_in) || 3600) * 1000;
        res(token);
      },
      error_callback: (e) => rej(new Error(e?.type === 'popup_closed' ? 'Ventana de Google cerrada.' : e?.message || 'Autorización cancelada.')),
    });
    client.requestAccessToken({ prompt: data.local.lastSync ? '' : 'consent' });
  });
}

async function api(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (r.status === 401) {
    token = null;
    const e = new Error('La sesión de Google caducó. Pulsa sincronizar otra vez.');
    e.status = 401;
    throw e;
  }
  if (!r.ok) {
    const e = new Error(`Drive respondió ${r.status}`);
    e.status = r.status;
    throw e;
  }
  return r;
}

async function findFile() {
  if (data.local.fileId) {
    try {
      const j = await (await api(`${API}/${data.local.fileId}?fields=id,trashed`)).json();
      if (!j.trashed) return j.id;
    } catch (e) {
      if (e.status === 401) throw e;
    }
  }
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const j = await (await api(`${API}?q=${q}&spaces=drive&orderBy=modifiedTime desc&fields=files(id)`)).json();
  return j.files?.[0]?.id || null;
}

async function createFile(body) {
  const meta = { name: FILE_NAME, mimeType: 'application/json', description: 'Datos de FIN·OS (Finanzas Friki). No editar a mano.' };
  const b = `finos${Math.random().toString(36).slice(2)}`;
  const payload = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
  const r = await api(`${UP}?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${b}` },
    body: payload,
  });
  return (await r.json()).id;
}

async function updateFile(id, body) {
  await api(`${UP}/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
}

/** Descarga, fusiona y sube. interactive=true puede abrir la ventana de Google. */
export async function sync(interactive = true) {
  if (busy) return false;
  busy = true;
  setStatus('syncing');
  try {
    const t = await getToken(interactive);
    if (!t) {
      setStatus('idle');
      return false;
    }
    let id = await findFile();
    if (id) {
      const remote = await (await api(`${API}/${id}?alt=media`)).json().catch(() => null);
      if (remote && remote.v) merge(remote);
    }
    runRecurring();
    const body = JSON.stringify(exportable());
    if (id) await updateFile(id, body);
    else id = await createFile(body);
    data.local.fileId = id;
    data.local.lastSync = Date.now();
    save({ sync: false });
    setStatus('ok');
    unlock('sync');
    if (interactive) toast('Sincronizado con Google Drive.');
    return true;
  } catch (e) {
    setStatus('error');
    if (interactive || e.status === 401) toast(e.message, 'err');
    return false;
  } finally {
    busy = false;
  }
}

/** Tras cada cambio, si hay sesión activa, sube en segundo plano. */
export function scheduleAutoSync() {
  if (!hasToken()) return;
  clearTimeout(timer);
  timer = setTimeout(() => sync(false), 4000);
}
