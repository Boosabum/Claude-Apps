// Gráficos en SVG/HTML sin dependencias.
import { esc, eur } from './utils.js';

export function gauge(p, { size = 168, stroke = 12, label = '', value = '', sub = '' } = {}) {
  const c0 = size / 2;
  const r = c0 - stroke / 2 - 2;
  const C = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, p || 0));
  const over = p > 1;
  return `<div class="gauge" style="width:${size}px;height:${size}px">
  <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(label)}: ${esc(value)}">
    <circle cx="${c0}" cy="${c0}" r="${r}" class="g-track" stroke-width="${stroke}"/>
    <circle cx="${c0}" cy="${c0}" r="${r}" class="g-val${over ? ' over' : ''}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${(v * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 ${c0} ${c0})"/>
    <circle cx="${c0}" cy="${c0}" r="${r - 16}" class="g-dash"/>
  </svg>
  <div class="g-in"><span class="lbl">${label}</span><b>${value}</b><span class="sub">${sub}</span></div></div>`;
}

export function segBar(items) {
  const tot = items.reduce((a, i) => a + i.v, 0);
  if (!tot) return '<div class="segbar empty"></div>';
  return `<div class="segbar">${items
    .map((i) => `<div style="width:${((i.v / tot) * 100).toFixed(2)}%;background:${i.color}" title="${esc(i.label)}"></div>`)
    .join('')}</div>`;
}

/** Máximo "redondo" para la escala (1, 2, 2,5, 5 × 10^n). */
function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= v);
}
const compact = (v) => (v >= 1000 ? `${String(+(v / 1000).toFixed(2)).replace('.', ',')}k` : String(Math.round(v)));

/** Barras dobles ingresos/gastos por mes, con escala y meses tocables. */
export function barsInOut(rows, { height = 150, current = -1, year = '' } = {}) {
  const max = niceMax(Math.max(0, ...rows.map((r) => Math.max(r.inc, r.exp))));
  const grid = [1, 0.5, 0]
    .map((f) => `<div class="bgrid" style="bottom:${(f * height).toFixed(1)}px"><span class="money">${compact(max * f)}</span></div>`)
    .join('');
  const cols = rows
    .map((r, i) => {
      const hi = ((r.inc / max) * height).toFixed(1);
      const he = ((r.exp / max) * height).toFixed(1);
      return `<button class="bcol${i === current ? ' cur' : ''}" data-act="barMonth" data-m="${r.m}" data-y="${year}" data-in="${r.inc}" data-out="${r.exp}"
        aria-label="${esc(r.label)}: entrada ${esc(eur(r.inc))}, salida ${esc(eur(r.exp))}"><div class="bpair">
        <div class="bar in" style="height:${hi}px"></div><div class="bar out" style="height:${he}px"></div></div>
        <span>${esc(r.label)}</span></button>`;
    })
    .join('');
  return `<div class="bars-wrap"><div class="bars" style="--h:${height}px">${grid}${cols}</div>
    <p class="muted small bars-hint">Toca un mes para ver las cifras exactas.</p></div>`;
}

/** Línea con área. values: números (null = sin dato). */
export function line(values, { w = 340, h = 150, labels = [], goal = null } = {}) {
  const pts = values.map((v, i) => ({ v, i })).filter((p) => p.v !== null && p.v !== undefined);
  if (pts.length < 1) return '<p class="muted small">Sin datos todavía.</p>';
  const all = pts.map((p) => p.v).concat(goal ? [goal] : []);
  const min = Math.min(0, ...all);
  const max = Math.max(1, ...all);
  const pad = 12;
  const X = (i) => pad + (i * (w - 2 * pad)) / Math.max(1, values.length - 1);
  const Y = (v) => h - pad - ((v - min) / (max - min || 1)) * (h - 2 * pad);
  const d = pts.map((p) => `${X(p.i).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  const area = `${X(pts[0].i).toFixed(1)},${Y(min).toFixed(1)} ${d} ${X(last.i).toFixed(1)},${Y(min).toFixed(1)}`;
  const zero = min < 0 ? `<line x1="0" x2="${w}" y1="${Y(0)}" y2="${Y(0)}" class="l-zero"/>` : '';
  const g = goal ? `<line x1="0" x2="${w}" y1="${Y(goal)}" y2="${Y(goal)}" class="l-goal"/>` : '';
  const lab = labels.length
    ? `<div class="l-labels">${labels.map((l) => `<span>${esc(l)}</span>`).join('')}</div>`
    : '';
  return `<svg viewBox="0 0 ${w} ${h}" class="linechart" role="img" aria-label="Evolución">
    ${zero}${g}<line x1="0" x2="${w}" y1="${h - pad}" y2="${h - pad}" class="l-base"/>
    <polygon points="${area}" class="l-area"/><polyline points="${d}" class="l-line"/>
    <circle cx="${X(last.i)}" cy="${Y(last.v)}" r="5" class="l-dot"/></svg>${lab}`;
}

/** Diagrama de flujo: ingresos -> total -> gastos/ahorro. */
export function sankey(ins, outs, { w = 340, h = 260 } = {}) {
  const sum = (a) => a.reduce((s, x) => s + x.v, 0);
  const T = Math.max(sum(ins), sum(outs));
  if (!T) return '<p class="muted small">Sin datos todavía.</p>';
  const gap = 8;
  const nw = 8;
  const n = Math.max(ins.length, outs.length);
  const scale = (h - gap * (n - 1)) / T;
  const xL = 82;
  const xM = w / 2 - nw / 2;
  const xR = w - 92;
  const midH = T * scale;
  const midY = (h - midH) / 2;
  const col = (arr) => {
    const totalH = sum(arr) * scale + gap * (arr.length - 1);
    let y = (h - totalH) / 2;
    return arr.map((a) => {
      const node = { ...a, y, hh: Math.max(1, a.v * scale) };
      y += a.v * scale + gap;
      return node;
    });
  };
  const L = col(ins);
  const R = col(outs);
  const band = (x0, a0, a1, x1, b0, b1, color) => {
    const xc = (x0 + x1) / 2;
    return `<path d="M${x0},${a0} C${xc},${a0} ${xc},${b0} ${x1},${b0} L${x1},${b1} C${xc},${b1} ${xc},${a1} ${x0},${a1} Z" style="fill:${color}" opacity=".32"/>`;
  };
  let flows = '';
  let off = midY;
  for (const nd of L) {
    const hh = nd.v * scale;
    flows += band(xL + nw, nd.y, nd.y + hh, xM, off, off + hh, nd.color);
    off += hh;
  }
  off = midY;
  for (const nd of R) {
    const hh = nd.v * scale;
    flows += band(xM + nw, off, off + hh, xR, nd.y, nd.y + hh, nd.color);
    off += hh;
  }
  const rect = (x, nd) => `<rect x="${x}" y="${nd.y}" width="${nw}" height="${nd.hh}" style="fill:${nd.color}" rx="2"/>`;
  const spread = (arr) => {
    const MIN = 26;
    let prev = -Infinity;
    for (const nd of arr) {
      nd.ly = Math.max(nd.y + nd.hh / 2, prev + MIN);
      prev = nd.ly;
    }
    const over = prev - (h - 12);
    if (over > 0) for (const nd of arr) nd.ly -= over;
  };
  spread(L);
  spread(R);
  const txt = (x, nd, anchor) => {
    const cy = nd.ly;
    return `<text x="${x}" y="${cy - 2}" text-anchor="${anchor}" class="sk-l">${esc(nd.label)}</text>
      <text x="${x}" y="${cy + 10}" text-anchor="${anchor}" class="sk-v money-svg">${esc(eur(nd.v, false))}</text>`;
  };
  return `<svg viewBox="0 0 ${w} ${h}" class="sankey" role="img" aria-label="Flujo de ingresos a gastos y ahorro">
    ${flows}
    ${L.map((nd) => rect(xL, nd) + txt(xL - 6, nd, 'end')).join('')}
    <rect x="${xM}" y="${midY}" width="${nw}" height="${midH}" class="sk-mid" rx="2"/>
    ${R.map((nd) => rect(xR, nd) + txt(xR + nw + 6, nd, 'start')).join('')}
  </svg>`;
}

/** Nivel 0-4 por cuartiles de los valores no nulos (evita que un gasto enorme sature la escala). */
export function levels(values) {
  const nz = values.filter((v) => v > 0).sort((a, b) => a - b);
  const q = (p) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))];
  const t = nz.length ? [q(0.25), q(0.5), q(0.75)] : [];
  return (v) => (v <= 0 ? 0 : v <= t[0] ? 1 : v <= t[1] ? 2 : v <= t[2] ? 3 : 4);
}

export function progress(p, { color = 'var(--acc)', warn = true } = {}) {
  const v = Math.max(0, Math.min(1, p || 0));
  const c = warn && p > 1 ? 'var(--out)' : warn && p > 0.85 ? 'var(--warn)' : color;
  return `<div class="prog"><div style="width:${(v * 100).toFixed(1)}%;background:${c}"></div></div>`;
}
