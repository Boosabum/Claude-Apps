// Viaxe de exemplo (inventada) para ver a app con datos. Inclúe adrede algún aviso: unha noite sen
// aloxamento e un pasaporte con menos de 6 meses de validez.
import { data, save, TRIP_DEFAULTS } from './store.js';
import { CARRY_TEMPLATE } from './logic.js';

export function loadDemo() {
  const now = Date.now();
  let n = 0;
  const id = () => `demo${(n++).toString(36)}`;
  const add = (o) => {
    const i = id();
    data.items[i] = { id: i, u: now, ...o };
  };
  data.trip = {
    ...TRIP_DEFAULTS,
    dest: 'Circuíto por Italia',
    start: '2027-03-14',
    end: '2027-03-21',
    agency: '[Axencia de exemplo]',
    agencyPhone: '+34 600 000 000',
    guide: '[Nome do guía]',
    guidePhone: '+39 300 000 0000',
    emergency: '+34 900 000 000',
    agencyNotes: 'Inclúe voos, hoteis con almorzo, traslados e as visitas marcadas como AXENCIA.\nNon inclúe: ceas, propinas, taxa turística.',
    demo: true,
    u: now,
  };
  const ev = (o) => add({ type: 'event', ...o });
  ev({ kind: 'drive', by: 'eu', date: '2027-03-13', time: '09:00', title: 'Santiago → Aeroporto de Madrid', from: 'Santiago de Compostela', to: 'Aeroporto Adolfo Suárez Madrid-Barajas', km: 610, mins: 360, tolls: 25 });
  ev({ kind: 'stay', by: 'eu', date: '2027-03-13', endDate: '2027-03-14', time: '17:00', title: 'Hotel do aeroporto', place: 'Barajas', ref: '[REF-HOTEL]' });
  ev({ kind: 'fly', by: 'axencia', date: '2027-03-14', time: '07:40', endTime: '10:05', title: 'Voo Madrid → Roma', from: 'Madrid (MAD)', to: 'Roma (FCO)', ref: '[PNR]', checkinH: 24 });
  ev({ kind: 'meet', by: 'axencia', date: '2027-03-14', time: '10:45', title: 'Encontro co guía', place: 'Saída de chegadas, terminal 3' });
  ev({ kind: 'transfer', by: 'axencia', date: '2027-03-14', time: '11:30', endTime: '12:30', title: 'Bus ao hotel', from: 'FCO', to: 'Roma centro' });
  ev({ kind: 'stay', by: 'axencia', date: '2027-03-14', endDate: '2027-03-17', time: '14:00', title: 'Hotel en Roma', place: '[Enderezo do hotel]' });
  ev({ kind: 'tour', by: 'axencia', date: '2027-03-15', time: '09:00', endTime: '13:00', title: 'Visita guiada: Coliseo e Foro', place: 'Encontro no hotel' });
  ev({ kind: 'free', by: 'eu', date: '2027-03-15', time: '16:00', title: 'Tarde libre: Trastevere' });
  ev({ kind: 'tour', by: 'axencia', date: '2027-03-16', time: '08:30', endTime: '13:30', title: 'Museos Vaticanos', ref: '[ENTRADA]' });
  ev({ kind: 'transfer', by: 'axencia', date: '2027-03-17', time: '09:00', endTime: '13:00', title: 'Bus Roma → Florencia', from: 'Roma', to: 'Florencia' });
  ev({ kind: 'stay', by: 'axencia', date: '2027-03-17', endDate: '2027-03-20', time: '14:00', title: 'Hotel en Florencia' });
  ev({ kind: 'tour', by: 'axencia', date: '2027-03-18', time: '10:00', title: 'Florencia a pé con guía' });
  ev({ kind: 'car', by: 'eu', date: '2027-03-19', time: '09:00', endDate: '2027-03-19', endTime: '20:00', title: 'Coche de aluguer para ir a Siena', place: 'Estación de Santa Maria Novella', deposit: 300 });
  ev({ kind: 'drive', by: 'eu', date: '2027-03-19', time: '09:30', title: 'Florencia → Siena', from: 'Firenze', to: 'Siena', km: 75, mins: 70, tolls: 0 });
  ev({ kind: 'fly', by: 'axencia', date: '2027-03-21', time: '18:00', endTime: '20:30', title: 'Voo Florencia → Madrid', from: 'Florencia (FLR)', to: 'Madrid (MAD)', checkinH: 24 });

  const pay = (o) => add({ type: 'pay', kind: 'pay', ...o });
  pay({ title: 'Reserva da axencia', amount: 400, due: '2026-12-01', paid: true });
  pay({ title: 'Segundo pago da axencia', amount: 600, due: '2027-01-15' });
  pay({ kind: 'cancel', title: 'Cancelación gratuíta da viaxe', due: '2027-02-13', amount: 250 });
  pay({ title: 'Resto da viaxe', amount: 940, due: '2027-02-28' });
  pay({ title: 'Hotel do aeroporto', amount: 85, due: '2027-03-13' });
  pay({ title: 'Coche de aluguer en Florencia', amount: 65, due: '2027-03-19' });

  const doc = (o) => add({ type: 'doc', ...o });
  doc({ kind: 'passport', title: 'Pasaporte', expires: '2027-07-30' });
  doc({ kind: 'id', title: 'DNI', expires: '2031-05-12' });
  doc({ kind: 'licence', title: 'Carné de conducir', expires: '2030-02-01' });
  doc({ kind: 'insurance', title: 'Seguro da axencia', notes: 'Teléfono 24 h no bono.' });

  const buy = (o) => add({ type: 'buy', ...o });
  buy({ title: 'Adaptador de enchufe', price: 12, by: '2027-03-01' });
  buy({ title: 'Batería externa', price: 25 });
  buy({ title: 'Guía de Roma', price: 18, done: true });
  buy({ title: 'Crema solar', price: 10, atDest: true });

  CARRY_TEMPLATE.forEach(([cat, title], i) => add({ type: 'carry', cat, title, done: i < 4 ? true : undefined }));
  add({ type: 'task', title: 'Imprimir os bonos da axencia', due: '2027-03-07' });
  save();
}
