/** Precio en guaraníes: "Gs. 50.000". */
export const money = (n: number): string => 'Gs. ' + Math.round(n).toLocaleString('es-PY');

/** Enlace de WhatsApp con mensaje. `num` puede traer espacios o +. */
export const whatsappLink = (num: string, message: string): string =>
  'https://wa.me/' + num.replace(/\D/g, '') + '?text=' + encodeURIComponent(message);

export const isValidEmail = (v: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

/** Luminancia relativa de un color #rrggbb (para elegir texto claro u oscuro sobre él). */
export const luminance = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255]
    .map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    })
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
};
