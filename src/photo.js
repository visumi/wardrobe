// Da foto escolhida até o que o molde precisa: pontos e textura de frente e costas.
import { initialPoints, mirrorShape, trace } from './points.js';
import { cutOut } from './texture.js';

async function readImage(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const scale = Math.min(1, 768 / Math.max(img.width, img.height));
  const canvas = new OffscreenCanvas(Math.round(img.width * scale), Math.round(img.height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(img, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

// o recorte segue as curvas: cada linha do contorno vira os pontos amostrados dela
export function cutShot(shot, spec, wholePhoto) {
  const drawn = {};
  const outline = spec.outline.map((names) => names.slice(1).flatMap((b, i) =>
    trace(shot, spec, names[i], b).line.map((at, j) => {
      const key = `${names[i]}>${b}:${j}`;
      drawn[key] = at;
      return key;
    })));
  return { ...shot, cut: cutOut(shot.image, { ...shot.points, ...drawn }, outline, wholePhoto) };
}

// `opposite` = a foto do outro lado: se os pontos dela já foram ajustados, a nova começa com eles
function makeShot(image, spec, wholePhoto, opposite) {
  const initial = initialPoints(spec, image.width, image.height);
  const shot = { image, points: initial, initial, path: {}, handles: {} };
  if (opposite && (opposite.points !== opposite.initial || Object.keys(opposite.handles).length)) {
    const copied = mirrorShape(opposite, opposite.image, image, spec);
    Object.assign(shot, copied, { points: { ...initial, ...copied.points } }); // o boné de costas não tem os pontos da aba
  }
  return cutShot(shot, spec, wholePhoto);
}

export async function preparePhoto(file, spec, wholePhoto, opposite) {
  const url = URL.createObjectURL(file);
  try {
    return makeShot(await readImage(url), spec, wholePhoto, opposite);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Gira 90° no sentido horário. Os pontos voltam ao começo: os de antes marcavam a peça deitada.
export function rotatePhoto({ image }, spec, wholePhoto, opposite) {
  const source = new OffscreenCanvas(image.width, image.height);
  source.getContext('2d').putImageData(image, 0, 0);
  const context = new OffscreenCanvas(image.height, image.width).getContext('2d', { willReadFrequently: true });
  context.translate(image.height, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(source, 0, 0);
  return makeShot(context.getImageData(0, 0, image.height, image.width), spec, wholePhoto, opposite);
}
