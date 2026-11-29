// Infraestructura de UI: acciones por data-act, hojas modales y avisos.
export const actions = {};
export const on = (name, fn) => (actions[name] = fn);

export function toast(msg, kind = '') {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = msg;
  box.append(el);
  while (box.children.length > 3) box.firstElementChild.remove();
  setTimeout(() => el.classList.add('out'), 3600);
  setTimeout(() => el.remove(), 4100);
}

let current = null;
export function openSheet(html, { onClose } = {}) {
  closeSheet(true);
  const w = document.createElement('div');
  w.className = 'sheet-wrap';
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
export const sheetOpen = () => !!current;

const X = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
export const sheetHead = (title) => `<div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-act="closeSheet" aria-label="Cerrar">${X}</button></div>`;

on('closeSheet', () => closeSheet());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
});
