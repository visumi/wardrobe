import { along, dist, mix, swapSide } from './mesh.js';

// Posição inicial dos pontos: o desenho da peça no meio da foto, para o usuário arrastar até o lugar.

// spec.points: { nome: [x, y, rótulo, tipo] }. Com tipo = dos dois lados, espelhado; sem tipo = ponto único.
export function initialPoints({ points: spec, ratio }, width, height) {
  const w = Math.min(width, height / ratio) * 0.8, h = w * ratio; // 80% da foto, na proporção da peça
  const points = {};
  for (const [name, [rx, ry, , kind]] of Object.entries(spec)) {
    for (const side of kind ? ['L', 'R'] : ['']) {
      points[name + side] = [
        Math.round((width - w) / 2 + (side === 'R' ? 1 - rx : rx) * w),
        Math.round((height - h) / 2 + ry * h),
      ];
    }
  }
  return points;
}

export const isExtra = (name) => /^x\d+$/.test(name);
export const baseName = (spec, name) => (spec[name] ? name : name.slice(0, -1));

export function pointLabel(spec, name) {
  if (isExtra(name)) return 'Ponto extra';
  if (spec[name]) return spec[name][2];
  return `${spec[name.slice(0, -1)][2]} ${name.endsWith('L') ? 'esquerda' : 'direita'} da foto`;
}

// Traçado com curvas. shape = { points, path: { 'a>b': [extras] }, handles: { nome: { in, out, smooth } } };
// spec = { outline, straight }. As alças são relativas ao ponto; sem alça, o ponto é um canto.
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const length = (v) => Math.hypot(...v);
const scaled = (v, size) => v.map((c) => (c / (length(v) || 1)) * size);

export const segmentsOf = ({ outline }) => outline.flatMap((line) => line.slice(1).map((b, i) => [line[i], b]));
const lineOf = ({ outline }, a, b) => outline.findIndex((line) => line.some((name, i) => name === a && line[i + 1] === b));
const isStraight = ({ straight = [] }, a, b) => straight.includes(a + '>' + b);
// a alça de um ponto principal vale na primeira linha do contorno em que ele aparece; a de um extra, onde ele estiver
const atHome = (spec, a, b, name) => isExtra(name) || lineOf(spec, a, b) === spec.outline.findIndex((line) => line.includes(name));
const bends = (spec, a, b, name) => !isStraight(spec, a, b) && atHome(spec, a, b, name);

export function cubics(shape, spec, [a, b]) {
  const nodes = [a, ...(shape.path?.[a + '>' + b] ?? []), b];
  const control = (name, side) => add(shape.points[name], (bends(spec, a, b, name) && shape.handles?.[name]?.[side]) || [0, 0]);
  return nodes.slice(1).map((to, i) => {
    const from = nodes[i];
    return { from, to, curve: [shape.points[from], control(from, 'out'), control(to, 'in'), shape.points[to]] };
  });
}

export function split(curve, t) {
  const [a, b, c] = [0, 1, 2].map((i) => mix(curve[i], curve[i + 1], t));
  const d = mix(a, b, t), e = mix(b, c, t), m = mix(d, e, t);
  return [[curve[0], a, d, m], [m, e, c, curve[3]]];
}
const pointAt = (curve, t) => split(curve, t)[0][3];

// O trecho de `a` até `b` (em qualquer sentido) como linha quebrada; `stops` = fração do comprimento, `anchors` = a dos extras.
export function trace(shape, spec, a, b, steps = 16) {
  const forward = segmentsOf(spec).some(([x, y]) => x === a && y === b);
  const parts = cubics(shape, spec, forward ? [a, b] : [b, a]);
  const line = [parts[0].curve[0], ...parts.flatMap(({ curve }) => Array.from({ length: steps }, (_, i) => pointAt(curve, (i + 1) / steps)))];
  if (!forward) line.reverse();
  const run = [0];
  for (let i = 1; i < line.length; i++) run.push(run[i - 1] + length(sub(line[i], line[i - 1])));
  const total = run.at(-1) || 1;
  const stops = run.map((d, i) => d / total + i * 1e-9);
  return { line, stops, anchors: parts.slice(1).map((_, i) => stops[(i + 1) * steps]) };
}
export const sample = ({ line, stops }, t) => along(line, stops, t);

// o lugar da linha mais perto de `at`
export function nearest(shape, spec, at) {
  let best = { distance: Infinity };
  for (const segment of segmentsOf(spec)) {
    if (isStraight(spec, ...segment)) continue;
    cubics(shape, spec, segment).forEach(({ curve }, index) => {
      for (let i = 1; i < 40; i++) {
        const distance = length(sub(pointAt(curve, i / 40), at));
        if (distance < best.distance) best = { segment, index, t: i / 40, distance };
      }
    });
  }
  return best;
}

// Divide o trecho sem mudar o desenho dele.
export function insertPoint(shape, spec, { segment, index, t }) {
  const [a, b] = segment, key = a + '>' + b;
  const { from, to, curve } = cubics(shape, spec, segment)[index];
  const [left, right] = split(curve, t), at = left[3];
  const name = 'x' + (Math.max(0, ...Object.keys(shape.points).filter(isExtra).map((n) => +n.slice(1))) + 1);
  const points = { ...shape.points, [name]: at };
  const list = [...(shape.path?.[key] ?? [])];
  list.splice(index, 0, name);
  const handles = { ...shape.handles, [name]: { in: sub(left[2], at), out: sub(right[1], at), smooth: true } };
  for (const [end, side, control] of [[from, 'out', left[1]], [to, 'in', right[2]]]) {
    if (handles[end] && bends(spec, a, b, end)) handles[end] = { ...handles[end], [side]: sub(control, shape.points[end]) };
  }
  return { name, points, path: { ...shape.path, [key]: list }, handles };
}

export function removePoint(shape, name) {
  const { [name]: _, ...points } = shape.points, { [name]: __, ...handles } = shape.handles;
  const path = Object.fromEntries(Object.entries(shape.path).map(([key, list]) => [key, list.filter((n) => n !== name)]));
  return { points, path, handles };
}

// O traçado de uma foto espelhado para a do lado oposto, na escala dela. O que o outro lado não tem fica de fora.
export function mirrorShape(shape, from, to, spec) {
  const scale = Math.min((to.width - 1) / (from.width - 1), (to.height - 1) / (from.height - 1));
  const at = ([x, y]) => [
    Math.round((to.width - 1) / 2 - (x - (from.width - 1) / 2) * scale),
    Math.round((to.height - 1) / 2 + (y - (from.height - 1) / 2) * scale),
  ];
  const names = new Set(spec.outline.flat()), segments = new Set(segmentsOf(spec).map((s) => s.join('>')));
  const path = {};
  const reversed = !segments.has(segmentsOf(spec)[0].map(swapSide).join('>')); // com esquerda e direita trocadas, o contorno corre ao contrário
  for (const [key, list] of Object.entries(shape.path)) {
    const ends = key.split('>').map(swapSide);
    const mirrored = (reversed ? ends.reverse() : ends).join('>');
    if (!segments.has(mirrored)) continue;
    path[mirrored] = reversed ? [...list].reverse() : list;
    list.forEach((name) => names.add(name));
  }
  const kept = (entries, change) => Object.fromEntries(Object.entries(entries)
    .map(([name, value]) => [swapSide(name), value])
    .filter(([name]) => names.has(name))
    .map(([name, value]) => [name, change(value)]));
  const flip = ([x, y]) => [-x * scale, y * scale];
  return {
    points: kept(shape.points, at),
    path,
    handles: kept(shape.handles, ({ in: before, out: after, smooth }) => (
      { in: flip(reversed ? after : before), out: flip(reversed ? before : after), smooth })),
  };
}

// trechos em que o ponto aparece: o nome de antes e o de depois dele em cada um
function around(shape, spec, name) {
  return segmentsOf(spec).flatMap((segment) => {
    const parts = cubics(shape, spec, segment);
    return parts.flatMap(({ from, to }, index) => [
      ...(from === name ? [{ segment, index, side: 'out', other: to }] : []),
      ...(to === name ? [{ segment, index, side: 'in', other: from }] : []),
    ]);
  });
}
const own = (spec, name) => ({ segment: [a, b] }) => atHome(spec, a, b, name);

// lados em que uma alça muda o desenho
export const handleSides = (shape, spec, name) =>
  around(shape, spec, name).filter((n) => own(spec, name)(n) && !isStraight(spec, ...n.segment)).map((n) => n.side);

// Um ponto fixo começa sem alças: elas nascem a um terço do caminho até o vizinho, o que mantém a linha reta.
export function handleOf(shape, spec, name) {
  if (shape.handles[name]) return shape.handles[name];
  const made = { in: [0, 0], out: [0, 0], smooth: false }; // canto: cada lado curva sozinho
  for (const { side, other } of around(shape, spec, name).filter(own(spec, name))) {
    made[side] = sub(shape.points[other], shape.points[name]).map((c) => c / 3);
  }
  return made;
}

export function moveHandle(shape, name, side, at) {
  const handle = shape.handles[name], other = side === 'in' ? 'out' : 'in';
  const moved = { ...handle, [side]: sub(at, shape.points[name]) };
  if (handle.smooth) moved[other] = scaled(moved[side], -length(handle[other]));
  return { handles: { ...shape.handles, [name]: moved } };
}

// --- do traçado para os moldes ---

// sem traçado (página inicial): todo trecho é reto
export const straightOf = (points) => (a, b) => ({ line: [points[a], points[b]], stops: [0, 1], anchors: [] });
export const even = (n) => Array.from({ length: n + 1 }, (_, j) => j / n);

// troca, para cada âncora, o valor interno mais próximo por ela: a malha passa pelo ponto sem ganhar vértices
export function snap(values, anchors) {
  const out = [...values], list = anchors.slice(0, Math.max(0, values.length - 2));
  let prev = 0;
  list.forEach((anchor, i) => {
    let k = prev + 1;
    for (let j = k + 1; j < values.length - (list.length - i); j++) {
      if (Math.abs(values[j] - anchor) < Math.abs(values[k] - anchor)) k = j;
    }
    out[k] = anchor;
    prev = k;
  });
  return out;
}

// Um lado da peça: os trechos entre `names`, percorridos de 0 a 1. `flat` é o mesmo lado sem curvas.
export function chain(points, trecho, names, stops = even(names.length - 1)) {
  const lines = names.slice(1).map((b, i) => trecho(names[i], b));
  const part = (t) => {
    const i = Math.max(1, stops.findIndex((s, j) => j > 0 && t <= s)) - 1;
    return [i, (t - stops[i]) / (stops[i + 1] - stops[i])];
  };
  return {
    at: (t) => { const [i, f] = part(t); return sample(lines[i], f); },
    flat: (t) => { const [i, f] = part(t); return mix(points[names[i]], points[names[i + 1]], f); },
    snap: (values) => lines.reduce((out, line, i) => {
      const inside = out.map((v, k) => k).filter((k) => out[k] >= stops[i] && out[k] <= stops[i + 1]);
      const [low, high] = [out[inside[0]], out[inside.at(-1)]];
      const anchors = line.anchors.map((f) => stops[i] + f * (stops[i + 1] - stops[i])).filter((a) => a > low && a < high);
      snap(inside.map((k) => out[k]), anchors).forEach((v, j) => (out[inside[j]] = v));
      return out;
    }, [...values]),
  };
}

// Anéis entre dois lados: `wide` = quanto o traçado alarga a peça ali em relação à linha reta.
export function rows(left, right, values) {
  const l = left.snap(values), r = right.snap(values);
  return values.map((_, i) => {
    const L = left.at(l[i]), R = right.at(r[i]), flat = dist(left.flat(l[i]), right.flat(r[i]));
    const wide = flat > 1 ? Math.min(3, Math.max(0.25, dist(L, R) / flat)) : 1;
    return { t: (l[i] + r[i]) / 2, l: l[i], r: r[i], L, R, wide };
  });
}

// quanto uma borda se afasta da linha reta na posição `u` (0 a 1) dela
export const bend = (side) => (u) => side.at(u).map((v, i) => v - side.flat(u)[i]);
