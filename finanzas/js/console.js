// F1: consola oculta con comandos rápidos y Easter eggs.
import { data, save, upsert, logActivity, runRecurring, anchorDay } from './store.js';
import { cats, cat, totals, txIn, streak, monthList } from './calc.js';
import { esc, eur, today, uid, parseAmount, norm, mkey } from './utils.js';
import { on, rerender } from './ui.js';
import { unlock, checkAuto, ACH } from './achievements.js';
import { hyperspace, afterTx } from './eggs.js';
import { openReport } from './report.js';

const HELP = [
  ['g 12,5 café [nota]', 'registra un gasto'],
  ['i 2400 nómina', 'registra un ingreso'],
  ['s netflix 13,99 [mensual|anual|semanal]', 'crea una suscripción'],
  ['saldo', 'resumen del mes'],
  ['racha', 'tu racha de registro'],
  ['logros', 'logros desbloqueados'],
  ['tema cyan|verde|magenta', 'cambia el tema'],
  ['privado', 'oculta o muestra cifras'],
  ['informe', 'informe de misión anual'],
  ['clear', 'limpia la pantalla'],
  ['exit', 'cierra la consola'],
];

let el = null;
let history = [];
let hIdx = 0;

function out(html, cls = '') {
  const log = el.querySelector('.con-log');
  const p = document.createElement('div');
  p.className = `con-line ${cls}`;
  p.innerHTML = html;
  log.append(p);
  log.scrollTop = log.scrollHeight;
}

function findCat(word, type) {
  const w = norm(word || '');
  const list = cats(type);
  if (!w) return null;
  return list.find((c) => norm(c.name) === w) || list.find((c) => norm(c.name).startsWith(w)) || list.find((c) => w.startsWith(norm(c.name).slice(0, 4))) || null;
}

function addTx(type, args) {
  const amount = parseAmount(args[0]);
  if (!(amount > 0)) return out('uso: ' + (type === 'expense' ? 'g 12,5 café [nota]' : 'i 2400 nómina'), 'err');
  const c = findCat(args[1], type);
  const fallback = type === 'expense' ? 'c-varios' : 'c-otros';
  const note = (c ? args.slice(2) : args.slice(1)).join(' ');
  const tx = { id: uid(), type, amount, cat: c ? c.id : fallback, date: today(), note };
  upsert('tx', tx);
  logActivity();
  save();
  out(`<span class="ok">OK</span> ${type === 'expense' ? '−' : '+'}${esc(eur(amount))} → ${esc(cat(tx.cat).name)}${note ? ` <span class="dim">"${esc(note)}"</span>` : ''}`);
  afterTx(tx);
  checkAuto();
}

function addSub(args) {
  const freqWords = { mensual: 'month', anual: 'year', semanal: 'week' };
  let freq = 'month';
  if (freqWords[norm(args[args.length - 1] || '')]) freq = freqWords[norm(args.pop())];
  const amount = parseAmount(args.pop());
  const name = args.join(' ');
  if (!name || !(amount > 0)) return out('uso: s netflix 13,99 [mensual|anual|semanal]', 'err');
  const t = today();
  upsert('subs', { id: uid(), name, amount, cat: 'c-subs', freq, every: 1, next: t, day: anchorDay(t), active: true, created: t, reviewed: t });
  runRecurring();
  save();
  out(`<span class="ok">OK</span> órbita "${esc(name)}" ${esc(eur(amount))} (${freq === 'month' ? 'mensual' : freq === 'year' ? 'anual' : 'semanal'}). Primer cobro registrado hoy.`);
}

function run(raw) {
  const line = raw.trim();
  if (!line) return;
  out(`<span class="prompt">tú@fin-os:~$</span> ${esc(line)}`, 'echo');
  unlock('console', { silent: true });
  const parts = line.replace(/^\//, '').split(/\s+/);
  const cmd = norm(parts.shift());
  const rest = parts;
  const full = norm(line.replace(/^\//, ''));

  // Easter eggs primero
  if (full === 'sudo make me a sandwich') return out('Okay.', 'ok');
  if (cmd === 'sudo') {
    unlock('sudo');
    return out('Permiso denegado. Ni root puede gastar menos de lo que gasta.', 'err');
  }
  if (full.startsWith('rm -rf')) {
    out('Borrando deudas... ████████████ 100%', 'warn');
    return setTimeout(() => out('Error: las deudas tienen el bit inmutable activado. Toca pagarlas.', 'err'), 900);
  }
  if (full === '42') {
    unlock('answer');
    return out('Calculando la pregunta... tiempo estimado: 7,5 millones de años.');
  }
  if (['coffee', 'cafe', 'brew', 'tea', 'te'].includes(cmd)) {
    unlock('teapot');
    return out('HTTP 418: Soy una tetera. No puedo preparar café.', 'warn');
  }
  if (['hyperspace', 'hiperespacio', 'warp', 'engage'].includes(cmd)) {
    close();
    return setTimeout(hyperspace, 250);
  }
  if (cmd === 'whoami') return out('Capitán/a de esta nave. Rango financiero: en ascenso.');
  if (cmd === 'hola' || cmd === 'hello') return out('Hola, humano. Tus finanzas te saludan.');
  if (cmd === 'ping') return out('pong (0 ms, latencia de tu cartera: variable)');
  if (cmd === 'ls') return out(cats('expense').map((c) => esc(c.name.toLowerCase())).join('  '));
  if (cmd === 'matrix') {
    document.body.classList.add('crt');
    return out('Despierta... Tu saldo te tiene.', 'ok');
  }

  switch (cmd) {
    case 'g':
    case 'gasto':
      return addTx('expense', rest);
    case 'i':
    case 'ingreso':
      return addTx('income', rest);
    case 's':
    case 'sub':
    case 'orbita':
      return addSub(rest);
    case 'saldo':
    case 'mes': {
      const d = new Date();
      const { inc, exp, bal } = totals(monthList(d.getFullYear(), d.getMonth()));
      return out(`STDIN +${esc(eur(inc))} · STDOUT −${esc(eur(exp))} · saldo <b>${esc(eur(bal))}</b>`);
    }
    case 'racha':
      return out(`Racha actual: ${streak()} día(s) registrando.`);
    case 'logros': {
      const got = ACH.filter((a) => data.ach[a.id]);
      return out(got.length ? got.map((a) => `★ ${esc(a.name)}`).join('<br>') : 'Ningún logro todavía. Todo empieza con un "g".');
    }
    case 'tema': {
      const t = { cyan: 'cyan', verde: 'verde', magenta: 'magenta' }[norm(rest[0] || '')];
      if (!t) return out('uso: tema cyan|verde|magenta', 'err');
      data.settings.theme = t;
      data.settings.u = Date.now();
      save();
      return out(`Tema ${t} cargado.`, 'ok');
    }
    case 'privado':
      data.local.privacy = !data.local.privacy;
      save({ sync: false });
      return out(`Modo privado ${data.local.privacy ? 'activado' : 'desactivado'}.`);
    case 'informe':
      close();
      return openReport(new Date().getFullYear());
    case 'clear':
      el.querySelector('.con-log').innerHTML = '';
      return;
    case 'exit':
    case 'quit':
    case 'q':
      return close();
    case 'help':
    case 'ayuda':
    case '?':
      return out(HELP.map(([c, d]) => `<span class="cmd">${esc(c)}</span> <span class="dim">${esc(d)}</span>`).join('<br>'));
    default:
      return out(`comando no encontrado: ${esc(cmd)}. Escribe "ayuda".`, 'err');
  }
}

export function openConsole() {
  if (el) return;
  el = document.createElement('div');
  el.className = 'console';
  el.innerHTML = `<div class="con-head"><span>FIN·OS terminal v1.0</span><button class="icon-btn" id="con-x" aria-label="Cerrar consola">✕</button></div>
    <div class="con-log" role="log" aria-live="polite"></div>
    <form class="con-form"><label for="con-in" class="prompt">$</label><input id="con-in" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" placeholder="escribe ayuda"></form>`;
  document.body.append(el);
  out('Bienvenido a FIN·OS. Escribe <span class="cmd">ayuda</span> para ver los comandos.', 'dim');
  const input = el.querySelector('#con-in');
  el.querySelector('#con-x').addEventListener('click', close);
  el.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value;
    if (v.trim()) history.push(v);
    hIdx = history.length;
    input.value = '';
    run(v);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' && history.length) {
      hIdx = Math.max(0, hIdx - 1);
      input.value = history[hIdx];
      e.preventDefault();
    } else if (e.key === 'ArrowDown') {
      hIdx = Math.min(history.length, hIdx + 1);
      input.value = history[hIdx] || '';
      e.preventDefault();
    } else if (e.key === 'Escape') close();
  });
  setTimeout(() => input.focus(), 50);
}

function close() {
  if (!el) return;
  el.remove();
  el = null;
  rerender();
}

on('console', openConsole);
