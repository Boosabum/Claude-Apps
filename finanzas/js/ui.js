// Infraestructura de UI: registro de acciones, hojas modales, avisos.
export const actions = {};
export const forms = {};
export const on = (name, fn) => (actions[name] = fn);
export const onForm = (name, fn) => (forms[name] = fn);

let _render = () => {};
export const setRender = (f) => (_render = f);
export const rerender = () => _render();

export function toast(msg, kind = '') {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = msg;
  box.append(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => el.classList.add('out'), 3200);
  setTimeout(() => el.remove(), 3700);
}

let current = null;
export function openSheet(html, { onClose, cls = '' } = {}) {
  closeSheet(true);
  const w = document.createElement('div');
  w.className = `sheet-wrap ${cls}`;
  w.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  w.addEventListener('click', (e) => {
    if (e.target === w) closeSheet();
  });
  document.body.append(w);
  requestAnimationFrame(() => w.classList.add('open'));
  current = { w, onClose };
  return w.querySelector('.sheet');
}

export function closeSheet(immediate = false) {
  if (!current) return;
  const { w, onClose } = current;
  current = null;
  w.classList.remove('open');
  if (immediate) w.remove();
  else setTimeout(() => w.remove(), 220);
  onClose?.();
}

export const sheetHead = (title) =>
  `<div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-act="closeSheet" aria-label="Cerrar"><svg class="ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;

on('closeSheet', () => closeSheet());

export function confirmSheet(title, text, okLabel, onOk, danger = true) {
  const s = openSheet(`${sheetHead(title)}<p class="muted">${text}</p>
    <div class="row-btns"><button class="btn ghost" data-act="closeSheet">Cancelar</button>
    <button class="btn ${danger ? 'danger' : 'primary'}" id="cfm-ok">${okLabel}</button></div>`);
  s.querySelector('#cfm-ok').addEventListener('click', () => {
    closeSheet();
    onOk();
  });
}
