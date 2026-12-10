// Follas de edición: viaxe, eventos do programa, pagos, compras, documentos, tarefas e axustes.
import { esc, uid, validISO, download, today } from './utils.js';
import { openSheet, closeSheet, sheetHead, toast } from './ui.js';
import { data, get, put, remove, setTrip, exportable, resetAll, save } from './store.js';
import { importJSON } from './importer.js';
import { KINDS, DOC_KINDS } from './logic.js';
import { sync, FILE_NAME } from './drive.js';
import { loadDemo } from './demo.js';

const field = (label, input, cls = '') => `<label class="field ${cls}"><span>${label}</span>${input}</label>`;
const inp = (name, v, attrs = '') => `<input name="${name}" value="${esc(v ?? '')}" ${attrs}>`;
const area = (name, v) => `<textarea name="${name}" rows="3">${esc(v ?? '')}</textarea>`;
const sel = (name, opts, v) => `<select name="${name}">${Object.entries(opts).map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const chk = (name, v, label) => `<label class="field-check"><input type="checkbox" name="${name}" ${v ? 'checked' : ''}> ${label}</label>`;
const actions = (canDelete) => `<div class="btns end">${canDelete ? '<button type="button" class="btn danger" data-del>Eliminar</button>' : ''}<button class="btn primary">Gardar</button></div>`;

/** Le un formulario: números como número, checkboxes como booleano. */
function read(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'number') out[el.name] = el.value === '' ? '' : Number(el.value);
    else out[el.name] = el.value.trim();
  }
  return out;
}

function wire(sheet, onSave, onDelete) {
  const form = sheet.querySelector('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (onSave(read(form)) !== false) closeSheet();
  });
  sheet.querySelector('[data-del]')?.addEventListener('click', () => {
    if (!confirm('Eliminar?')) return;
    onDelete();
    closeSheet();
  });
  return form;
}

// ---------- Viaxe ----------
export function tripSheet() {
  const t = data.trip;
  const sheet = openSheet(`${sheetHead('A viaxe')}
<form class="form">
${field('Destino', inp('dest', t.dest, 'required placeholder="Ex.: Circuíto por Italia"'))}
<div class="fields">${field('Saída', inp('start', t.start, 'type="date" required'))}${field('Volta', inp('end', t.end, 'type="date" required'))}</div>
<h3 class="month">Axencia</h3>
<div class="fields">${field('Axencia', inp('agency', t.agency))}${field('Teléfono', inp('agencyPhone', t.agencyPhone, 'type="tel"'))}</div>
<div class="fields">${field('Guía', inp('guide', t.guide))}${field('Teléfono do guía', inp('guidePhone', t.guidePhone, 'type="tel"'))}</div>
${field('Teléfono de emerxencias (seguro, 24 h)', inp('emergency', t.emergency, 'type="tel"'))}
${field('Notas (que inclúe, punto de saída...)', area('agencyNotes', t.agencyNotes))}
<h3 class="month">Coche</h3>
<div class="fields">${field('Consumo (l/100 km)', inp('fuelL100', t.fuelL100, 'type="number" step="0.1" min="0"'))}${field('Prezo do combustible (€/l)', inp('fuelPrice', t.fuelPrice, 'type="number" step="0.01" min="0"'))}</div>
${actions(false)}
</form>`);
  wire(sheet, (v) => {
    if (v.end < v.start) {
      toast('A volta non pode ser antes da saída.', 'err');
      return false;
    }
    setTrip(v);
  });
}

// ---------- Eventos ----------
const SHOW = {
  endDate: ['stay', 'car'],
  from: ['fly', 'transfer', 'drive'],
  checkinH: ['fly'],
  deposit: ['car'],
  road: ['drive'],
};
const FIELDS = { endDate: ['endDate'], from: ['from', 'to'], checkinH: ['checkinH'], deposit: ['deposit'], road: ['km', 'mins', 'tolls'] };
const LABELS = {
  time: { stay: 'Entrada (check-in)', car: 'Hora de recollida', fly: 'Saída', default: 'Hora' },
  endTime: { fly: 'Chegada', car: 'Hora de devolución', transfer: 'Chegada', default: 'Remata' },
  endDate: { stay: 'Data de saída', car: 'Data de devolución', default: 'Remata' },
};
const lab = (k, kind) => LABELS[k][kind] || LABELS[k].default;

export function eventSheet(id, preset = {}) {
  const e = (id && get(id)) || { kind: 'tour', by: 'axencia', date: data.trip.start || today(), ...preset };
  const isNew = !id;
  const sheet = openSheet(`${sheetHead(isNew ? 'Novo no programa' : 'Editar')}
<form class="form">
<div class="fields">${field('Tipo', sel('kind', Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.label])), e.kind))}${field('Quen o organiza', sel('by', { axencia: 'A axencia', eu: 'Eu' }, e.by || 'eu'))}</div>
${field('Título', inp('title', e.title, 'required placeholder="Ex.: Visita guiada ao Coliseo"'))}
<div class="fields">${field('Data', inp('date', e.date, 'type="date" required'))}${field(`<span data-l="time">${lab('time', e.kind)}</span>`, inp('time', e.time, 'type="time"'))}</div>
<div class="fields">${field(`<span data-l="endDate">${lab('endDate', e.kind)}</span>`, inp('endDate', e.endDate, 'type="date"'), 'k-endDate')}${field(`<span data-l="endTime">${lab('endTime', e.kind)}</span>`, inp('endTime', e.endTime, 'type="time"'))}</div>
<div class="fields k-from">${field('Desde', inp('from', e.from, 'placeholder="Ex.: Madrid (MAD)"'))}${field('Ata', inp('to', e.to, 'placeholder="Ex.: Roma (FCO)"'))}</div>
<div class="fields k-road">${field('Distancia (km)', inp('km', e.km, 'type="number" min="0"'))}${field('Duración (min)', inp('mins', e.mins, 'type="number" min="0"'))}</div>
<div class="fields k-road">${field('Peaxes (€)', inp('tolls', e.tolls, 'type="number" min="0" step="0.01"'))}<span></span></div>
${field('Facturación en liña: abre (horas antes)', inp('checkinH', e.checkinH || 24, 'type="number" min="1"'), 'k-checkinH')}
${field('Fianza retida na tarxeta (€)', inp('deposit', e.deposit, 'type="number" min="0"'), 'k-deposit')}
<div class="fields">${field('Lugar ou enderezo', inp('place', e.place))}${field('Referencia ou localizador', inp('ref', e.ref))}</div>
${field('Notas', area('notes', e.notes))}
${actions(!isNew)}
</form>`);
  const form = wire(sheet, (v) => {
    // Os campos que non corresponden ao tipo non se gardan (p. ex. km dun voo).
    for (const [group, kinds] of Object.entries(SHOW)) if (!kinds.includes(v.kind)) for (const n of FIELDS[group]) v[n] = '';
    put({ ...v, id: id || uid(), type: 'event' });
  }, () => remove(id));
  const applyKind = () => {
    const k = form.kind.value;
    for (const [cls, kinds] of Object.entries(SHOW)) for (const el of sheet.querySelectorAll(`.k-${cls}`)) el.hidden = !kinds.includes(k);
    for (const el of sheet.querySelectorAll('[data-l]')) el.textContent = lab(el.dataset.l, k);
  };
  form.kind.addEventListener('change', applyKind);
  applyKind();
}

// ---------- Pagos ----------
export function paySheet(id, preset = {}) {
  const p = (id && get(id)) || { kind: 'pay', ...preset };
  const isNew = !id;
  const cancel = p.kind === 'cancel';
  const sheet = openSheet(`${sheetHead(cancel ? (isNew ? 'Novo prazo de cancelación' : 'Prazo de cancelación') : isNew ? 'Novo pago' : 'Editar pago')}
<form class="form">
${field('Concepto', inp('title', p.title, `required placeholder="${cancel ? 'Ex.: Cancelación gratuíta da viaxe' : 'Ex.: Segundo pago da axencia'}"`))}
<div class="fields">${cancel ? '' : field('Importe (€)', inp('amount', p.amount, 'type="number" min="0" step="0.01" required'))}${field(cancel ? 'Último día' : 'Vence', inp('due', p.due, 'type="date" required'))}</div>
${cancel ? field('Penalización despois (€)', inp('amount', p.amount, 'type="number" min="0" step="0.01"')) : chk('paid', p.paid, 'Xa está pagado')}
${field('Referencia', inp('ref', p.ref))}
${field('Notas', area('notes', p.notes))}
${actions(!isNew)}
</form>`);
  wire(sheet, (v) => put({ ...v, id: id || uid(), type: 'pay', kind: p.kind, paid: cancel ? '' : v.paid || '' }), () => remove(id));
}

// ---------- Compras ----------
export function buySheet(id) {
  const b = get(id);
  if (!b) return;
  const sheet = openSheet(`${sheetHead('Mercar')}
<form class="form">
${field('Que', inp('title', b.title, 'required'))}
<div class="fields">${field('Prezo aproximado (€)', inp('price', b.price, 'type="number" min="0" step="0.01"'))}${field('Mercar antes do', inp('by', b.by, 'type="date"'))}</div>
${chk('atDest', b.atDest, 'Mercar no destino (sen tarefa previa)')}
${chk('done', b.done, 'Xa o teño')}
${actions(true)}
</form>`);
  wire(sheet, (v) => put({ ...v, id, type: 'buy', atDest: v.atDest || '', done: v.done || '' }), () => remove(id));
}

// ---------- Documentos ----------
export function docSheet(id) {
  const d = (id && get(id)) || { kind: 'passport' };
  const isNew = !id;
  const sheet = openSheet(`${sheetHead(isNew ? 'Novo documento' : 'Documento')}
<form class="form">
<div class="fields">${field('Tipo', sel('kind', DOC_KINDS, d.kind))}${field('Caduca', inp('expires', d.expires, 'type="date"'))}</div>
${field('Nome', inp('title', d.title, 'required placeholder="Ex.: Pasaporte"'))}
${field('Notas (teléfono do seguro, onde está o orixinal...)', area('notes', d.notes))}
${actions(!isNew)}
</form>`);
  const form = wire(sheet, (v) => put({ ...v, id: id || uid(), type: 'doc' }), () => remove(id));
  form.kind.addEventListener('change', () => {
    if (!form.title.value) form.title.value = DOC_KINDS[form.kind.value].split(' (')[0];
  });
  if (isNew) form.title.value = DOC_KINDS[d.kind];
}

// ---------- Tarefas propias ----------
export function taskSheet(id) {
  const t = (id && get(id)) || {};
  const isNew = !id;
  const sheet = openSheet(`${sheetHead(isNew ? 'Nova tarefa' : 'Tarefa')}
<form class="form">
${field('Que hai que facer', inp('title', t.title, 'required placeholder="Ex.: Imprimir os bonos da axencia"'))}
${field('Data', inp('due', t.due, 'type="date"'))}
${field('Notas', area('notes', t.notes))}
${actions(!isNew)}
</form>`);
  wire(sheet, (v) => put({ ...v, id: id || uid(), type: 'task', done: t.done || '' }), () => remove(id));
}

// ---------- Axustes ----------
export function settingsSheet() {
  const L = data.local;
  const sheet = openSheet(`${sheetHead('Axustes')}
<div class="btns"><button class="btn" data-x="trip">Datos da viaxe e da axencia</button></div>
<h3 class="month">Google Drive</h3>
<p class="small muted">Garda unha copia en <code>${FILE_NAME}</code> no teu Drive e sincroniza entre dispositivos. Os pasos para crear o Client ID están no README.</p>
<form class="form" data-x="drive">
${field('Client ID de Google', inp('clientId', L.clientId, 'placeholder="xxxx.apps.googleusercontent.com" autocomplete="off"'))}
<div class="btns"><button class="btn primary">Gardar e sincronizar</button></div>
${L.lastSync ? `<p class="small muted">Última sincronización: ${esc(new Date(L.lastSync).toLocaleString('gl'))}</p>` : ''}
</form>
<h3 class="month">Importar e exportar</h3>
<div class="btns"><button class="btn" data-x="import">Importar viaxe (JSON)</button><button class="btn" data-x="export">Exportar copia</button></div>
<h3 class="month">Datos</h3>
<div class="btns"><button class="btn" data-x="demo">Cargar exemplo</button><button class="btn danger" data-x="reset">Borrar a viaxe</button></div>`);
  sheet.querySelector('[data-x="trip"]').addEventListener('click', () => tripSheet());
  sheet.querySelector('form[data-x="drive"]').addEventListener('submit', (e) => {
    e.preventDefault();
    data.local.clientId = e.target.clientId.value.trim();
    save({ touch: false, sync: false });
    if (data.local.clientId) sync(true);
  });
  sheet.querySelector('[data-x="export"]').addEventListener('click', () => download(`roteiro-${today()}.json`, JSON.stringify(exportable(), null, 2)));
  sheet.querySelector('[data-x="import"]').addEventListener('click', () => importSheet());
  sheet.querySelector('[data-x="demo"]').addEventListener('click', () => {
    if (Object.values(data.items).some((i) => !i.del) && !confirm('Isto substitúe a viaxe actual polo exemplo. Seguir?')) return;
    resetAll();
    loadDemo();
    closeSheet();
    toast('Exemplo cargado. Bórrao en Axustes cando queiras.');
  });
  sheet.querySelector('[data-x="reset"]').addEventListener('click', () => {
    if (!confirm('Borrar toda a viaxe deste dispositivo e de Drive?')) return;
    resetAll();
    closeSheet();
    toast('Viaxe borrada.');
  });
}

// ---------- Importar ----------
export function importSheet() {
  const sheet = openSheet(`${sheetHead('Importar viaxe')}
<p class="small muted">Escolle un ficheiro .json ou pega o texto. Unha viaxe nova substitúe a actual; unha copia exportada desde Roteiro fusiónase con ela.</p>
<label class="btn">Escoller ficheiro<input type="file" accept="application/json,.json,text/plain" data-x="file" hidden></label>
<form class="form">
${field('Ou pega aquí o JSON', '<textarea name="json" rows="8" spellcheck="false" autocapitalize="off" class="mono"></textarea>')}
<div class="btns end"><button class="btn primary">Importar</button></div>
</form>`);
  const run = (text) => {
    try {
      const msg = importJSON(text, { confirmReplace: () => confirm('Isto substitúe a viaxe actual pola do ficheiro. Seguir?') });
      if (!msg) return;
      closeSheet();
      data.local.tab = 'inicio';
      save({ touch: false, sync: false });
      toast(msg);
    } catch (err) {
      toast(err.message, 'err');
    }
  };
  sheet.querySelector('[data-x="file"]').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (f) run(await f.text());
    e.target.value = '';
  });
  sheet.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = e.target.json.value.trim();
    if (text) run(text);
  });
}
