// Molde low-poly de boné visto de frente: copa, botão e aba. Função pura.
import { along, dist, mix, quad, toMesh, tube } from './mesh.js';
import { bend, chain, rows, straightOf } from './points.js';

const SIDES = 12;

export function buildCap(p, k, imageW, imageH, trecho = straightOf(p)) {
  const unit = dist(p.crownL, p.crownR) || 1; // pixels que valem 1 no 3D
  const measured = (p.brimBase[1] - p.top[1]) / unit;
  const height = Math.min(0.9, Math.max(0.35, measured)) * k.height;
  const rx = 0.5 * k.width, rz = 0.57 * k.width;

  // ponto da foto para a altura t (0 = base, 1 = topo) e o ângulo do vértice
  const photoAt = (t, c, edge = p['crown' + (c < 0 ? 'L' : 'R')]) => mix(mix(p.brimBase, p.top, t), edge, Math.abs(c));
  const ring = (t, r, photo) => Array.from({ length: SIDES }, (_, j) => {
    const a = (j * 2 * Math.PI) / SIDES;
    return { pos: [Math.cos(a) * rx * r, height * t, Math.sin(a) * rz * r], photo: photo(Math.cos(a)) };
  });
  const side = (d) => chain(p, trecho, ['crown' + d, 'dome' + d, 'top'], [0, 0.6, 1]);
  const under0 = bend(chain(p, trecho, ['crownL', 'brimBase', 'crownR'])); // borda de baixo da copa
  const tris = [];
  const dome = rows(side('L'), side('R'), [0, 0.17, 0.34, 0.48, 0.6, 0.75, 0.86, 0.97, 1]).map((row, i) => {
    const r = along([[1], [1], [0.85], [0.55], [0.24], [0.06]], [0, 0.34, 0.63, 0.86, 0.97, 1], row.t)[0] * row.wide;
    const made = ring(row.t, r, (c) => photoAt(row.t, c, c < 0 ? row.L : row.R));
    if (i) return made;
    return made.map((v) => {
      const off = under0((v.pos[0] / (rx * r) + 1) / 2);
      return { pos: [v.pos[0], v.pos[1] - off[1] / unit, v.pos[2]], photo: [v.photo[0] + off[0], v.photo[1] + off[1]] };
    });
  });
  tube(tris, dome);
  const button = (r, y) => ring(1, r, () => p.top).map((v) => ({ pos: [v.pos[0], y, v.pos[2]], photo: p.top }));
  tube(tris, [button(0.1, height * 0.985), button(0.09, height + 0.035), button(0.001, height + 0.045)]);

  // aba: contorno arredondado que nasce e termina encostado na copa
  const first = 0.2; // ângulo da copa onde a aba começa
  const steps = Array.from({ length: 11 }, (_, i) => (i * Math.PI) / 10);
  // contorno da aba na foto, da ponta até a copa; a foto de trás não tem pontos de aba
  const brims = p.brimTip && Object.fromEntries(['L', 'R'].map((d) => [d, chain(p, trecho, ['brimTip', 'brim' + d, 'crown' + d], [0, 0.94, 1])]));
  const brimAt = (t, y) => steps.map((u) => {
    const a = first + (u * (Math.PI - 2 * first)) / Math.PI;
    const inner = [Math.cos(a) * rx * 0.99, Math.sin(a) * rz * 0.99];
    const c = Math.abs(Math.cos(u)) < 1e-9 ? 0 : Math.sign(Math.cos(u)) * Math.abs(Math.cos(u)) ** 0.85;
    const start = Math.sin(first) * rz * 0.99;
    const outer = [c * Math.cos(first) * rx * 0.99, start + (rz + 0.5 * k.brim - start) * Math.sin(u) ** 0.85];
    const reach = (outer[1] - inner[1]) / (0.5 * k.brim); // 0 junto da copa, 1 na ponta
    const drop = 0.05 * reach + 0.17 * k.curve * c * c * Math.min(1, reach * 1.8);
    // na foto: ponta -> canto da aba -> base da copa
    const d = c < 0 ? 'L' : 'R';
    // a foto de trás pega o tecido da base da copa
    const rim = brims ? brims[d].at(Math.abs(c)) : along([p.brimBase, p['crown' + d], p['crown' + d]], [0, 0.94, 1], Math.abs(c));
    // a curva da aba na foto muda o contorno dela no 3D
    const off = brims ? bend(brims[d])(Math.abs(c)) : [0, 0];
    const [x, z] = mix(inner, [outer[0] + off[0] / unit, outer[1] + off[1] / unit], t);
    return { pos: [x, y + 0.015 - t * drop, z], photo: mix(photoAt(0, Math.cos(a)), rim, t) };
  });
  const thick = 0.022;
  const top = [0, 0.5, 1].map((t) => brimAt(t, 0)), under = [0, 0.5, 1].map((t) => brimAt(t, -thick));
  for (let i = 0; i < steps.length - 1; i++) {
    for (let r = 0; r < 2; r++) {
      quad(tris, top[r][i], top[r][i + 1], top[r + 1][i + 1], top[r + 1][i], [0, -9, rz]);
      quad(tris, under[r][i], under[r][i + 1], under[r + 1][i + 1], under[r + 1][i], [0, 9, rz], true);
    }
    quad(tris, top[2][i], top[2][i + 1], under[2][i + 1], under[2][i], [0, 0, 0]);
  }
  return toMesh(tris, imageW, imageH);
}
