import { BODY_FONTS, HEADING_FONTS } from '@/core/constants';
import type { SiteConfig } from '@/core/types';
import { luminance } from './format';

/** URL de Google Fonts para las tipografías elegidas y los nombres de familia. */
export function fontUrl(cfg: Pick<SiteConfig, 'headingFont' | 'bodyFont'>) {
  const fh = HEADING_FONTS.find((f) => f[0] === cfg.headingFont) ?? HEADING_FONTS[0];
  const fb = BODY_FONTS.find((f) => f[0] === cfg.bodyFont) ?? BODY_FONTS[0];
  const families =
    fh[0] === fb[0] ? [fh[0].replace(/ /g, '+') + ':wght@400;500;600;700;800'] : [fh[1], fb[1]];
  return {
    heading: fh[0],
    body: fb[0],
    url: 'https://fonts.googleapis.com/css2?' + families.map((f) => 'family=' + f).join('&') + '&display=swap',
  };
}

/** Aplica colores y tipografías como variables CSS sobre un elemento (documento o vista previa). Devuelve la URL de la fuente. */
export function setThemeVars(style: CSSStyleDeclaration, cfg: SiteConfig): string {
  const f = fontUrl(cfg);
  style.setProperty('--or', cfg.primaryColor);
  style.setProperty('--orInk', luminance(cfg.primaryColor) > 0.179 ? '#0b0b0b' : '#ffffff');
  style.setProperty('--dk', cfg.darkColor);
  style.setProperty('--fh', `'${f.heading}',Impact,sans-serif`);
  style.setProperty('--fb', `'${f.body}',system-ui,sans-serif`);
  return f.url;
}

/** Crea o actualiza un <link rel="stylesheet"> en el <head> con ese id. */
export function ensureFontLink(id: string, href: string): void {
  let link = document.getElementById(id) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) link.href = href;
}

export const THEME_STORAGE_KEY = 'filo.theme';
