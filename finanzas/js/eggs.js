// F2: Easter eggs.
import { data, save } from './store.js';
import { totals, txIn } from './calc.js';
import { unlock } from './achievements.js';
import { toast } from './ui.js';

// ---- Salto al hiperespacio ----
export function hyperspace() {
  const c = document.createElement('canvas');
  c.className = 'hyper';
  document.body.append(c);
  const ctx = c.getContext('2d');
  const W = (c.width = innerWidth * devicePixelRatio);
  const H = (c.height = innerHeight * devicePixelRatio);
  const acc = getComputedStyle(document.documentElement).getPropertyValue('--acc').trim() || '#3CE6FF';
  const stars = Array.from({ length: 260 }, () => ({ a: Math.random() * Math.PI * 2, r: Math.random() * 40, s: 0.5 + Math.random() * 2 }));
  const t0 = performance.now();
  const D = 2400;
  function frame(t) {
    const k = (t - t0) / D;
    ctx.fillStyle = 'rgba(7,11,26,0.35)';
    ctx.fillRect(0, 0, W, H);
    const speed = k < 0.7 ? 1 + k * 40 : 29 * (1 - (k - 0.7) / 0.3) + 1;
    for (const st of stars) {
      const r0 = st.r;
      st.r += st.s * speed * devicePixelRatio;
      const x0 = W / 2 + Math.cos(st.a) * r0;
      const y0 = H / 2 + Math.sin(st.a) * r0;
      const x1 = W / 2 + Math.cos(st.a) * st.r;
      const y1 = H / 2 + Math.sin(st.a) * st.r;
      ctx.strokeStyle = Math.random() < 0.3 ? acc : '#E6F0FF';
      ctx.lineWidth = 1.4 * devicePixelRatio;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      if (st.r > Math.max(W, H)) st.r = Math.random() * 20;
    }
    if (k < 1) requestAnimationFrame(frame);
    else {
      c.classList.add('out');
      setTimeout(() => c.remove(), 400);
    }
  }
  requestAnimationFrame(frame);
  setTimeout(() => toast('Salto completado. Coordenadas: tu cuenta corriente.'), D);
  unlock('hyper');
}

let taps = [];
export function logoTap() {
  const now = Date.now();
  taps = taps.filter((t) => now - t < 3000);
  taps.push(now);
  if (taps.length >= 7) {
    taps = [];
    hyperspace();
  }
}

// ---- Código Konami (teclado o gestos) ----
const SEQ = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right'];
let buf = [];
function push(dir) {
  buf.push(dir);
  if (buf.length > SEQ.length) buf.shift();
  if (buf.join() === SEQ.join()) {
    buf = [];
    document.body.classList.toggle('crt');
    toast(document.body.classList.contains('crt') ? 'Modo CRT activado. Bienvenido a 1986.' : 'Modo CRT desactivado.');
    unlock('konami');
  }
}
export function initKonami() {
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  addEventListener('keydown', (e) => {
    if (map[e.key] && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) push(map[e.key]);
  });
  let sx = 0;
  let sy = 0;
  addEventListener('touchstart', (e) => {
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  }, { passive: true });
  addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 50) return;
    push(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  }, { passive: true });
}

// ---- Reacciones al registrar un movimiento ----
export function afterTx(tx) {
  const a = Math.round(tx.amount * 100);
  if (a === 133700) toast('Gasto l33t detectado. Respeto.');
  else if (a === 40400) toast('Error 404: ahorro no encontrado.');
  else if (a === 314) toast('Gasto irracional... pero con infinitos decimales de estilo.');
  const { bal } = totals(txIn(tx.date.slice(0, 7)));
  if (Math.round(bal * 100) === 4200) {
    toast('Saldo: 42,00 €. Es la respuesta. Ahora solo falta la pregunta.');
    unlock('answer');
  }
}

export function markEgg(k) {
  data.meta.eggs[k] = Date.now();
  save();
}
