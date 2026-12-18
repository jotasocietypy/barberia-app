import type { ApiClient } from '@/data';

/** Sube las imágenes elegidas (ignora lo que no sea imagen) y devuelve sus ids. */
export async function uploadImages(api: ApiClient, files: File[]): Promise<string[]> {
  const ids: string[] = [];
  for (const f of files) {
    if (!/^image\//.test(f.type)) continue;
    try {
      ids.push(await api.uploadImage(f));
    } catch {
      /* una foto que no se pudo subir se omite */
    }
  }
  return ids;
}
