'use client';

import { useEffect, useRef, useState } from 'react';
import { WhatsappIcon } from '@/modules/shared/icons';
import { Modal } from '@/modules/shared/Modal';
import { money } from '@/lib/format';
import type { ConfirmView } from './confirm';
import { MailBox } from './MailBox';

interface ConfirmModalProps {
  view: ConfirmView | null;
  /** "Listo" o "Ver mi turno": cierra el modal y navega a `next`. */
  onFinish: (next: string) => void;
}

/** Ventana de confirmación: ruedita de carga → tilde verde con confeti → resumen y enlace del turno. */
export function ConfirmModal({ view, onFinish }: ConfirmModalProps) {
  const ok = view?.phase === 'ok';
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState<'idle' | 'done' | 'fail'>('idle');
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // El foco pasa al título cuando aparece el resultado.
  useEffect(() => {
    if (ok) titleRef.current?.focus({ preventScroll: true });
  }, [ok]);
  useEffect(() => () => clearTimeout(copyTimer.current), []);

  if (!view) return null;
  const mode = view.mode;
  const finishNext = view.phase === 'ok' && mode === 're' ? `/turno/${view.appointment.code}` : '/reservar';

  const copy = async (link: string) => {
    let done = false;
    try {
      await navigator.clipboard.writeText(link);
      done = true;
    } catch {
      const input = document.getElementById('mLnk') as HTMLInputElement | null;
      try {
        input?.focus();
        input?.select();
        done = document.execCommand('copy');
      } catch {
        done = false;
      }
    }
    setCopied(done ? 'done' : 'fail');
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied('idle'), 2200);
  };

  return (
    <Modal open id="modal" labelledBy="mT" closeOnBackdrop={ok} closeOnEscape={ok} onClose={() => onFinish(finishNext)}>
      <div className="ticket bk" id="bkT" data-s={view.phase === 'ok' ? 'ok' : 'load'} data-m={mode}>
        <div className="bkHero" role="status" aria-live="polite">
          <div className="bkIc" id="bkIc" aria-hidden="true">
            <svg viewBox="0 0 104 104">
              <circle className="trk" cx="52" cy="52" r="46" />
              <circle className="arc" cx="52" cy="52" r="46" />
              <circle className="fill" cx="52" cy="52" r="46" />
              <path className="chk" d="M31 54l15 15 28-31" />
            </svg>
            <svg className="bkSc" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="6" cy="6" r="3" />
              <circle cx="6" cy="18" r="3" />
              <path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" />
            </svg>
            {view.phase === 'ok' && view.confetti.map((style, i) => <i key={i} className="cf" style={style} />)}
          </div>
          <h3 id="mT" tabIndex={-1} ref={titleRef}>
            {view.phase === 'ok' ? view.title : mode === 'new' ? 'Reservando tu turno' : 'Reprogramando tu turno'}
          </h3>
          <div id="mSub" className="bkSub">
            {view.phase === 'ok' ? view.when : view.subtitle}
          </div>
        </div>
        <div className="bkBodyW">
          <div className="bkBodyI">
            {view.phase === 'ok' && (
              <>
                <dl id="mDl">
                  <dt>{view.appointment.lines.length > 1 ? 'Servicios' : 'Servicio'}</dt>
                  <dd>{view.appointment.lines.map((l) => l.name).join(' + ')}</dd>
                  <dt>Barbero</dt>
                  <dd>{view.appointment.barberName}</dd>
                  <dt>Total</dt>
                  <dd>{money(view.appointment.totalPrice)}</dd>
                </dl>
                {mode === 'new' && (
                  <div className="lnkBox">
                    <div className="lnkT">
                      <span>Cancelar o reprogramar</span>
                      <a
                        className="lnkSee"
                        id="mSee"
                        href={`/turno/${view.appointment.code}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onFinish(`/turno/${view.appointment.code}`);
                        }}
                      >
                        Ver mi turno
                      </a>
                    </div>
                    <div className="lnkRow">
                      <input id="mLnk" readOnly value={view.link} aria-label="Enlace de tu turno" />
                      <button type="button" className="btn" id="mCp" onClick={() => copy(view.link)}>
                        {copied === 'done' ? '¡Copiado!' : copied === 'fail' ? 'Copiá el texto' : 'Copiar'}
                      </button>
                    </div>
                    <p className="note">Guardalo: sirve para cancelar o reprogramar sin escribir a la barbería.</p>
                    <MailBox code={view.appointment.code} initialEmail={view.emailSentTo} />
                  </div>
                )}
                <div className="act">
                  <a className="btn" id="mWa" href={view.waHref} target="_blank" rel="noopener">
                    <WhatsappIcon className="wa" aria-hidden="true" />
                    Avisar por WhatsApp (opcional)
                  </a>
                  <div className="note" id="mNum">
                    {mode === 'new' ? 'Tu turno ya está reservado.' : 'Tu turno ya cambió.'} Avisar por WhatsApp es opcional (+{view.waNumber}).
                  </div>
                  <button type="button" className="btn ghost" id="mClose" onClick={() => onFinish(finishNext)}>
                    Listo
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
