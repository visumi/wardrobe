// Da foto escolhida até o que o molde precisa: pontos e textura de frente e costas.
import { initialPoints } from './points.js';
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

function makeShot(image, spec, wholePhoto) {
  const points = initialPoints(spec, image.width, image.height);
  return { image, points, initial: points, path: {}, handles: {}, cut: cutOut(image, points, spec.outline, wholePhoto) };
}

export async function preparePhoto(file, spec, wholePhoto) {
  const url = URL.createObjectURL(file);
  try {
    return makeShot(await readImage(url), spec, wholePhoto);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Gira 90° no sentido horário. Os pontos voltam ao começo: os de antes marcavam a peça deitada.
export function rotatePhoto({ image }, spec, wholePhoto) {
  const source = new OffscreenCanvas(image.width, image.height);
  source.getContext('2d').putImageData(image, 0, 0);
  const context = new OffscreenCanvas(image.height, image.width).getContext('2d', { willReadFrequently: true });
  context.translate(image.height, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(source, 0, 0);
  return makeShot(context.getImageData(0, 0, image.height, image.width), spec, wholePhoto);
}
