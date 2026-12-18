'use client';

import { useEffect, type RefObject } from 'react';
import { BLOB_PARALLAX } from './landing-data';

/** La animación de entrada (tinta) se muestra solo la primera vez que se abre la portada. */
let introPlayed = false;

/** Tope de espera de tipografías y fotos antes de arrancar la entrada (ms). */
const START_TIMEOUT_MS = 500;

const reducedMotion = () =>matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Movimiento de la portada: animación de entrada, fotos que siguen al puntero
 * y botón "magnético". Todo se limpia al desmontar. Respeta `prefers-reduced-motion` y `pointer: fine`.
 * `ready` = ya están dibujados el título y las fotos.
 */
export function useLandingMotion(rootRef: RefObject<HTMLElement | null>, ready: boolean) {
  useEffect(() => {
    const root = rootRef.current;
    if (!ready || !root) return;
    const goWrap = root.querySelector<HTMLElement>('#lGoW');
    const go = root.querySelector<HTMLElement>('#lGo');
    const ink = root.querySelector<HTMLElement>('.lInk');
    const blobs = [...root.querySelectorAll<HTMLElement>('.lbw')];
    const reduced = reducedMotion();
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const timers: ReturnType<typeof setTimeout>[] = [];
    let raf = 0;
    let rect: { cx: number; cy: number; w: number; h: number } | null = null;
    const mouse = { x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2, last: 0 };
    const btn = { x: 0, y: 0, tx: 0, ty: 0 };

    /* ───── Entrada ───── */
    // La entrada espera a que tipografías y fotos estén listas (con tope de tiempo), y a dos cuadros más:
    // así no compite con el montaje de React ni con la decodificación de las fotos, que trababan los primeros cuadros.
    // Mientras tanto el contenido sigue invisible (el CSS lo muestra recién con `.go`/`.intro`).
    let cancelled = false;
    const assetsReady = Promise.race([
      Promise.all([
        document.fonts?.ready,
        ...[...root.querySelectorAll('img')].map((img) => img.decode().catch(() => undefined)),
      ]),
      new Promise((resolve) => timers.push(setTimeout(resolve, START_TIMEOUT_MS))),
    ]);
    assetsReady.then(() => {
      raf = requestAnimationFrame(() => {
        raf = requestAnimationFrame(() => {
          if (cancelled) return;
          startIntro();
          if (!reduced) raf = requestAnimationFrame(tick);
        });
      });
    });

    const startIntro = () => {
      root.classList.remove('go', 'intro');
      void root.offsetWidth;
      const firstLib = ink?.querySelector('.lib');
      if (!introPlayed && !reduced && ink && firstLib) {
        ink.classList.remove('out');
        root.classList.add('intro');
        let handedOff = false;
        const handoff = () => {
          if (handedOff) return;
          handedOff = true;
          introPlayed = true;
          root.classList.add('go');
          ink.classList.add('out');
          timers.push(
            setTimeout(() => {
              root.classList.remove('intro');
              ink.classList.remove('out');
            }, 450),
          );
        };
        const onStart = () => timers.push(setTimeout(handoff, 680));
        firstLib.addEventListener('animationstart', onStart, { once: true });
        timers.push(setTimeout(handoff, 1600));
      } else {
        root.classList.add('go');
      }
    };

    /* ───── Movimiento ───── */
    const measure = () => {
      if (!goWrap) return;
      const r = goWrap.getBoundingClientRect();
      rect = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      mouse.tx = e.clientX;
      mouse.ty = e.clientY;
      mouse.last = performance.now();
    };
    const tick = (t: number) => {
      if (!mouse.last || t - mouse.last > 2500) {
        const s = t / 1000;
        mouse.tx = innerWidth * (0.5 + 0.3 * Math.sin(s * 0.4));
        mouse.ty = innerHeight * (0.5 + 0.26 * Math.sin(s * 0.63 + 1));
      }
      mouse.x += (mouse.tx - mouse.x) * 0.07;
      mouse.y += (mouse.ty - mouse.y) * 0.07;
      const nx = mouse.x / innerWidth - 0.5;
      const ny = mouse.y / innerHeight - 0.5;
      blobs.forEach((b, i) => {
        b.style.transform = `translate3d(${(nx * BLOB_PARALLAX[i]).toFixed(1)}px,${(ny * BLOB_PARALLAX[i]).toFixed(1)}px,0)`;
      });
      btn.tx = 0;
      btn.ty = 0;
      if (rect && fine.matches && mouse.last && t - mouse.last < 2500) {
        const dx = mouse.tx - rect.cx;
        const dy = mouse.ty - rect.cy;
        const radius = Math.max(rect.w, 160);
        if (Math.hypot(dx, dy) < radius) {
          btn.tx = dx * 0.28;
          btn.ty = dy * 0.38;
        }
      }
      btn.x += (btn.tx - btn.x) * 0.16;
      btn.y += (btn.ty - btn.y) * 0.16;
      if (go) go.style.transform = `translate3d(${btn.x.toFixed(1)}px,${btn.y.toFixed(1)}px,0)`;
      raf = requestAnimationFrame(tick);
    };

    const measureRaf = requestAnimationFrame(measure);
    addEventListener('resize', measure, { passive: true });
    addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(measureRaf);
      removeEventListener('resize', measure);
      removeEventListener('pointermove', onPointerMove);
    };
  }, [rootRef, ready]);
}
