// F3: logros y racha.
import { data, save } from './store.js';
import { totals, txIn, streak } from './calc.js';
import { mkey } from './utils.js';
import { toast } from './ui.js';
import { icon } from './icons.js';

export const ACH = [
  { id: 'first', name: 'Primer contacto', desc: 'Registra tu primer movimiento', icon: 'star' },
  { id: 'streak7', name: 'Piloto constante', desc: '7 días seguidos registrando', icon: 'bolt' },
  { id: 'streak30', name: 'Bitácora perfecta', desc: '30 días seguidos registrando', icon: 'trophy' },
  { id: 'tx100', name: 'Centurión', desc: '100 movimientos registrados', icon: 'chart' },
  { id: 'save20', name: 'Escudos al 100%', desc: 'Cierra un mes ahorrando un 20% o más', icon: 'shield' },
  { id: 'budget', name: 'Bajo control', desc: 'Cierra un mes por debajo del presupuesto', icon: 'target' },
  { id: 'curse', name: 'Rompemaldiciones', desc: 'Cancela una suscripción', icon: 'repeat' },
  { id: 'audit', name: 'Auditor orbital', desc: 'Revisa una suscripción en la auditoría', icon: 'check' },
  { id: 'goal', name: 'Hucha llena', desc: 'Completa una meta de ahorro', icon: 'gift' },
  { id: 'sync', name: 'En la nube', desc: 'Sincroniza con Google Drive', icon: 'cloud' },
  { id: 'report', name: 'Fin de la transmisión', desc: 'Mira tu informe de misión anual', icon: 'film' },
  { id: 'console', name: 'Hacker', desc: 'Usa la consola', icon: 'terminal', hidden: true },
  { id: 'hyper', name: 'Salto al hiperespacio', desc: 'Encontraste el motor de curvatura', icon: 'rocket', hidden: true },
  { id: 'konami', name: 'Código antiguo', desc: 'Arriba, arriba, abajo, abajo...', icon: 'gamepad', hidden: true },
  { id: 'answer', name: 'La respuesta', desc: 'Saldo exacto de 42 €', icon: 'star', hidden: true },
  { id: 'sudo', name: 'Permiso denegado', desc: 'Intentaste ser root', icon: 'shield', hidden: true },
  { id: 'teapot', name: 'Soy una tetera', desc: 'HTTP 418', icon: 'coffee', hidden: true },
];

export function unlock(id, { silent = false } = {}) {
  if (data.ach[id]) return false;
  const a = ACH.find((x) => x.id === id);
  if (!a) return false;
  data.ach[id] = Date.now();
  save();
  if (!silent) toast(`${icon(a.icon, 18)}<div><b>Logro desbloqueado</b><br>${a.name}</div>`, 'achv');
  return true;
}

/** Comprueba los logros automáticos. */
export function checkAuto({ silent = false } = {}) {
  const u = (id) => unlock(id, { silent });
  const manual = data.tx.filter((t) => !t.sub).length;
  if (manual > 0) u('first');
  if (data.tx.length >= 100) u('tx100');
  const st = streak();
  if (st >= 7) u('streak7');
  if (st >= 30) u('streak30');
  if (data.goals.some((g) => g.target > 0 && g.saved >= g.target)) u('goal');
  // Meses cerrados (anteriores al actual) con datos.
  const now = new Date();
  for (let i = 1; i <= 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const { inc, exp } = totals(txIn(mkey(d.getFullYear(), d.getMonth())));
    if (inc > 0 && (inc - exp) / inc >= 0.2) u('save20');
    if (data.settings.budget > 0 && exp > 0 && exp <= data.settings.budget) u('budget');
  }
}

export const achCount = () => ACH.filter((a) => data.ach[a.id]).length;
