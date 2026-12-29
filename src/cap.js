// Molde low-poly de boné visto de frente: copa, botão e aba. Função pura.
import { along, dist, mix, quad, toMesh, tube } from './mesh.js';

const SIDES = 12;

export function buildCap(p, k, imageW, imageH) {
  const measured = (p.brimBase[1] - p.top[1]) / (dist(p.crownL, p.crownR) || 1);
  const height = Math.min(0.9, Math.max(0.35, measured)) * k.height;
  const rx = 0.5 * k.width, rz = 0.57 * k.width;

  // ponto da foto para a altura t (0 = base, 1 = topo) e o ângulo do vértice
  const photoAt = (t, c) => {
    const side = c < 0 ? 'L' : 'R';
    const edge = along([p['crown' + side], p['dome' + side], p.top], [0, 0.6, 1], t);
    return mix(mix(p.brimBase, p.top, t), edge, Math.abs(c));
  };
  const domeRing = (t, r) => Array.from({ length: SIDES }, (_, j) => {
    const a = (j * 2 * Math.PI) / SIDES;
    return { pos: [Math.cos(a) * rx * r, height * t, Math.sin(a) * rz * r], photo: photoAt(t, Math.cos(a)) };
  });
  const tris = [];
  tube(tris, [domeRing(0, 1), domeRing(0.34, 1), domeRing(0.63, 0.85), domeRing(0.86, 0.55), domeRing(0.97, 0.24), domeRing(1, 0.06)]);
  const button = (r, y) => domeRing(1, r).map((v) => ({ pos: [v.pos[0], y, v.pos[2]], photo: p.top }));
  tube(tris, [button(0.1, height * 0.985), button(0.09, height + 0.035), button(0.001, height + 0.045)]);

  // aba: contorno arredondado que nasce e termina encostado na copa
  const first = 0.2; // ângulo da copa onde a aba começa
  const steps = Array.from({ length: 11 }, (_, i) => (i * Math.PI) / 10);
  const brimAt = (t, y) => steps.map((u) => {
    const a = first + (u * (Math.PI - 2 * first)) / Math.PI;
    const inner = [Math.cos(a) * rx * 0.99, Math.sin(a) * rz * 0.99];
    const c = Math.abs(Math.cos(u)) < 1e-9 ? 0 : Math.sign(Math.cos(u)) * Math.abs(Math.cos(u)) ** 0.85;
    const start = Math.sin(first) * rz * 0.99;
    const outer = [c * Math.cos(first) * rx * 0.99, start + (rz + 0.5 * k.brim - start) * Math.sin(u) ** 0.85];
    const reach = (outer[1] - inner[1]) / (0.5 * k.brim); // 0 junto da copa, 1 na ponta
    const drop = 0.05 * reach + 0.17 * k.curve * c * c * Math.min(1, reach * 1.8);
    // na foto: ponta -> canto da aba -> base da copa
    const side = c < 0 ? 'L' : 'R';
    // a foto de trás não tem pontos da aba: ela pega o tecido da base da copa
    const rim = along([p.brimTip ?? p.brimBase, p['brim' + side] ?? p['crown' + side], photoAt(0, Math.sign(c))], [0, 0.94, 1], Math.abs(c));
    const [x, z] = mix(inner, outer, t);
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
