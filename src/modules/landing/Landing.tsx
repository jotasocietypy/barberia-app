'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRightIcon } from '@/modules/shared/icons';
import { useApi, useSite } from '@/modules/shared/AppProviders';
import { formatMinutes } from '@/lib/dates';
import { LandingInk } from './LandingInk';
import { LandingMarquee } from './LandingMarquee';
import { LandingTitle } from './LandingTitle';
import { PHOTO_DELAYS, cssVars } from './landing-data';
import { playWipe } from './wipe';
import { useLandingMotion } from './useLandingMotion';

const FALLBACK_PHOTO = '/img/corte.jpg';
const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Portada animada de bienvenida con el botón "¡Reservar ya!". */
export function Landing() {
  const api = useApi();
  const router = useRouter();
  const { site } = useSite();
  const rootRef = useRef<HTMLElement>(null);
  const goRef = useRef<HTMLAnchorElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);

  // Mientras la portada está en pantalla se oculta el encabezado (`body.isL`).
  useEffect(() => {
    document.body.classList.add('isL');
    return () => document.body.classList.remove('isL');
  }, []);

  useLandingMotion(rootRef, !!site);

  // El relleno del botón nace en el borde por donde entra el puntero.
  const moveFill = (e: PointerEvent) => {
    const go = goRef.current;
    const fill = fillRef.current;
    if (!go || !fill) return;
    const r = go.getBoundingClientRect();
    fill.style.left = `${e.clientX - r.left}px`;
    fill.style.top = `${e.clientY - r.top}px`;
  };

  const name = site?.business.name.trim() || 'Barbería';
  const today = site?.weekHours[new Date().getDay()];
  const info = site
    ? [site.business.address.trim(), today?.on ? `Hoy de ${formatMinutes(today.open)} a ${formatMinutes(today.close)}` : 'Hoy cerrado'].filter(Boolean).join(' · ')
    : '';

  return (
    <section id="vInicio" ref={rootRef} data-l={site?.config.landingMode === 'light' ? 'day' : 'night'}>
      {site && (
        <>
          <LandingMarquee serviceNames={site.services.map((s) => s.name)} shopName={name} />
          {PHOTO_DELAYS.map((delay, i) => (
            <div key={i} className={`lbw b${i + 1}`} style={cssVars({ '--d': delay })} hidden={!site.config.coverEnabled} aria-hidden="true">
              <div className="lb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={api.imageSrc(site.config.coverPhotoIds[i]) || FALLBACK_PHOTO} alt="" decoding="async" />
              </div>
            </div>
          ))}
          <div className="lVig" aria-hidden="true" />
          <div className="lMain">
            <p className="lKick lUp" style={cssVars({ '--d': '.2s' })}>
              Turnos online
            </p>
            <LandingTitle name={name} />
            <p className="lSl lUp" id="lSl" style={cssVars({ '--d': '.75s' })}>
              {site.business.tagline}
            </p>
            <span className="lGoW lUp" id="lGoW" style={cssVars({ '--d': '.95s' })}>
              <Link
                ref={goRef}
                className={`lGo${hover ? ' hov' : ''}`}
                id="lGo"
                href="/reservar"
                onPointerEnter={(e) => {
                  if (e.pointerType === 'touch') return;
                  moveFill(e);
                  setHover(true);
                }}
                onPointerLeave={(e) => {
                  moveFill(e);
                  setHover(false);
                }}
                onClick={(e) => {
                  if (prefersReducedMotion() || !goRef.current) return;
                  e.preventDefault();
                  playWipe(goRef.current.getBoundingClientRect(), () => router.push('/reservar'));
                }}
              >
                <span className="lFill" id="lFill" ref={fillRef} />
                <span className="lTx">
                  <span>¡Reservar ya!</span>
                  <span aria-hidden="true">¡Reservar ya!</span>
                </span>
                <span className="lAr" aria-hidden="true">
                  <ArrowRightIcon />
                  <ArrowRightIcon />
                </span>
              </Link>
            </span>
            <p className="lInfo lUp" id="lInfo" style={cssVars({ '--d': '1.1s' })}>
              {info}
            </p>
          </div>
          <LandingInk />
        </>
      )}
    </section>
  );
}
