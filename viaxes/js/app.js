// Roteiro: a viaxe nun só sitio (programa da axencia, pagos, equipaxe, documentos e tarefas).
import { $, $$, esc, uid } from './utils.js';
import { actions, on, toast, openSheet, closeSheet, sheetHead, sheetOpen } from './ui.js';
import { data, load, save, onChange, get, put, remove, setDone, isDone } from './store.js';
import { CARRY_TEMPLATE } from './logic.js';
import { home, programa, pagos, equipaxe, docs, tasksSheetBody, headerInfo } from './views.js';
import { tripSheet, eventSheet, paySheet, buySheet, docSheet, taskSheet, settingsSheet, importSheet } from './forms.js';
import { loadDemo } from './demo.js';
import { sync, scheduleAutoSync, onStatus, preloadGis } from './drive.js';

const VIEWS = { inicio: home, programa, pagos, equipaxe, docs };

function render() {
  const tab = VIEWS[data.local.tab] ? data.local.tab : 'inicio';
  const h = headerInfo();
  $('#kicker').textContent = h.kicker;
  $('#title').textContent = h.title;
  $('#demo-pill').hidden = !h.demo;
  $('#btn-sync').hidden = !data.local.clientId;
  const main = $('#main');
  main.innerHTML = VIEWS[tab]();
  for (const b of $$('.tabs button')) b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false');
  document.title = `${h.title} · Roteiro`;
  if (tasksOpen) refreshTasks();
}

// ---------- Navegación ----------
on('tab', (el) => {
  data.local.tab = el.dataset.tab;
  if (el.dataset.pack) data.local.packTab = el.dataset.pack;
  save({ touch: false, sync: false });
  window.scrollTo(0, 0);
});
on('packTab', (el) => {
  data.local.packTab = el.dataset.pack;
  save({ touch: false, sync: false });
});

// ---------- Accións ----------
on('editTrip', () => tripSheet());
on('settings', () => settingsSheet());
on('importTrip', () => importSheet());
on('loadDemo', () => {
  loadDemo();
  toast('Exemplo cargado. Bórrao en Axustes cando queiras.');
});
on('newEvent', () => eventSheet(null));
on('editEvent', (el) => eventSheet(el.dataset.id));
on('newPay', (el) => paySheet(null, { kind: el.dataset.kind === 'cancel' ? 'cancel' : 'pay' }));
on('editPay', (el) => paySheet(el.dataset.id));
on('togglePaid', (el) => {
  const p = get(el.dataset.id);
  if (p) put({ id: p.id, paid: p.paid ? '' : true });
});
on('editBuy', (el) => buySheet(el.dataset.id));
on('newDoc', () => docSheet(null));
on('editDoc', (el) => docSheet(el.dataset.id));
on('newTask', () => taskSheet(null));
on('toggleItem', (el) => {
  const i = get(el.dataset.id);
  if (i) put({ id: i.id, done: el.checked ? true : '' });
});
on('delItem', (el) => remove(el.dataset.id));
on('ignoreWarn', (el) => {
  setDone(`ign:${el.dataset.id}`, true);
  toast('Aviso ignorado.');
});
on('carryTemplate', () => {
  for (const [cat, title] of CARRY_TEMPLATE) put({ id: uid(), type: 'carry', cat, title });
});
/** Tarefas: as automáticas gardan o estado en "done"; as de pagos e compras marcan o propio elemento. */
on('toggleTask', (el) => {
  const id = el.dataset.id;
  const v = el.checked;
  if (id.startsWith('pay:')) return put({ id: id.slice(4), paid: v ? true : '' });
  if (id.startsWith('buy:')) return put({ id: id.slice(4), done: v ? true : '' });
  if (get(id)) return put({ id, done: v ? true : '' });
  setDone(id, v);
});
on('sync', () => sync(true));

let tasksOpen = false;
function refreshTasks() {
  const body = $('#tasks-body');
  if (body) body.innerHTML = tasksSheetBody();
}
on('allTasks', () => {
  openSheet(`${sheetHead('Tarefas')}<div id="tasks-body" class="stack">${tasksSheetBody()}</div>`, { onClose: () => (tasksOpen = false) });
  tasksOpen = true;
});

// Clics e casillas: delegación por data-act.
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT') return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  fn(el, e);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.tagName !== 'INPUT' || el.type !== 'checkbox' || !el.dataset.act) return;
  // Repintar dentro do propio evento fai que a <label> volva disparar a casilla nova: agardamos a que remate.
  setTimeout(() => actions[el.dataset.act]?.(el, e), 0);
});

// Engadir rápido (Levar e Mercar).
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const title = f.title.value.trim();
  if (!title) return;
  if (f.dataset.form === 'carry') put({ id: uid(), type: 'carry', title, cat: f.cat.value });
  else put({ id: uid(), type: 'buy', title, price: f.price.value === '' ? '' : Number(f.price.value) });
  const again = $(`form[data-form="${f.dataset.form}"] input[name="title"]`);
  again?.focus();
});

// ---------- Arranque ----------
load();
onChange((opts) => {
  render();
  if (opts.sync !== false) scheduleAutoSync();
});
onStatus((s) => {
  const b = $('#btn-sync');
  b.dataset.status = s;
  b.setAttribute('aria-label', s === 'syncing' ? 'Sincronizando' : s === 'error' ? 'Erro ao sincronizar. Tocar para tentar outra vez' : 'Sincronizar con Google Drive');
});
render();
preloadGis();
// O modo "día da viaxe" mostra unha conta atrás: refresca cada minuto se non hai unha folla aberta.
setInterval(() => {
  if (!sheetOpen() && data.local.tab === 'inicio') render();
}, 60000);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
