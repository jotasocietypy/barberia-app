import { ApiError } from '../../core/types';
import { now } from './clock';
import { getState, persistImages } from './store';
import { uid } from './util';

const MAX_SIDE = 900;
const QUALITY = 0.8;

/** Achica la foto (lado mayor 900 px, JPEG calidad .8) y la devuelve como data URL; null si no es una imagen. */
const shrink = (file: File): Promise<string | null> =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * k);
        canvas.height = Math.round(img.height * k);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', QUALITY));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });

export async function uploadImage(file: File): Promise<string> {
  if (typeof document === 'undefined') throw new ApiError('invalid', 'Subir fotos solo funciona en el navegador.');
  if (!/^image\//.test(file.type)) throw new ApiError('invalid', 'El archivo tiene que ser una imagen.');
  const url = await shrink(file);
  if (!url) throw new ApiError('invalid', 'No pudimos leer esa imagen.');
  const images = getState().images;
  const id = uid('u', now());
  images[id] = url;
  if (!persistImages(images)) {
    delete images[id];
    throw new ApiError('storage_full', 'No hay lugar para más fotos en este navegador. Probá quitando alguna.');
  }
  return id;
}

export function imageSrc(photoId: string | undefined): string {
  if (!photoId) return '';
  if (photoId.startsWith('b:')) return `/img/${photoId.slice(2)}.jpg`;
  return getState().images[photoId] ?? '';
}
