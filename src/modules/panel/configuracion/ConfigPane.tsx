'use client';

import { useEffect, useRef } from 'react';
import { BODY_FONTS, DEFAULT_CONFIG, HEADING_FONTS, SWATCHES } from '@/core/constants';
import type { LandingMode, SiteConfig } from '@/core/types';
import { ensureFontLink, setThemeVars } from '@/lib/theme';
import { usePanel, usePanelSubtitle } from '../PanelProvider';
import { ColorField } from './ColorSwatches';
import { CoverPicker } from './CoverPicker';

const THEME_VARS = ['--or', '--orInk', '--dk', '--fh', '--fb'];

export function ConfigPane() {
  const { draft, edit } = usePanel();
  const sentinel = useRef<HTMLSpanElement>(null);
  const cfg = draft?.config;

  usePanelSubtitle('Colores, letras y pantalla de bienvenida');

  // La vista previa se aplica solo a esta pestaña: variables CSS sobre el `.pane`.
  useEffect(() => {
    const pane = sentinel.current?.closest<HTMLElement>('.pane');
    if (!pane || !cfg) return;
    ensureFontLink('fPrev', setThemeVars(pane.style, cfg));
  }, [cfg]);

  // Al salir de la pestaña, el resto de la página vuelve a lo guardado.
  useEffect(() => {
    const node = sentinel.current;
    return () => {
      const pane = node?.closest<HTMLElement>('.pane');
      THEME_VARS.forEach((v) => pane?.style.removeProperty(v));
    };
  }, []);

  const set = (patch: Partial<SiteConfig>) => edit((d) => { Object.assign(d.config, patch); });

  const body = !draft || !cfg ? (
    <p className="note">Cargando…</p>
  ) : (
    <>
      <div className="adm2 cardsEq" style={{ marginTop: 0 }}>
        <section className="card">
          <h3>Colores</h3>
          <div className="aBody" style={{ padding: 0 }}>
            <ColorField id="cfOr" label="Color principal" note="Botones, ticket del turno, pantalla de ingreso al panel y detalles destacados." value={cfg.primaryColor} swatches={SWATCHES.primaryColor} onChange={(c) => set({ primaryColor: c })} />
            <ColorField id="cfDk" label="Color oscuro" note="Fondo de la pantalla de bienvenida en modo noche, pie de página y barra inferior en el celular." value={cfg.darkColor} swatches={SWATCHES.darkColor} onChange={(c) => set({ darkColor: c })} />
            <div>
              <button className="btn ghost" id="cfRst" type="button" onClick={() => set({ primaryColor: DEFAULT_CONFIG.primaryColor, darkColor: DEFAULT_CONFIG.darkColor })}>
                Volver a los colores originales
              </button>
            </div>
          </div>
        </section>
        <section className="card">
          <h3>Tipografía</h3>
          <div className="aBody" style={{ padding: 0 }}>
            <div>
              <label htmlFor="cfFh">Títulos</label>
              <select id="cfFh" data-k="fh" value={cfg.headingFont} onChange={(e) => set({ headingFont: e.target.value })}>
                {HEADING_FONTS.map(([n]) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cfFb">Textos</label>
              <select id="cfFb" data-k="fb" value={cfg.bodyFont} onChange={(e) => set({ bodyFont: e.target.value })}>
                {BODY_FONTS.map(([n]) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
            <div className="fPrev" aria-hidden="true">
              <b>Reservá tu turno</b>
              <p>Corte clásico · 30 min · Gs. 50.000</p>
            </div>
          </div>
        </section>
        <section className="card">
          <h3>Pantalla de bienvenida</h3>
          <div className="seg" id="cfMode" role="group" aria-label="Fondo de la pantalla de bienvenida">
            {([['light', 'Día'], ['dark', 'Noche']] as [LandingMode, string][]).map(([m, label]) => (
              <button key={m} type="button" data-md={m} className={cfg.landingMode === m ? 'on' : ''} aria-pressed={cfg.landingMode === m} onClick={() => set({ landingMode: m })}>
                {label}
              </button>
            ))}
          </div>
          <p className="note" id="cfModeN">
            {cfg.landingMode === 'light' ? 'Fondo claro con letras oscuras.' : 'Fondo oscuro (el «color oscuro» de arriba) con letras claras.'}
          </p>
          <LandingPreview name={draft.business.name} light={cfg.landingMode === 'light'} />
        </section>
        <CoverPicker
          draft={draft}
          onEnabled={(on) => set({ coverEnabled: on })}
          onPick={(i, id) => edit((d) => { d.config.coverPhotoIds[i] = id; })}
        />
      </div>
      <p className="note">Lo que cambies se ve solo en esta pestaña como vista previa. Al tocar Guardar se aplica a toda la app: reserva, enlace del turno, panel y pantalla de ingreso.</p>
    </>
  );

  return (
    <>
      {body}
      <span ref={sentinel} hidden />
    </>
  );
}

function LandingPreview({ name, light }: { name: string; light: boolean }) {
  const words = (name.trim() || 'Barbería').split(/\s+/);
  return (
    <div className={`lPrev${light ? ' lpDay' : ''}`} id="cfLP" aria-hidden="true">
      <small>Turnos online</small>
      <b>
        {words.slice(0, -1).join(' ')} <span>{words[words.length - 1]}</span>
      </b>
      <span className="lpB">¡Reservar ya!</span>
    </div>
  );
}
