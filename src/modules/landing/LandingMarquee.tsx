import { Fragment } from 'react';
import { MARQUEE_EXTRA_WORDS, MARQUEE_SECONDS, cssVars } from './landing-data';

const rotate = (list: string[], n: number) => list.slice(n % list.length).concat(list.slice(0, n % list.length));

function ScissorsMark() {
  return (
    <svg className="sci" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" />
    </svg>
  );
}

/** Letrero de fondo: 5 filas de palabras (servicios y el nombre del local) que se desplazan. */
export function LandingMarquee({ serviceNames, shopName }: { serviceNames: string[]; shopName: string }) {
  const words = [...serviceNames, ...MARQUEE_EXTRA_WORDS];
  const rows = [0, 1, 2, 3, 4].map((i) => (i === 2 ? Array<string>(4).fill(shopName) : rotate(words, i * 2)));
  return (
    <div className="mq" id="mq" aria-hidden="true">
      {rows.map((list, i) => (
        <div key={i} className={`mqR${i % 2 ? ' rev' : ''}${i === 2 ? ' neon' : ''}`} style={cssVars({ '--t': `${MARQUEE_SECONDS[i]}s` })}>
          {[0, 1].map((copy) => (
            <Fragment key={copy}>
              {list.map((w, j) => (
                <Fragment key={j}>
                  <span>{w}</span>
                  <ScissorsMark />
                </Fragment>
              ))}
            </Fragment>
          ))}
        </div>
      ))}
    </div>
  );
}
