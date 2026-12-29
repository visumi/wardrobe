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

export async function preparePhoto(file, spec, wholePhoto) {
  const url = URL.createObjectURL(file);
  try {
    const image = await readImage(url);
    const points = initialPoints(spec, image.width, image.height);
    return { image, points, initial: points, cut: cutOut(image, points, spec.outline, wholePhoto) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
