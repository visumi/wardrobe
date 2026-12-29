// Provador low-poly da página inicial. Medidas em metros; o espelho fica no plano z = 0.
import * as THREE from 'three';
import { orient } from './psx.js';
import { PIECES } from './pieces.js';
import garments from './provador.json';

const LINES = 320;
// falha da lâmpada: [início, fim, brilho] em segundos; três quedas por segundo é o limite seguro para fotossensíveis
const DIPS = [[0, 0.07, 0.25], [0.17, 0.34, 0.08], [0.62, 0.7, 0.5]];

const vertexShader = `
uniform vec2 grid;
uniform float power;
uniform vec3 tint;
attribute vec3 color;
varying vec2 vUv;
varying float vW;
varying vec3 vLight;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 p = world.xyz, n = normalize(mat3(modelMatrix) * normal);
  float glass = 1.0;
  if (p.z < 0.0) { p.z = -p.z; n.z = -n.z; glass = 0.8; } // sala do espelho: mesma luz, vidro mais escuro
  vec3 d = vec3(0.0, 2.7, 2.3) - p;
  float lamp = max(dot(n, normalize(d)), 0.0) * 1.5 / (1.0 + 0.45 * dot(d, d));
  float neon = 0.0;
  for (int i = 0; i < 6; i++) {
    vec3 tube = vec3(i < 3 ? -0.84 : 0.84, 0.5 + 0.95 * mod(float(i), 3.0), 0.12);
    vec3 t = tube - p;
    neon += (max(dot(n, normalize(t)), 0.0) * 0.7 + 0.3) / (1.0 + 3.5 * dot(t, t));
  }
  vec3 base = color * tint;
  vec3 warm = mix(vec3(1.0, 0.7, 0.26), vec3(1.0, 0.54, 0.14), clamp((power - 1.0) / 0.7, 0.0, 1.0)); // acima de 1 (hover), âmbar
  vLight = (base * (0.16 + lamp * vec3(1.0, 0.86, 0.6) * (0.3 + 0.7 * min(power, 1.0))) + (base * 0.9 + 0.035) * warm * neon * power) * glass;
  vec4 clip = projectionMatrix * viewMatrix * world;
  clip.xy = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w; // tremor de vértice
  vUv = uv * clip.w; // textura afim
  vW = clip.w;
  gl_Position = clip;
}`;

const fragmentShader = `
uniform sampler2D map;
uniform float inside;
uniform float glow;
uniform float power;
varying vec2 vUv;
varying float vW;
varying vec3 vLight;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
void main() {
  vec3 color = texture2D(map, vUv / vW).rgb * vLight * (gl_FrontFacing ? 1.0 : inside);
  vec3 tube = mix(vec3(1.0, 0.87, 0.5), vec3(1.0, 0.64, 0.22), clamp((power - 1.0) / 0.7, 0.0, 1.0)); // âmbar de lâmpada 2700 K
  color = mix(color, mix(vec3(0.13, 0.11, 0.07), tube, min(power, 1.0)), glow);
  float dither = bayer2(0.5 * gl_FragCoord.xy) * 0.25 + bayer2(gl_FragCoord.xy);
  gl_FragColor = vec4(floor(color * 31.0 + dither) / 31.0, 1.0); // 15 bits
}`;

const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

function mesher() {
  const out = { position: [], normal: [], uv: [], color: [] };
  // retalhado em células: a textura afim entorta em polígonos grandes, e a luz é por vértice
  function plane(origin, u, v, nu, nv, normal, color) {
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const at = (a, b) => add(add(origin, u, (i + a) / nu), v, (j + b) / nv);
        const c = typeof color === 'function' ? color(i, j) : color;
        if (!c) continue;
        for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
          out.position.push(...at(a, b));
          out.normal.push(...normal);
          out.uv.push(a, b);
          out.color.push(...c);
        }
      }
    }
  }
  function box([x, y, z], [w, h, d], color) {
    const X = [w, 0, 0], Y = [0, h, 0], Z = [0, 0, d], o = [x - w / 2, y - h / 2, z - d / 2];
    const cut = (s) => Math.max(1, Math.round(s / 0.4));
    plane(o, X, Y, cut(w), cut(h), [0, 0, -1], color);
    plane(add(o, Z), X, Y, cut(w), cut(h), [0, 0, 1], color);
    plane(o, Z, Y, cut(d), cut(h), [-1, 0, 0], color);
    plane(add(o, X), Z, Y, cut(d), cut(h), [1, 0, 0], color);
    plane(o, X, Z, cut(w), cut(d), [0, -1, 0], color);
    plane(add(o, Y), X, Z, cut(w), cut(d), [0, 1, 0], color);
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    for (const [name, list] of Object.entries(out)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'uv' ? 2 : 3));
    return g;
  }
  return { plane, box, geometry };
}

// azulejo: rejunte cinza claro, a grade da página
function tileTexture() {
  const n = 32, data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = (i / n) | 0, line = x === 0 || y === 0;
    const v = line ? 205 : 62 + ((x * 7 + y * 13) % 5) * 2 + (x === 1 || y === n - 1 ? 16 : 0);
    data.set([v, v, v, 255], i * 4);
  }
  return data;
}

const noise = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return v - Math.floor(v); };

// taco: quatro blocos de três ripas em direções alternadas, com fresta, veio e desgaste
const WOOD_SIZE = 48;
function parquetTexture() {
  const n = WOOD_SIZE, data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = i % n, y = (i / n) | 0, turned = (x >= 24) !== (y >= 24);
    const along = turned ? y : x, across = turned ? x : y; // ao longo e através da ripa
    const strip = ((across / 8) | 0) + (along >= 24 ? 10 : 0) + (turned ? 40 : 0);
    const gap = across % 8 === 0 || along % 24 === 0;
    const grain = 0.86 + 0.28 * noise(across, strip) * noise((along / 5) | 0, across);
    const v = gap ? 0.42 : (0.68 + 0.42 * noise(strip, 3)) * grain;
    const worn = gap ? 0 : 26 * noise(strip, 9); // verniz gasto puxa para o cinza
    data.set([126 * v + worn * 0.4, 90 * v + worn * 0.7, 62 * v + worn, 255], i * 4);
  }
  return data;
}

function dataTexture(data, size) {
  const t = new THREE.DataTexture(data, size, size);
  t.needsUpdate = true;
  return t;
}

const loadTexture = async (file) => {
  const t = await new THREE.TextureLoader().loadAsync(`provador/${file}`);
  t.flipY = false;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
};

function garmentGeometry(name, height) {
  const { points, w, h } = garments[name];
  const { positions, normals, uvs } = orient(PIECES[name].build(points, PIECES[name].defaults, w, h));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(positions.length).fill(1), 3));
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, s = height / (max.y - min.y);
  g.translate(-(min.x + max.x) / 2, -max.y, -(min.z + max.z) / 2); // pendurada pelo topo
  g.scale(s, s, s);
  return g;
}

// pano com ondas, mais soltas embaixo
function flagGeometry() {
  const g = new THREE.PlaneGeometry(1, 1.45, 10, 8);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const drop = 1 - uv.getY(i);
    position.setZ(i, 0.04 * Math.sin(position.getX(i) * 11 + drop) * (0.35 + drop));
    uv.setY(i, drop); // a textura não é invertida ao carregar
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(position.count * 3).fill(1.5), 3));
  return g;
}

// tapete redondo: base escura e tufos soltos, claros na ponta; a borda irregular vem dos próprios tufos
function rugGeometry() {
  const moss = [0.25, 0.29, 0.15], radius = 0.6, tufts = 2600, position = [], color = [];
  const base = (r, a) => {
    position.push(r * Math.cos(a), 0.01, r * Math.sin(a));
    color.push(...moss.map((v) => v * 0.6));
  };
  for (let i = 0; i < 24; i++) {
    base(0, 0);
    for (const k of [i, i + 1]) base(radius, (k / 24) * Math.PI * 2);
  }
  for (let i = 0; i < tufts; i++) {
    const r = radius * Math.sqrt(i / tufts), a = i * 2.39996; // ângulo áureo: espalha por igual
    const x = r * Math.cos(a), z = r * Math.sin(a), turn = noise(i, 1) * Math.PI, shade = 0.95 + 0.6 * noise(i, 2);
    const w = 0.022 * Math.cos(turn), d = 0.022 * Math.sin(turn);
    position.push(x - w, 0.01, z - d, x + w, 0.01, z + d, x + 0.06 * (noise(i, 3) - 0.5), 0.035 + 0.03 * noise(i, 4), z + 0.06 * (noise(i, 5) - 0.5));
    for (const k of [0.6, 0.6, 1.3]) color.push(...moss.map((v) => v * shade * k));
  }
  const g = new THREE.BufferGeometry(), count = position.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0, 1, 0]).flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(count * 2).fill(0), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

const METAL = [0.75, 0.78, 0.8], WOOD = [0.62, 0.36, 0.2], CLOTH = [0.78, 0.17, 0.1];

function buildShell() {
  const floor = mesher(), tiles = mesher(), solids = mesher(), tubes = mesher();
  const aged = (i, j) => new Array(3).fill(1.35 + 0.6 * noise(i, j + 50)); // manchas de uso, para o desenho não se repetir
  const wall = [1.25, 1.28, 1.3];
  floor.plane([-2.4, 0, 0], [4.8, 0, 0], [0, 0, 6], 12, 15, [0, 1, 0], aged);
  tiles.plane([-2.4, 0, 0], [0, 0, 6], [0, 2.8, 0], 15, 7, [1, 0, 0], wall);
  tiles.plane([2.4, 0, 0], [0, 0, 6], [0, 2.8, 0], 15, 7, [-1, 0, 0], wall);
  tiles.plane([-2.4, 0, 6], [4.8, 0, 0], [0, 2.8, 0], 12, 7, [0, 0, -1], wall);
  // parede do fundo com o vão do espelho (0,8 m para cada lado, de 0,4 a 2,4 m)
  tiles.plane([-2.4, 0, 0], [4.8, 0, 0], [0, 2.8, 0], 12, 7, [0, 0, 1], (i, j) => (i > 3 && i < 8 && j > 0 && j < 6 ? null : wall));
  solids.plane([-2.4, 2.8, 0], [4.8, 0, 0], [0, 0, 6], 12, 15, [0, -1, 0], [0.3, 0.3, 0.32]);

  // arara
  solids.box([-1.6, 1.95, 1.6], [0.04, 0.04, 2.3], METAL);
  for (const z of [0.5, 2.7]) {
    solids.box([-1.6, 0.98, z], [0.05, 1.95, 0.05], METAL);
    solids.box([-1.6, 0.03, z], [0.6, 0.06, 0.06], METAL);
  }
  // banco
  solids.box([1.4, 0.48, 1.5], [0.62, 0.07, 0.42], WOOD);
  for (const x of [1.15, 1.65]) for (const z of [1.35, 1.65]) solids.box([x, 0.23, z], [0.05, 0.46, 0.05], WOOD);
  // cortina: pregas em ziguezague, de lado e no fundo (essa só aparece no espelho)
  const drape = (from, dir, fold, length) => {
    const n = 14;
    const at = (i) => add(add(from, dir, (i / n) * length), fold, i % 2 ? 0.13 : 0);
    for (let i = 0; i < n; i++) {
      const a = at(i), u = add(at(i + 1), a, -1);
      let normal = [-u[2], 0, u[0]];
      if (normal[0] * fold[0] + normal[2] * fold[2] < 0) normal = normal.map((v) => -v);
      const size = Math.hypot(...normal);
      solids.plane(a, u, [0, 2.25, 0], 1, 5, normal.map((v) => v / size), i % 2 ? CLOTH : CLOTH.map((v) => v * 0.8));
    }
  };
  drape([2.12, 0.08, 0.35], [0, 0, 1], [-1, 0, 0], 2.1);
  drape([-1.1, 0.08, 5.8], [1, 0, 0], [0, 0, -1], 2.2);
  solids.box([2.05, 2.37, 1.4], [0.04, 0.04, 2.4], METAL);

  solids.box([1.5, 2.4, 0.09], [1.14, 0.045, 0.045], WOOD); // varão da bandeira

  // neon em volta do espelho
  for (const x of [-0.84, 0.84]) tubes.box([x, 1.4, 0.07], [0.05, 2.13, 0.05], [1, 1, 1]);
  for (const y of [0.36, 2.44]) tubes.box([0, y, 0.07], [1.68, 0.05, 0.05], [1, 1, 1]);
  return { floor: floor.geometry(), tiles: tiles.geometry(), solids: solids.geometry(), tubes: tubes.geometry() };
}

export async function createRoom(canvas, { still }) {
  const names = ['tee', 'shirt', 'cap'];
  const maps = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await loadTexture(`${n}.png`)])));
  const flagMap = await loadTexture('bandeira.svg');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000);

  const grid = { value: new THREE.Vector2() }, power = { value: 0 };
  const white = dataTexture(new Uint8Array([255, 255, 255, 255]), 1);
  const material = (map, { inside = 1, glow = 0, tint = [1, 1, 1] } = {}) => new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side: THREE.DoubleSide,
    uniforms: { map: { value: map }, inside: { value: inside }, glow: { value: glow }, tint: { value: new THREE.Vector3(...tint) }, grid, power },
  });

  const room = new THREE.Group(), shell = buildShell();
  room.add(
    new THREE.Mesh(shell.floor, material(dataTexture(parquetTexture(), WOOD_SIZE))),
    new THREE.Mesh(shell.tiles, material(dataTexture(tileTexture(), 32))),
    new THREE.Mesh(shell.solids, material(white)),
    new THREE.Mesh(shell.tubes, material(white, { glow: 1 })),
  );
  const geometries = { tee: garmentGeometry('tee', 0.74), shirt: garmentGeometry('shirt', 0.78), cap: garmentGeometry('cap', 0.2) };
  const hang = (name, at, turn, tint) => {
    const mesh = new THREE.Mesh(geometries[name], material(maps[name], { inside: 0.35, tint }));
    mesh.position.set(...at);
    mesh.rotation.y = turn;
    room.add(mesh);
  };
  hang('shirt', [-1.6, 1.86, 2.35], 0.35, [1.25, 1.25, 1.25]);
  hang('tee', [-1.6, 1.86, 1.9], 0.2, [1.9, 1.9, 1.9]);
  hang('shirt', [-1.6, 1.86, 1.4], 0.45, [0.75, 1.3, 2.6]);
  hang('tee', [-1.6, 1.86, 0.95], 0.25, [2.8, 2.4, 1.7]);
  hang('cap', [1.4, 0.72, 1.5], -0.5, [2, 2, 2]);

  const flag = new THREE.Mesh(flagGeometry(), material(flagMap));
  flag.position.set(1.5, 1.67, 0.09);
  room.add(flag);

  const rug = new THREE.Mesh(rugGeometry(), material(white));
  rug.name = 'rug';
  rug.position.z = 1.13; // só a metade de trás entra no quadro
  room.add(rug);

  // espelho de PS1: a sala inteira de novo, invertida, atrás do vão da parede
  const mirrored = room.clone();
  mirrored.scale.z = -1;
  // de propósito fora do lugar real: o vão só reflete o chão além de z = 1,8, e o tapete deve aparecer inteiro
  mirrored.getObjectByName('rug').position.z = 2.75;
  const scene = new THREE.Scene();
  scene.add(room, mirrored);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 30);
  const look = { x: 0, y: 0 }, aim = { x: 0, y: 0 };
  let clock = 0, last = 0, frame = 0, charged = false, entering = null;
  let level = 0, burst = Infinity, timer = 0;

  function tubePower() {
    if (still) return 1;
    if (clock < 0.45) return clock > 0.3 && clock < 0.36 ? 0.8 : 0; // uma falhada antes de acender
    return 1 - Math.exp(-(clock - 0.45) * 5);
  }

  function resize() {
    const aspect = canvas.clientWidth / canvas.clientHeight || 1;
    renderer.setSize(Math.round(LINES * aspect), LINES, false);
    grid.value.set((LINES * aspect) / 2, LINES / 2);
    camera.aspect = aspect;
    // em tela estreita abre o ângulo, para a moldura do espelho caber inteira
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(21)) * Math.max(1, 0.583 / aspect)));
    camera.updateProjectionMatrix();
    wake();
  }

  function draw(now) {
    frame = 0;
    const elapsed = last ? (now - last) / 1000 : 0.016, dt = Math.min(0.05, elapsed); // dt limitado só para suavizar
    last = now;
    clock += dt;
    const ease = 1 - Math.exp(-dt * 6);
    look.x += (aim.x - look.x) * ease;
    look.y += (aim.y - look.y) * ease;
    const target = tubePower() * (charged ? 1.7 : 1);
    level += (target - level) * (clock < 0.6 ? 1 : ease * (target < level ? 0.5 : 1.6)); // apaga mais devagar do que acende
    if (still) level = target;
    burst += elapsed;
    power.value = level * (DIPS.find(([from, to]) => burst >= from && burst < to)?.[2] ?? 1);

    let z = 4.7;
    if (entering) {
      entering.t = Math.min(1, entering.t + elapsed / 0.75);
      z = 4.7 - 5.5 * entering.t ** 3;
      power.value = 1.7 + entering.t * 2;
    }
    camera.position.set(look.x * 0.42 * (z > 0 ? 1 : 0), 1.45 - look.y * 0.16, z);
    camera.lookAt(0, 1.36, z - 4.7);
    renderer.render(scene, camera);

    if (entering?.t === 1) return entering.done();
    const busy = entering || clock < 2 || burst < 1
      || Math.abs(aim.x - look.x) > 0.001 || Math.abs(aim.y - look.y) > 0.001 || Math.abs(target - level) > 0.005;
    if (busy && !still) wake();
    else last = 0; // nada se mexe: para de desenhar até alguém interagir
  }
  function wake() { frame ||= requestAnimationFrame(draw); }

  function onMove(e) {
    if (still) return;
    aim.x = (e.clientX / innerWidth) * 2 - 1;
    aim.y = (e.clientY / innerHeight) * 2 - 1;
    wake();
  }
  function flicker() {
    timer = setTimeout(() => { burst = 0; wake(); flicker(); }, 2500 + Math.random() * 4500);
  }
  if (!still) flicker();
  addEventListener('pointermove', onMove, { passive: true });
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();

  return {
    charge(on) { charged = on; wake(); },
    enter: () => new Promise((done) => {
      if (still) return done();
      entering = { t: 0, done };
      wake();
    }),
    dispose() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      frame = -1; // impede um novo quadro depois de solto
      removeEventListener('pointermove', onMove);
      watcher.disconnect();
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.uniforms.map.value.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
