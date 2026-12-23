// Hojas modales: movimiento (N1), suscripción (N2), categoría (N3), metas (W6).
import { data, save, upsert, remove, runRecurring, logActivity, anchorDay, nextDate, remaining, nthDate } from './store.js';
import { cat, cats } from './calc.js';
import { esc, eur, today, uid, parseAmount, round2, shortDate } from './utils.js';
import { icon, ICON_CHOICES } from './icons.js';
import { openSheet, closeSheet, sheetHead, toast, rerender, on, confirmSheet } from './ui.js';
import { unlock, checkAuto } from './achievements.js';
import { afterTx } from './eggs.js';

const COLORS = ['#3CE6FF', '#7CFFB2', '#FF7AE0', '#FFD166', '#FFB547', '#A99BFF', '#6FA8FF', '#FF6B8A', '#E0A96D', '#8FA3C7'];

// ---------------- N1: movimiento en 3 toques ----------------
export function openTx(existing = null, preset = {}) {
  const st = existing
    ? { ...existing, amountStr: String(existing.amount).replace('.', ',') }
    : { type: preset.type || 'expense', amountStr: '', cat: '', date: today(), note: '' };

  const s = openSheet('<div id="txs"></div>', { cls: 'tx-sheet' });
  const root = s.querySelector('#txs');

  const amount = () => parseAmount(st.amountStr || '0');
  const paint = () => {
    const list = cats(st.type);
    const ok = amount() > 0 && st.cat;
    root.innerHTML = `
      ${sheetHead(existing ? 'Editar movimiento' : 'Nuevo movimiento')}
      <div class="seg" role="tablist">
        <button role="tab" aria-selected="${st.type === 'expense'}" class="${st.type === 'expense' ? 'on out' : ''}" data-k="t:expense">Gasto</button>
        <button role="tab" aria-selected="${st.type === 'income'}" class="${st.type === 'income' ? 'on in' : ''}" data-k="t:income">Ingreso</button>
      </div>
      <div class="amount ${st.type}" aria-live="polite"><span>${st.type === 'expense' ? '−' : '+'}</span>${esc(st.amountStr || '0')}<small>€</small></div>
      <div class="chips">${list
        .map((c) => `<button class="chip${st.cat === c.id ? ' on' : ''}" style="--c:${c.color}" data-k="c:${c.id}">${icon(c.icon, 16)}${esc(c.name)}</button>`)
        .join('')}</div>
      <div class="tx-extra">
        <label class="field sm"><span>Fecha</span><input type="date" id="tx-date" value="${esc(st.date)}"></label>
        <label class="field sm grow"><span>Nota</span><input type="text" id="tx-note" maxlength="80" placeholder="opcional" value="${esc(st.note || '')}"></label>
      </div>
      <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del']
        .map((k) => `<button data-k="n:${k}" ${k === 'del' ? 'aria-label="Borrar"' : ''}>${k === 'del' ? icon('chevl', 22) : k}</button>`)
        .join('')}</div>
      <div class="row-btns">
        ${existing ? `<button class="btn ghost danger-t" data-k="delete">${icon('trash', 18)} Borrar</button>` : ''}
        <button class="btn primary grow" data-k="save" ${ok ? '' : 'disabled'}>${icon('check', 18)} Guardar</button>
      </div>`;
  };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const [k, v] = b.dataset.k.split(':');
    if (k === 't') {
      st.type = v;
      st.cat = '';
    } else if (k === 'c') st.cat = v;
    else if (k === 'n') {
      let a = st.amountStr;
      if (v === 'del') a = a.slice(0, -1);
      else if (v === ',') {
        if (!a.includes(',')) a = (a || '0') + ',';
      } else {
        const dec = a.split(',')[1];
        if (dec !== undefined && dec.length >= 2) return;
        if (a.replace(',', '').length >= 8) return;
        a = a === '0' ? v : a + v;
      }
      st.amountStr = a;
    } else if (k === 'save') return commit();
    else if (k === 'delete') {
      remove('tx', existing.id);
      save();
      closeSheet();
      toast('Movimiento borrado.');
      return;
    }
    paint();
  });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'tx-date') st.date = e.target.value || today();
    if (e.target.id === 'tx-note') st.note = e.target.value;
  });

  function commit() {
    const amt = amount();
    if (!(amt > 0) || !st.cat) return;
    const tx = { id: existing?.id || uid(), type: st.type, amount: amt, cat: st.cat, date: st.date || today(), note: (st.note || '').trim() };
    if (existing?.sub) tx.sub = existing.sub;
    upsert('tx', tx);
    if (!existing) logActivity();
    save();
    closeSheet();
    toast(`${st.type === 'expense' ? 'Gasto' : 'Ingreso'} registrado: <b class="money">${eur(amt)}</b> en ${esc(cat(st.cat).name)}`);
    afterTx(tx);
    checkAuto();
  }
  paint();
}
on('addTx', (el) => openTx(null, { type: el.dataset.type }));
on('editTx', (el) => {
  const t = data.tx.find((x) => x.id === el.dataset.id);
  if (t) openTx(t);
});

// ---------------- N2: suscripciones / pagos periódicos ----------------
const FREQ = [
  ['week', 'Semanal'],
  ['month', 'Mensual'],
  ['year', 'Anual'],
  ['day', 'Cada N días'],
];

export function openSub(existing = null) {
  const s0 = existing || { name: '', amount: '', cat: 'c-subs', freq: 'month', every: 1, next: today(), active: true };
  const exp = cats('expense');
  const sh = openSheet(`${sheetHead(existing ? 'Editar órbita' : 'Nueva órbita')}
    <form data-form="sub" class="form">
      <label class="field"><span>Nombre</span><input name="name" required maxlength="40" value="${esc(s0.name)}" placeholder="Netflix, gimnasio, seguro…"></label>
      <div class="form-row">
        <label class="field"><span>Importe (€)</span><input name="amount" required inputmode="decimal" value="${s0.amount === '' ? '' : String(s0.amount).replace('.', ',')}" placeholder="0,00"></label>
        <label class="field"><span>Categoría</span><select name="cat">${exp
          .map((c) => `<option value="${c.id}" ${c.id === s0.cat ? 'selected' : ''}>${esc(c.name)}</option>`)
          .join('')}</select></label>
      </div>
      <div class="form-row">
        <label class="field"><span>Frecuencia</span><select name="freq">${FREQ.map(([v, l]) => `<option value="${v}" ${v === s0.freq ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Cada</span><input name="every" type="number" min="1" max="365" value="${s0.every || 1}"></label>
      </div>
      <label class="field"><span>Próximo cobro</span><input name="next" type="date" required value="${esc(s0.next)}"></label>
      <p class="hint">Si pones una fecha pasada, se registran los cobros desde esa fecha hasta hoy.</p>
      <div class="form-row">
        <label class="field"><span>Nº de cuotas</span><input name="cuotas" type="number" min="1" max="999" inputmode="numeric" value="${s0.end && !s0.done ? remaining(s0) || '' : ''}" placeholder="sin fin"></label>
        <label class="field"><span>Último cobro</span><input name="end" type="date" value="${esc(s0.end || '')}"></label>
      </div>
      <p class="hint" id="sub-end-hint">${s0.done ? `Completada el ${shortDate(s0.done)}. Amplía el último cobro para reabrirla.` : 'Opcional, para pagos fraccionados. Déjalo vacío si no tiene fin.'}</p>
      <div class="row-btns">
        ${existing ? `<button type="button" class="btn ghost danger-t" id="sub-del">${icon('trash', 18)} Eliminar</button>` : ''}
        ${existing && existing.active ? `<button type="button" class="btn ghost" id="sub-cancel">Cancelar órbita</button>` : ''}
        ${existing && !existing.active && !existing.done ? `<button type="button" class="btn ghost" id="sub-react">Reactivar</button>` : ''}
        <button class="btn primary grow">${icon('check', 18)} Guardar</button>
      </div>
    </form>`);

  // Cuotas y último cobro se calculan el uno a partir del otro.
  const form = sh.querySelector('form');
  const el = (n) => form.elements[n];
  const draft = () => {
    const next = el('next').value || today();
    return { next, day: anchorDay(next), freq: el('freq').value, every: Math.max(1, parseInt(el('every').value, 10) || 1) };
  };
  const hint = sh.querySelector('#sub-end-hint');
  const showHint = () => {
    const n = parseInt(el('cuotas').value, 10);
    if (el('end').value && n > 0) hint.textContent = `${n} cuota${n > 1 ? 's' : ''}. Último cobro: ${shortDate(el('end').value)}.`;
  };
  const fromCuotas = () => {
    const n = parseInt(el('cuotas').value, 10);
    el('end').value = n > 0 ? nthDate(draft(), n) : '';
    showHint();
  };
  const fromEnd = () => {
    const end = el('end').value;
    const n = end ? remaining({ ...draft(), end }) : 0;
    el('cuotas').value = n > 0 ? n : '';
    showHint();
  };
  el('cuotas').addEventListener('input', fromCuotas);
  el('end').addEventListener('change', fromEnd);
  ['next', 'freq', 'every'].forEach((n) => el(n).addEventListener('change', () => (el('cuotas').value ? fromCuotas() : fromEnd())));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const amount = parseAmount(f.get('amount'));
    if (!(amount > 0)) return toast('Importe no válido.', 'err');
    const next = f.get('next') || today();
    const sub = {
      ...(existing || { id: uid(), created: today(), active: true }),
      name: String(f.get('name')).trim(),
      amount,
      cat: f.get('cat'),
      freq: f.get('freq'),
      every: Math.max(1, parseInt(f.get('every'), 10) || 1),
      next,
      day: anchorDay(next),
      end: f.get('end') || null,
    };
    if (!sub.end) delete sub.end;
    const keepDone = existing?.done && sub.end === existing.end;
    if (sub.end && sub.end < next && !keepDone) return toast('El último cobro no puede ser anterior al próximo.', 'err');
    if (existing?.done && !keepDone) {
      // Se amplió el plazo: la órbita vuelve a estar activa.
      sub.active = true;
      delete sub.done;
    }
    if (!sub.reviewed) sub.reviewed = today();
    upsert('subs', sub);
    const n = runRecurring();
    save();
    closeSheet();
    const fin = sub.done ? '. Pago completado' : sub.end ? `. Quedan ${remaining(sub)} cuota(s)` : '';
    toast(`Órbita guardada${n ? `. ${n} cobro(s) registrados` : ''}${fin}.`);
  });
  sh.querySelector('#sub-del')?.addEventListener('click', () =>
    confirmSheet('Eliminar órbita', 'Se elimina la suscripción. Los cobros ya registrados se mantienen.', 'Eliminar', () => {
      remove('subs', existing.id);
      save();
      toast('Órbita eliminada.');
    }),
  );
  sh.querySelector('#sub-cancel')?.addEventListener('click', () => cancelSub(existing.id));
  sh.querySelector('#sub-react')?.addEventListener('click', () => {
    const s = data.subs.find((x) => x.id === existing.id);
    s.active = true;
    // Retoma su calendario (mismo día de cobro) sin cobrar lo que pasó mientras estaba cancelada.
    let g = 0;
    while (s.next < today() && g++ < 1000) s.next = nextDate(s.next, s);
    upsert('subs', s);
    runRecurring();
    save();
    closeSheet();
    toast(`Órbita reactivada. Próximo cobro: ${shortDate(s.next)}.`);
  });
}

export function cancelSub(id) {
  const s = data.subs.find((x) => x.id === id);
  if (!s) return;
  s.active = false;
  s.cancelled = today();
  upsert('subs', s);
  save();
  closeSheet();
  toast(`<b>¡Maldición rota!</b> ${esc(s.name)} cancelada. Te ahorras ${eur(s.amount)} por cobro.`, 'achv');
  unlock('curse');
}
on('addSub', () => openSub());
on('editSub', (el) => {
  const s = data.subs.find((x) => x.id === el.dataset.id);
  if (s) openSub(s);
});
on('reviewSub', (el) => {
  const s = data.subs.find((x) => x.id === el.dataset.id);
  if (!s) return;
  s.reviewed = today();
  upsert('subs', s);
  save();
  toast(`${esc(s.name)}: revisada. Sigue en órbita.`);
  unlock('audit');
});
on('cancelSub', (el) => confirmSheet('Cancelar órbita', 'Dejará de generar cobros. Recuerda darte de baja también en el servicio.', 'Cancelar órbita', () => cancelSub(el.dataset.id)));

// ---------------- N3: categorías ----------------
export function openCat(existing = null, type = 'expense') {
  const c0 = existing || { name: '', icon: 'dots', color: COLORS[0], type, budget: 0 };
  const st = { icon: c0.icon, color: c0.color };
  const sh = openSheet(`${sheetHead(existing ? 'Editar categoría' : 'Nueva categoría')}
    <form data-form="cat" class="form">
      <div class="form-row">
        <label class="field grow"><span>Nombre</span><input name="name" required maxlength="24" value="${esc(c0.name)}"></label>
        <label class="field"><span>Tipo</span><select name="type">
          <option value="expense" ${c0.type === 'expense' ? 'selected' : ''}>Gasto</option>
          <option value="income" ${c0.type === 'income' ? 'selected' : ''}>Ingreso</option></select></label>
      </div>
      <label class="field"><span>Presupuesto mensual (€, 0 = sin límite)</span><input name="budget" inputmode="decimal" value="${String(c0.budget || 0).replace('.', ',')}"></label>
      <span class="field-l">Icono</span>
      <div class="pick-grid" id="pick-ic">${ICON_CHOICES.map((i) => `<button type="button" data-ic="${i}" class="${i === st.icon ? 'on' : ''}" aria-label="${i}">${icon(i, 20)}</button>`).join('')}</div>
      <span class="field-l">Color</span>
      <div class="pick-grid colors" id="pick-co">${COLORS.map((c) => `<button type="button" data-co="${c}" class="${c === st.color ? 'on' : ''}" style="--c:${c}" aria-label="Color ${c}"></button>`).join('')}</div>
      <div class="row-btns">
        ${existing ? `<button type="button" class="btn ghost danger-t" id="cat-del">${icon('trash', 18)} Borrar</button>` : ''}
        <button class="btn primary grow">${icon('check', 18)} Guardar</button>
      </div>
    </form>`);
  sh.addEventListener('click', (e) => {
    const ic = e.target.closest('[data-ic]');
    const co = e.target.closest('[data-co]');
    if (ic) {
      st.icon = ic.dataset.ic;
      sh.querySelectorAll('[data-ic]').forEach((b) => b.classList.toggle('on', b === ic));
    }
    if (co) {
      st.color = co.dataset.co;
      sh.querySelectorAll('[data-co]').forEach((b) => b.classList.toggle('on', b === co));
    }
  });
  // Cuotas y último cobro se calculan el uno a partir del otro.
  const form = sh.querySelector('form');
  const el = (n) => form.elements[n];
  const draft = () => {
    const next = el('next').value || today();
    return { next, day: anchorDay(next), freq: el('freq').value, every: Math.max(1, parseInt(el('every').value, 10) || 1) };
  };
  const hint = sh.querySelector('#sub-end-hint');
  const showHint = () => {
    const n = parseInt(el('cuotas').value, 10);
    if (el('end').value && n > 0) hint.textContent = `${n} cuota${n > 1 ? 's' : ''}. Último cobro: ${shortDate(el('end').value)}.`;
  };
  const fromCuotas = () => {
    const n = parseInt(el('cuotas').value, 10);
    el('end').value = n > 0 ? nthDate(draft(), n) : '';
    showHint();
  };
  const fromEnd = () => {
    const end = el('end').value;
    const n = end ? remaining({ ...draft(), end }) : 0;
    el('cuotas').value = n > 0 ? n : '';
    showHint();
  };
  el('cuotas').addEventListener('input', fromCuotas);
  el('end').addEventListener('change', fromEnd);
  ['next', 'freq', 'every'].forEach((n) => el(n).addEventListener('change', () => (el('cuotas').value ? fromCuotas() : fromEnd())));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const b = parseAmount(f.get('budget') || '0');
    upsert('categories', {
      ...(existing || { id: `c-${uid()}` }),
      name: String(f.get('name')).trim(),
      type: f.get('type'),
      budget: b > 0 ? b : 0,
      icon: st.icon,
      color: st.color,
    });
    save();
    closeSheet();
  });
  sh.querySelector('#cat-del')?.addEventListener('click', () => {
    const used = data.tx.some((t) => t.cat === existing.id);
    confirmSheet('Borrar categoría', used ? 'Hay movimientos con esta categoría. Pasarán a "Sin categoría".' : 'Se borrará la categoría.', 'Borrar', () => {
      remove('categories', existing.id);
      save();
    });
  });
}
on('addCat', (el) => openCat(null, el.dataset.type));
on('editCat', (el) => {
  const c = data.categories.find((x) => x.id === el.dataset.id);
  if (c) openCat(c);
});

// ---------------- W6: metas de ahorro ----------------
export function openGoal(existing = null) {
  const g0 = existing || { name: '', target: '', saved: 0, color: COLORS[1] };
  const sh = openSheet(`${sheetHead(existing ? 'Editar meta' : 'Nueva meta')}
    <form class="form">
      <label class="field"><span>Nombre</span><input name="name" required maxlength="30" value="${esc(g0.name)}" placeholder="Viaje a Japón, fondo de emergencia…"></label>
      <label class="field"><span>Objetivo (€)</span><input name="target" required inputmode="decimal" value="${g0.target === '' ? '' : String(g0.target).replace('.', ',')}"></label>
      <div class="row-btns">
        ${existing ? `<button type="button" class="btn ghost danger-t" id="goal-del">${icon('trash', 18)} Borrar</button>` : ''}
        <button class="btn primary grow">${icon('check', 18)} Guardar</button>
      </div>
    </form>`);
  // Cuotas y último cobro se calculan el uno a partir del otro.
  const form = sh.querySelector('form');
  const el = (n) => form.elements[n];
  const draft = () => {
    const next = el('next').value || today();
    return { next, day: anchorDay(next), freq: el('freq').value, every: Math.max(1, parseInt(el('every').value, 10) || 1) };
  };
  const hint = sh.querySelector('#sub-end-hint');
  const showHint = () => {
    const n = parseInt(el('cuotas').value, 10);
    if (el('end').value && n > 0) hint.textContent = `${n} cuota${n > 1 ? 's' : ''}. Último cobro: ${shortDate(el('end').value)}.`;
  };
  const fromCuotas = () => {
    const n = parseInt(el('cuotas').value, 10);
    el('end').value = n > 0 ? nthDate(draft(), n) : '';
    showHint();
  };
  const fromEnd = () => {
    const end = el('end').value;
    const n = end ? remaining({ ...draft(), end }) : 0;
    el('cuotas').value = n > 0 ? n : '';
    showHint();
  };
  el('cuotas').addEventListener('input', fromCuotas);
  el('end').addEventListener('change', fromEnd);
  ['next', 'freq', 'every'].forEach((n) => el(n).addEventListener('change', () => (el('cuotas').value ? fromCuotas() : fromEnd())));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const target = parseAmount(f.get('target'));
    if (!(target > 0)) return toast('Objetivo no válido.', 'err');
    upsert('goals', { ...(existing || { id: uid(), saved: 0, color: g0.color }), name: String(f.get('name')).trim(), target });
    save();
    closeSheet();
    checkAuto();
  });
  sh.querySelector('#goal-del')?.addEventListener('click', () =>
    confirmSheet('Borrar meta', 'Se borrará la meta y su progreso.', 'Borrar', () => {
      remove('goals', existing.id);
      save();
    }),
  );
}

export function openContribute(g) {
  const sh = openSheet(`${sheetHead(`Aportar a ${esc(g.name)}`)}
    <form class="form">
      <p class="muted">Llevas <b class="money">${eur(g.saved)}</b> de <b class="money">${eur(g.target)}</b>. Usa un número negativo para retirar.</p>
      <label class="field"><span>Cantidad (€)</span><input name="amt" required inputmode="decimal" autofocus placeholder="50"></label>
      <div class="row-btns"><button type="button" class="btn ghost" id="g-edit">${icon('edit', 18)} Editar meta</button><button class="btn primary grow">Aportar</button></div>
    </form>`);
  sh.querySelector('#g-edit').addEventListener('click', () => openGoal(g));
  sh.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = parseAmount(new FormData(e.target).get('amt'));
    if (!Number.isFinite(v) || v === 0) return;
    const before = g.saved;
    g.saved = Math.max(0, round2(g.saved + v));
    upsert('goals', g);
    save();
    closeSheet();
    if (before < g.target && g.saved >= g.target) toast(`<b>¡Meta completada!</b> ${esc(g.name)}`, 'achv');
    checkAuto();
    rerender();
  });
}
on('addGoal', () => openGoal());
on('goal', (el) => {
  const g = data.goals.find((x) => x.id === el.dataset.id);
  if (g) openContribute(g);
});
