import { cssVars } from './landing-data';

/** Nombre del local, letra por letra (cada una sube con su retardo); la última palabra "arde". */
export function LandingTitle({ name }: { name: string }) {
  const words = (name.trim() || 'Barbería').split(/\s+/);
  let index = 0;
  return (
    <h1 className="lT" id="lT" aria-label={name}>
      {words.map((w, j) => (
        <span key={j} className={`ln${j === words.length - 1 ? ' hot' : ''}`} aria-hidden="true">
          {[...w].map((c, k) => (
            <span key={k} className="ch" style={cssVars({ '--i': String(index++) })}>
              {c}
            </span>
          ))}
        </span>
      ))}
    </h1>
  );
}
