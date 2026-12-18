import { LOGO_PATH, LOGO_TRANSFORM } from '@/modules/logo-path';
import { INK_BLOBS, INK_PATH, cssVars } from './landing-data';

/** Animación de entrada: el sello del local y manchas de tinta que cubren y destapan la portada. */
export function LandingInk() {
  return (
    <div className="lInk" aria-hidden="true">
      <div className="lPaper" id="lStamp">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect x="1" y="1" width="30" height="30" rx="7" style={{ fill: 'var(--or)' }} />
          <path transform={LOGO_TRANSFORM} d={LOGO_PATH} style={{ fill: 'var(--orInk)' }} fillRule="evenodd" />
        </svg>
      </div>
      {INK_BLOBS.map((b, i) => (
        <svg
          key={i}
          className="lib"
          viewBox="0 0 200 200"
          style={cssVars({ left: b.left, top: b.top, '--z': b.z, '--d': b.delay, '--r': b.rotate, '--s': b.scale, '--u': b.duration })}
        >
          <path d={INK_PATH} style={{ fill: b.fill }} />
        </svg>
      ))}
    </div>
  );
}
