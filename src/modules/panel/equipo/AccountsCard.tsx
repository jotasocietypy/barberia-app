'use client';

import { useCallback, useEffect, useState, useTransition, type FormEvent } from 'react';
import type { TeamAccount, TeamData } from '@/core/types';
import { inviteMember, loadTeam, resendInvite, resetMemberApp, setMemberActive } from '@/server/team/actions';
import { ConfirmDialog } from '@/modules/shared/ConfirmDialog';
import { Modal } from '@/modules/shared/Modal';
import { usePanel } from '../PanelProvider';

/**
 * Cuentas del panel (quién puede ingresar). A diferencia del resto de la pestaña Equipo, esto ya trabaja
 * con la base real: invitar manda un correo de verdad (en local, a Mailpit: http://127.0.0.1:54324).
 * Cada cambio se aplica en el momento (no espera al botón Guardar).
 */
export function AccountsCard() {
  const { readOnly } = usePanel();
  const [data, setData] = useState<TeamData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [inviting, setInviting] = useState(false);
  const [asking, setAsking] = useState<TeamAccount | null>(null);
  const [resetting, setResetting] = useState<TeamAccount | null>(null);
  const [busy, startBusy] = useTransition();

  const reload = useCallback(
    () =>
      startBusy(async () => {
        const r = await loadTeam();
        if ('error' in r) setError(r.error);
        else {
          setData(r);
          setError('');
        }
      }),
    [],
  );
  useEffect(() => reload(), [reload]);

  const act = (run: () => Promise<{ error?: string; ok?: string }>) =>
    startBusy(async () => {
      const r = await run();
      setNotice(r.error ? '' : (r.ok ?? ''));
      setError(r.error ?? '');
      if (!r.error) reload();
    });

  return (
    <section className="card" style={{ marginTop: 20 }}>
      <h3>
        Cuentas del panel
        {readOnly ? null : (
          <button className="btn" type="button" onClick={() => { setNotice(''); setInviting(true); }} disabled={!data}>
            + Invitar
          </button>
        )}
      </h3>
      <p className="note" style={{ marginTop: 0 }}>
        Quién puede ingresar al panel. A cada persona le llega un correo para elegir su contraseña. Una cuenta desactivada
        ya no puede ingresar, pero su historial queda.
      </p>
      {error ? <p className="err" role="alert">{error}</p> : null}
      {notice ? <p className="okMsg" role="status">{notice}</p> : null}
      {!data ? (
        <p className="note">{busy ? 'Cargando…' : ''}</p>
      ) : (
        <ul className="acList">
          {data.accounts.map((a) => (
            <li key={a.membershipId} className={a.active ? '' : 'off'}>
              <span className="who">
                <b>
                  {a.email}
                  {a.isMe ? <span className="tag ej">vos</span> : null}
                  {!a.active ? <span className="tag x">desactivada</span> : a.pending ? <span className="tag m">invitación pendiente</span> : null}
                  {a.hasMfa ? <span className="tag c">2 pasos</span> : null}
                </b>
                <small>{a.roleName}{a.barberName ? ` · ${a.barberName}` : ''}</small>
              </span>
              {readOnly || a.isMe ? null : (
                <span className="acActs">
                  {a.active && a.pending ? (
                    <button className="btn ghost" type="button" disabled={busy} onClick={() => act(() => resendInvite(a.membershipId))}>Reenviar</button>
                  ) : null}
                  {a.hasMfa ? (
                    <button className="btn ghost" type="button" disabled={busy} onClick={() => setResetting(a)}>Quitar 2 pasos</button>
                  ) : null}
                  {a.active ? (
                    <button className="btn ghost" type="button" disabled={busy} onClick={() => setAsking(a)}>Desactivar</button>
                  ) : (
                    <button className="btn ghost" type="button" disabled={busy} onClick={() => act(() => setMemberActive(a.membershipId, true))}>Reactivar</button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {inviting && data ? (
        <InviteModal
          data={data}
          onClose={() => setInviting(false)}
          onDone={(ok) => {
            setInviting(false);
            setNotice(ok);
            setError('');
            reload();
          }}
        />
      ) : null}

      {asking ? (
        <ConfirmDialog
          title="Desactivar cuenta"
          confirmLabel="Sí, desactivar"
          onClose={() => setAsking(null)}
          onConfirm={async () => {
            const r = await setMemberActive(asking.membershipId, false);
            if (r.error) return r.error;
            setAsking(null);
            setNotice(r.ok ?? '');
            reload();
          }}
        >
          <p className="cfQ"><b>{asking.email}</b> · {asking.roleName}</p>
          <p>Ya no va a poder ingresar al panel. Su historial (turnos, caja) queda. La podés reactivar cuando quieras.</p>
        </ConfirmDialog>
      ) : null}

      {resetting ? (
        <ConfirmDialog
          title="Quitar la verificación en dos pasos"
          confirmLabel="Sí, quitarla"
          onClose={() => setResetting(null)}
          onConfirm={async () => {
            const r = await resetMemberApp(resetting.membershipId);
            if (r.error) return r.error;
            setResetting(null);
            setNotice(r.ok ?? '');
            reload();
          }}
        >
          <p className="cfQ"><b>{resetting.email}</b> · {resetting.roleName}</p>
          <p>
            Para cuando perdió o cambió el celular. Va a poder ingresar solo con su contraseña y, si quiere, la vuelve a
            activar en Mi cuenta. Hacelo solo si te lo pidió la persona.
          </p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}

function InviteModal({ data, onClose, onDone }: { data: TeamData; onClose: () => void; onDone: (ok: string) => void }) {
  const roles = data.roles;
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(roles.find((r) => r.code === 'barber')?.code ?? roles[0]?.code ?? '');
  const [barberId, setBarberId] = useState('');
  const [error, setError] = useState('');
  const [sending, startSending] = useTransition();
  const needsBarber = !!roles.find((r) => r.code === role)?.requiresBarber;
  const free = data.barbers.filter((b) => !b.hasAccount);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (needsBarber && !barberId) return setError('Elegí qué barbero es.');
    startSending(async () => {
      const r = await inviteMember({ email, role, barberId: barberId || null });
      if (r.error) setError(r.error);
      else onDone(r.ok ?? '');
    });
  };

  return (
    <Modal open onClose={onClose} id="mInv" labelledBy="invT">
      <form className="ticket aForm" onSubmit={submit}>
        <div className="top">
          <h3 id="invT">Invitar al panel</h3>
          <div>Le llega un correo para elegir su contraseña.</div>
        </div>
        <div className="aBody">
          <div>
            <label htmlFor="invMail">Correo</label>
            <input id="invMail" type="email" inputMode="email" autoComplete="off" placeholder="barbero@correo.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <p className="note">El correo personal de la persona. Cada cuenta es de una sola barbería.</p>
          </div>
          <div>
            <label htmlFor="invRole">Rol</label>
            <select id="invRole" value={role} onChange={(e) => setRole(e.target.value)}>
              {roles.map((r) => (
                <option key={r.code} value={r.code}>{r.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="invBarber">{needsBarber ? 'Qué barbero es' : 'Barbero (si también atiende)'}</label>
            <select id="invBarber" value={barberId} onChange={(e) => setBarberId(e.target.value)}>
              <option value="">{needsBarber ? 'Elegí un barbero' : 'Ninguno'}</option>
              {free.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            {needsBarber && free.length === 0 ? <p className="note">Todos los barberos ya tienen cuenta.</p> : null}
          </div>
          {error ? <p className="err" role="alert">{error}</p> : null}
        </div>
        <div className="act">
          <button className="btn" type="submit" disabled={sending}>{sending ? 'Enviando…' : 'Mandar invitación'}</button>
          <button className="btn ghost" type="button" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </Modal>
  );
}
