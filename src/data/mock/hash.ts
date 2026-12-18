/** Código del enlace del turno (alfabeto de la maqueta, sin caracteres confusos). */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const makeCode = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => ALPHABET[b % ALPHABET.length]).join('');

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** SHA-256 en JS puro, solo para contextos sin `crypto.subtle` (p. ej. http en la red local). */
function sha256Fallback(data: Uint8Array): Uint8Array {
  const K = new Uint32Array(64);
  let n = 2;
  for (let i = 0; i < 64; n++) {
    let prime = true;
    for (let j = 2; j * j <= n; j++) if (n % j === 0) prime = false;
    if (prime) K[i++] = (Math.cbrt(n) % 1) * 2 ** 32;
  }
  const H = new Uint32Array(8);
  let p = 2;
  for (let i = 0; i < 8; p++) {
    let prime = true;
    for (let j = 2; j * j <= p; j++) if (p % j === 0) prime = false;
    if (prime) H[i++] = (Math.sqrt(p) % 1) * 2 ** 32;
  }
  const len = data.length;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((len * 8) / 2 ** 32));
  view.setUint32(padded.length - 4, (len * 8) >>> 0);
  const w = new Uint32Array(64);
  const rotr = (x: number, r: number) => (x >>> r) | (x << (32 - r));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  H.forEach((v, i) => ov.setUint32(i * 4, v));
  return out;
}

/** Hash SHA-256 (hex) del código. En la base solo se guarda esto, nunca el código. */
export async function hashCode(code: string): Promise<string> {
  const data = new TextEncoder().encode(code);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
  }
  return hex(sha256Fallback(data));
}
