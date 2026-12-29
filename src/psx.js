import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const vertexShader = `
uniform vec2 grid;
varying vec2 vUv;
varying float vW;
varying float vLight;
void main() {
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  clip.xy = floor(clip.xy / clip.w * grid + 0.5) / grid * clip.w; // tremor de vértice
  vec3 n = normalize(normalMatrix * normal);
  vLight = 0.62 + 0.45 * max(dot(n, normalize(vec3(0.3, 0.5, 0.8))), 0.0); // luz por vértice
  vUv = uv * clip.w; // textura afim, sem correção de perspectiva
  vW = clip.w;
  gl_Position = clip;
}`;

const fragmentShader = `
uniform sampler2D map;
varying vec2 vUv;
varying float vW;
varying float vLight;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
void main() {
  vec3 color = texture2D(map, vUv / vW).rgb * (gl_FrontFacing ? vLight : 0.3); // avesso escuro
  float dither = bayer2(0.5 * gl_FragCoord.xy) * 0.25 + bayer2(gl_FragCoord.xy);
  gl_FragColor = vec4(floor(color * 31.0 + dither) / 31.0, 1.0); // 15 bits
}`;

// Vira os triângulos cujo sentido não combina com a normal, para o avesso ser reconhecido.
export function orient({ positions: p, normals: n, uvs }) {
  const out = { positions: [], normals: [], uvs: [] };
  for (let t = 0; t < p.length; t += 9) {
    const e = (k, c) => p[t + k * 3 + c] - p[t + c];
    const face = [0, 1, 2].map((c) => e(1, (c + 1) % 3) * e(2, (c + 2) % 3) - e(1, (c + 2) % 3) * e(2, (c + 1) % 3));
    const side = [0, 1, 2].reduce((s, c) => s + face[c] * (n[t + c] + n[t + 3 + c] + n[t + 6 + c]), 0);
    for (const k of side < 0 ? [0, 2, 1] : [0, 1, 2]) {
      const v = t / 3 + k;
      out.positions.push(...p.slice(v * 3, v * 3 + 3));
      out.normals.push(...n.slice(v * 3, v * 3 + 3));
      out.uvs.push(...uvs.slice(v * 2, v * 2 + 2));
    }
  }
  return out;
}

export function createViewer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x1b1b22);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  const controls = new OrbitControls(camera, canvas);
  let size = new THREE.Vector3(1, 1, 1);

  const grid = { value: new THREE.Vector2(160, 120) };
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, side: THREE.DoubleSide, uniforms: { map: { value: null }, grid },
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  const settings = { lines: 240, jitter: 1 };

  // distância em que a peça cabe inteira em qualquer ângulo
  function fit(aspect) {
    const side = Math.hypot(size.x, size.z);
    return Math.max(size.y, side / aspect) * 0.54 / Math.tan((16 * Math.PI) / 180) + side / 2;
  }
  function place(cam, degrees, tilt, r) {
    const a = (degrees * Math.PI) / 180;
    cam.position.set(Math.sin(a) * Math.cos(tilt) * r, Math.sin(tilt) * r, Math.cos(a) * Math.cos(tilt) * r);
  }
  function snapTo(w, h) {
    const j = settings.jitter || 0.001;
    grid.value.set(w / 2 / j, h / 2 / j);
  }

  renderer.setAnimationLoop(() => {
    const aspect = canvas.clientWidth / canvas.clientHeight || 1;
    const h = settings.lines, w = Math.round(h * aspect);
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    snapTo(w, h);
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    settings,
    dispose() {
      renderer.setAnimationLoop(null);
      controls.dispose();
      mesh.geometry.dispose();
      material.uniforms.map.value?.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // o navegador limita quantos contextos WebGL ficam vivos
    },
    hide() { mesh.visible = false; },
    setMesh(data) {
      const { positions, normals, uvs } = orient(data);
      mesh.geometry.dispose();
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.computeBoundingBox();
      geometry.boundingBox.getCenter(mesh.position).negate();
      size = geometry.boundingBox.getSize(new THREE.Vector3());
      mesh.geometry = geometry;
      mesh.visible = true;
    },
    setTexture({ data, width, height }) {
      const { map } = material.uniforms;
      map.value?.dispose();
      map.value = new THREE.DataTexture(new Uint8Array(data.buffer), width, height);
      map.value.needsUpdate = true; // NearestFilter e sem flipY são o padrão do DataTexture
    },
    // 0 = frente, 90 = lado, 180 = costas; tilt = câmera acima da peça, em radianos
    view(degrees, tilt = 0) {
      const r = fit(canvas.clientWidth / canvas.clientHeight || 1);
      controls.minDistance = r * 0.2;
      controls.maxDistance = r * 2;
      controls.target.set(0, 0, 0);
      place(camera, degrees, tilt, r);
    },
    // Uma volta completa em quadros RGBA quadrados de fundo transparente, sem mexer na tela.
    spin(count, start = 0, tilt = 0) {
      const n = settings.lines, target = new THREE.WebGLRenderTarget(n, n);
      const orbit = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
      const flipped = new Uint8Array(n * n * 4);
      snapTo(n, n);
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(target);
      const frames = Array.from({ length: count }, (_, i) => {
        place(orbit, start + (i * 360) / count, tilt, fit(1));
        orbit.lookAt(0, 0, 0);
        renderer.render(scene, orbit);
        renderer.readRenderTargetPixels(target, 0, 0, n, n, flipped);
        const frame = new Uint8Array(flipped.length); // o WebGL entrega de baixo para cima
        for (let y = 0; y < n; y++) frame.set(flipped.subarray(y * n * 4, (y + 1) * n * 4), (n - 1 - y) * n * 4);
        return frame;
      });
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(1);
      target.dispose();
      return frames;
    },
  };
}
