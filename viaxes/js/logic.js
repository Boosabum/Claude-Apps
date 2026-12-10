// Lóxica pura (sen DOM): tipos de evento, ocos do programa, tarefas automáticas e contas.
// Todas as funcións reciben un "estado" { trip, items, done } e a data de hoxe, para poder probalas.
import { addDays, addMonths, daysBetween, diffDays, toMin, fromMin, validISO, shortDate, eur, durLabel } from './utils.js';

export const KINDS = {
  fly: { label: 'Voo', tag: 'VOO' },
  transfer: { label: 'Traslado (bus, tren, barco)', tag: 'TRASLADO' },
  car: { label: 'Coche de aluguer', tag: 'COCHE' },
  drive: { label: 'Traxecto en coche', tag: 'ESTRADA' },
  stay: { label: 'Aloxamento', tag: 'ALOX' },
  meet: { label: 'Punto de encontro', tag: 'ENCONTRO' },
  tour: { label: 'Excursión ou visita', tag: 'VISITA' },
  meal: { label: 'Comida ou cea', tag: 'COMIDA' },
  free: { label: 'Tempo libre', tag: 'LIBRE' },
  other: { label: 'Outro', tag: 'OUTRO' },
};

export const DOC_KINDS = {
  passport: 'Pasaporte',
  id: 'DNI',
  visa: 'Visado ou autorización (ESTA, eTA...)',
  licence: 'Carné de conducir',
  insurance: 'Seguro de viaxe',
  health: 'Tarxeta sanitaria europea',
  other: 'Outro',
};

export const CARRY_CATS = ['Documentos', 'Roupa', 'Hixiene', 'Saúde', 'Electrónica', 'Outros'];

/** Lista inicial de equipaxe para unha viaxe organizada. */
export const CARRY_TEMPLATE = [
  ['Documentos', 'Pasaporte ou DNI'],
  ['Documentos', 'Bono ou documentación da axencia'],
  ['Documentos', 'Tarxeta de crédito e algo de efectivo'],
  ['Documentos', 'Carné de conducir'],
  ['Roupa', 'Calzado cómodo para camiñar'],
  ['Roupa', 'Chaqueta impermeable'],
  ['Roupa', 'Roupa interior e calcetíns'],
  ['Roupa', 'Pixama'],
  ['Hixiene', 'Cepillo e pasta de dentes'],
  ['Hixiene', 'Crema solar'],
  ['Saúde', 'Medicación habitual'],
  ['Saúde', 'Analxésicos e tiritas'],
  ['Electrónica', 'Cargador do móbil'],
  ['Electrónica', 'Batería externa'],
  ['Electrónica', 'Adaptador de enchufe'],
  ['Outros', 'Botella de auga reutilizable'],
  ['Outros', 'Mochila pequena para as excursións'],
];

const byDateTime = (a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '99:99').localeCompare(b.time || '99:99');

export const events = (s) => s.items.filter((i) => i.type === 'event' && !i.del).sort(byDateTime);
export const ofType = (s, t) => s.items.filter((i) => i.type === t && !i.del);
const ignored = (s, id) => !!s.done[id]?.v;

export function phase(trip, now) {
  if (!validISO(trip.start)) return 'none';
  if (now < trip.start) return 'before';
  if (validISO(trip.end) && now > trip.end) return 'after';
  return 'during';
}

/** Fin dun evento en minutos do mesmo día (null se non ten duración). Se remata ao día seguinte, 1440. */
function endMin(e) {
  // Coche de aluguer: a hora final é a devolución, non un tramo ocupado.
  if (e.kind === 'car' || e.kind === 'stay') return null;
  const st = toMin(e.time);
  if (st == null) return null;
  let en = toMin(e.endTime);
  if (en == null && e.kind === 'drive' && Number(e.mins) > 0) en = st + Number(e.mins);
  if (en == null) return null;
  if (en <= st) en = 1440;
  return Math.min(en, 1440);
}

// ---------- Estrada ----------
export function driveInfo(e, trip) {
  const km = Number(e.km) || 0;
  const mins = Number(e.mins) || 0;
  const fuel = km * (Number(trip.fuelL100) || 0) / 100 * (Number(trip.fuelPrice) || 0);
  const tolls = Number(e.tolls) || 0;
  const st = toMin(e.time);
  const stops = [];
  // Unha parada cada 2 horas, salvo que falten menos de 20 minutos para chegar.
  for (let k = 120; k < mins - 20; k += 120) stops.push(st == null ? `ás ${durLabel(k)} de condución` : `ás ${fromMin(st + k)}`);
  const arrival = st != null && mins ? fromMin(st + mins + stops.length * 20) : null;
  const q = (v) => encodeURIComponent(v || '');
  const maps = e.from || e.to ? `https://www.google.com/maps/dir/?api=1&origin=${q(e.from)}&destination=${q(e.to)}&travelmode=driving` : null;
  return { km, mins, fuel, tolls, cost: fuel + tolls, stops, arrival, maps };
}

// ---------- Avisos: ocos, solapamentos, documentos, pagos ----------
export function warnings(s, now) {
  const out = [];
  const { trip } = s;
  const evs = events(s);
  const stays = evs.filter((e) => e.kind === 'stay' && validISO(e.date));

  if (validISO(trip.start) && validISO(trip.end) && trip.end >= trip.start) {
    // Noites sen aloxamento (a última noite non conta: é a volta).
    const nights = daysBetween(trip.start, addDays(trip.end, -1));
    const uncovered = nights.filter((d) => {
      const slept = stays.some((st) => st.date <= d && d < (validISO(st.endDate) ? st.endDate : addDays(st.date, 1)));
      const overnight = evs.some((e) => e.date === d && e.kind !== 'stay' && toMin(e.endTime) != null && toMin(e.time) != null && toMin(e.endTime) < toMin(e.time));
      return !slept && !overnight;
    });
    for (const run of runs(uncovered)) {
      const id = `gap:night:${run[0]}`;
      const txt = run.length === 1 ? `A noite do ${shortDate(run[0])} non ten aloxamento` : `${run.length} noites sen aloxamento (${shortDate(run[0])} – ${shortDate(run[run.length - 1])})`;
      out.push({ id, level: 'warn', title: txt, sub: 'Se a axencia o inclúe, engádeo ao programa. Se viaxas de noite, ignora o aviso.' });
    }
    // Días baleiros no programa.
    const days = daysBetween(trip.start, trip.end);
    const empty = days.filter((d) => !evs.some((e) => e.date === d));
    for (const run of runs(empty)) {
      const id = `gap:day:${run[0]}`;
      const txt = run.length === 1 ? `O ${shortDate(run[0])} non ten nada no programa` : `${run.length} días sen nada no programa (${shortDate(run[0])} – ${shortDate(run[run.length - 1])})`;
      out.push({ id, level: 'info', title: txt, sub: 'Revisa o programa da axencia ou marca o día como tempo libre.' });
    }
  }

  // Aloxamentos solapados.
  for (let i = 0; i < stays.length; i++) {
    for (let j = i + 1; j < stays.length; j++) {
      const a = stays[i];
      const b = stays[j];
      const ae = validISO(a.endDate) ? a.endDate : addDays(a.date, 1);
      const be = validISO(b.endDate) ? b.endDate : addDays(b.date, 1);
      if (a.date < be && b.date < ae) out.push({ id: `ovl:stay:${a.id}:${b.id}`, level: 'warn', title: `Dous aloxamentos a mesma noite: ${a.title} e ${b.title}`, sub: 'Comproba se un sobra ou se as datas están mal.' });
    }
  }

  // Eventos que caen durante outro (p. ex. recoller o coche antes de aterrar).
  const byDay = {};
  for (const e of evs) if (e.kind !== 'stay' && validISO(e.date) && toMin(e.time) != null) (byDay[e.date] ||= []).push(e);
  for (const list of Object.values(byDay)) {
    for (const a of list) {
      const ae = endMin(a);
      if (ae == null) continue;
      const as = toMin(a.time);
      for (const b of list) {
        if (a === b) continue;
        const bs = toMin(b.time);
        const be = endMin(b);
        const clash = be == null ? bs > as && bs < ae : bs >= as && bs < ae && (bs > as || a.id < b.id);
        if (clash) out.push({ id: `ovl:${a.id}:${b.id}`, level: 'warn', title: `${b.title} (${b.time}) cae durante ${a.title} (${a.time}–${a.endTime || fromMin(ae)})`, sub: `${shortDate(a.date)}. Revisa as horas.` });
      }
    }
  }

  // Documentos.
  for (const d of ofType(s, 'doc')) {
    if (!validISO(d.expires)) continue;
    const back = validISO(trip.end) ? trip.end : trip.start;
    if (d.expires < now) out.push({ id: `doc:exp:${d.id}`, level: 'err', title: `${d.title} está caducado`, sub: `Caducou o ${shortDate(d.expires)}.` });
    else if (validISO(back) && d.expires < back) out.push({ id: `doc:trip:${d.id}`, level: 'err', title: `${d.title} caduca antes da volta`, sub: `Caduca o ${shortDate(d.expires)}.` });
    else if (d.kind === 'passport' && validISO(back) && d.expires < addMonths(back, 6)) out.push({ id: `doc:6m:${d.id}`, level: 'warn', title: `O pasaporte caduca menos de 6 meses despois da volta`, sub: `Caduca o ${shortDate(d.expires)}. Moitos países esixen 6 meses de validez: confírmao coa axencia.` });
  }

  // Pagos vencidos.
  for (const p of ofType(s, 'pay')) {
    if (p.kind !== 'cancel' && !p.paid && validISO(p.due) && p.due < now) out.push({ id: `pay:late:${p.id}`, level: 'err', title: `Pago vencido: ${p.title}`, sub: `${eur(p.amount)} · vencía o ${shortDate(p.due)}.` });
  }

  const rank = { err: 0, warn: 1, info: 2 };
  return out.filter((w) => !ignored(s, `ign:${w.id}`)).sort((a, b) => rank[a.level] - rank[b.level]);
}

/** Agrupa datas consecutivas: [d1,d2,d4] -> [[d1,d2],[d4]] */
function runs(dates) {
  const out = [];
  for (const d of dates) {
    const last = out[out.length - 1];
    if (last && diffDays(last[last.length - 1], d) === 1) last.push(d);
    else out.push([d]);
  }
  return out;
}

// ---------- Tarefas T-menos ----------
/** Tarefas automáticas (a partir das reservas) e propias. Cada unha: { id, title, sub, due, done, src, auto } */
export function tasks(s) {
  const { trip } = s;
  const out = [];
  const mark = (id) => !!s.done[id]?.v;
  const add = (t) => out.push({ auto: true, ...t, done: t.done ?? mark(t.id) });

  for (const e of events(s)) {
    if (!validISO(e.date)) continue;
    if (e.kind === 'fly') {
      const h = Number(e.checkinH) || 24;
      add({ id: `chk:${e.id}`, title: `Facer a facturación en liña: ${e.title}`, sub: `Abre ${h} h antes do voo${e.time ? ` (${e.time})` : ''}${e.ref ? ` · ref. ${e.ref}` : ''}`, due: addDays(e.date, -Math.max(1, Math.ceil(h / 24))), src: e.id });
    }
    if (e.kind === 'car') {
      add({ id: `car:${e.id}`, title: 'Levar carné de conducir e tarxeta de crédito', sub: `Recollida: ${e.title}${Number(e.deposit) ? ` · fianza ${eur(e.deposit)}` : ''}`, due: addDays(e.date, -1), src: e.id });
    }
    if (e.kind === 'drive') {
      add({ id: `map:${e.id}`, title: `Descargar mapas sen conexión: ${e.title}`, sub: [e.from, e.to].filter(Boolean).join(' → '), due: addDays(e.date, -1), src: e.id });
      if (Number(e.km) >= 150) add({ id: `rev:${e.id}`, title: 'Revisar o coche antes do traxecto', sub: 'Presión das rodas, aceite, auga e luces', due: addDays(e.date, -3), src: e.id });
    }
    if (e.kind === 'meet') {
      add({ id: `meet:${e.id}`, title: `Confirmar hora e lugar: ${e.title}`, sub: e.place || 'Pregunta á axencia se cambiou algo', due: addDays(e.date, -2), src: e.id });
    }
  }

  for (const p of ofType(s, 'pay')) {
    if (!validISO(p.due)) continue;
    if (p.kind === 'cancel') add({ id: `cxl:${p.id}`, title: `Decidir antes do prazo de cancelación: ${p.title}`, sub: 'Despois xa non se devolven os cartos', due: p.due, src: p.id });
    else add({ id: `pay:${p.id}`, title: `Pagar ${p.title} · ${eur(p.amount)}`, sub: p.ref ? `Ref. ${p.ref}` : 'Ao marcala, o pago queda como pagado', due: p.due, src: p.id, done: !!p.paid, payId: p.id });
  }

  for (const b of ofType(s, 'buy')) {
    if (b.atDest) continue;
    const due = validISO(b.by) ? b.by : validISO(trip.start) ? addDays(trip.start, -3) : null;
    if (due) add({ id: `buy:${b.id}`, title: `Mercar: ${b.title}`, sub: Number(b.price) ? `Uns ${eur(b.price)}` : 'Da lista Mercar', due, src: b.id, done: !!b.done, buyId: b.id });
  }

  if (validISO(trip.start)) {
    const back = validISO(trip.end) ? trip.end : trip.start;
    for (const d of ofType(s, 'doc')) {
      if (!validISO(d.expires)) continue;
      const tooSoon = d.expires < back || (d.kind === 'passport' && d.expires < addMonths(back, 6));
      if (tooSoon) add({ id: `ren:${d.id}`, title: `Renovar: ${d.title}`, sub: `Caduca o ${shortDate(d.expires)}`, due: addDays(trip.start, -45), src: d.id });
    }
    const hasInsurance = ofType(s, 'doc').some((d) => d.kind === 'insurance');
    const generic = [
      [-30, 'g:seguro', 'Contratar ou revisar o seguro de viaxe', 'Comproba se a axencia xa o inclúe', hasInsurance],
      [-14, 'g:incluido', 'Repasar coa axencia que inclúe e que non', 'Comidas, entradas, propinas, traslados', false],
      [-7, 'g:banco', 'Revisar a tarxeta para pagar no estranxeiro', 'Comisións, límites e aviso ao banco', false],
      [-7, 'g:copias', 'Gardar copias dos documentos no móbil', 'Pasaporte, bonos, seguro e billetes', false],
      [-3, 'g:axencia', 'Confirmar coa axencia a hora e o punto de saída', trip.agency || '', false],
      [-1, 'g:cargar', 'Cargar o móbil e a batería externa', '', false],
      [-1, 'g:pechar', 'Pechar a equipaxe e pesar a maleta', 'Revisa a lista Levar', false],
    ];
    for (const [off, id, title, sub, skip] of generic) if (!skip) add({ id, title, sub, due: addDays(trip.start, off) });
  }

  for (const t of ofType(s, 'task')) out.push({ id: t.id, title: t.title, sub: t.notes || '', due: validISO(t.due) ? t.due : null, done: !!t.done, auto: false, taskId: t.id });

  return out.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
}

// ---------- Cartos ----------
export function money(s) {
  const pays = ofType(s, 'pay').filter((p) => p.kind !== 'cancel');
  const total = sum(pays.map((p) => p.amount));
  const paid = sum(pays.filter((p) => p.paid).map((p) => p.amount));
  const road = events(s).filter((e) => e.kind === 'drive').map((e) => driveInfo(e, s.trip));
  const roadCost = sum(road.map((r) => r.cost));
  const buys = ofType(s, 'buy');
  const buyPending = sum(buys.filter((b) => !b.done).map((b) => b.price));
  const buyDone = sum(buys.filter((b) => b.done).map((b) => b.price));
  const deposits = sum(events(s).filter((e) => e.kind === 'car').map((e) => e.deposit));
  return { total, paid, pending: total - paid, pct: total ? paid / total : 0, roadCost, buyPending, buyDone, deposits, forecast: total + roadCost + buyPending + buyDone };
}
const sum = (xs) => xs.reduce((a, b) => a + (Number(b) || 0), 0);

/** Pagos e prazos de cancelación en orde, cos días que faltan. */
export function payTimeline(s, now) {
  return ofType(s, 'pay')
    .slice()
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
    .map((p) => ({ ...p, days: validISO(p.due) ? diffDays(now, p.due) : null }));
}

/** Próximo evento con hora a partir de agora (modo día da viaxe). */
export function nextEvent(s, nowDate, nowMin) {
  return events(s).find((e) => validISO(e.date) && (e.date > nowDate || (e.date === nowDate && (toMin(e.time) ?? 1440) >= nowMin))) || null;
}

/** Aloxamento onde se dorme a noite dunha data. */
export const stayFor = (s, d) => events(s).find((e) => e.kind === 'stay' && e.date <= d && d < (validISO(e.endDate) ? e.endDate : addDays(e.date, 1))) || null;
