/**
 * Barrido circular del botón "¡Reservar ya!": una mancha del color principal crece desde el botón,
 * se navega bajo ella y se desvanece. Vive en `document.body` (no en la portada) para que siga
 * visible aunque la portada se desmonte al navegar.
 */
export function playWipe(origin: DOMRect, navigate: () => void): void {
  if (document.getElementById('lWipe')) return;
  const cx = origin.left + origin.width / 2;
  const cy = origin.top + origin.height / 2;
  const radius = Math.ceil(Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy))) + 4;
  const wipe = document.createElement('div');
  wipe.className = 'lWipe';
  wipe.id = 'lWipe';
  wipe.setAttribute('aria-hidden', 'true');
  wipe.style.cssText = `left:${cx}px;top:${cy}px;width:${radius * 2}px;height:${radius * 2}px`;
  document.body.appendChild(wipe);
  void wipe.offsetWidth;
  wipe.classList.add('on');
  setTimeout(() => {
    navigate();
    requestAnimationFrame(() => wipe.classList.add('out'));
  }, 580);
  setTimeout(() => wipe.remove(), 1150);
}
