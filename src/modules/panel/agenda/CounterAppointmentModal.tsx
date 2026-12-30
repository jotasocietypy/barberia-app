'use client';

import { useEffect, useMemo, useState } from 'react';
import { ApiError, type BarberChoice, type DateKey, type Minutes } from '@/core/types';
import { COUNTRIES } from '@/core/constants';
import { capitalize, formatDay, formatMinutes, parseDateKey } from '@/lib/dates';
import { money } from '@/lib/format';
import { countryOf, isPlausiblePhone, nationalDigits } from '@/lib/phone';
import { useSite } from '@/modules/shared/AppProviders';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { Modal } from '@/modules/shared/Modal';

const CC_KEY = 'filo.cc';

function savedCountry(): string {
  try {
    return countryOf(JSON.parse(localStorage.getItem(CC_KEY) ?? 'null') as string).id;
  } catch {
    return COUNTRIES[0].id;
  }
}

interface Props {
  /** Días abiertos entre los que se puede elegir. */
  days: DateKey[];
  /** Día que se muestra en la agenda (si está entre `days`, viene elegido). */
  defaultDay: DateKey;
  onClose: () => void;
  /** Se llama tras guardar, con el día del turno nuevo. */
  onCreated: (date: DateKey) => void;
}

/** Ventana "Cargar turno": reserva tomada en el local. */
export function CounterAppointmentModal({ days, defaultDay, onClose, onCreated }: Props) {
  const api = usePanelApi();
  const { site } = useSite();
  const services = useMemo(() => site?.services ?? [], [site]);
  const barbers = useMemo(() => site?.barbers ?? [], [site]);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [countryId, setCountryId] = useState(savedCountry);
  const [selected, setSelected] = useState<string[]>([]);
  const [barberId, setBarberId] = useState<BarberChoice>('any');
  const [date, setDate] = useState<DateKey>(days.includes(defaultDay) ? defaultDay : (days[0] ?? defaultDay));
  const [time, setTime] = useState('');
  const [slots, setSlots] = useState<Minutes[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [errName, setErrName] = useState('');
  const [errPhone, setErrPhone] = useState('');
  const [errSvc, setErrSvc] = useState('');
  const [errTime, setErrTime] = useState('');
  const [slotsKey, setSlotsKey] = useState(0);

  // Servicios elegidos en el orden del catálogo.
  const serviceIds = useMemo(() => services.map((s) => s.id).filter((id) => selected.includes(id)), [services, selected]);
  const country = countryOf(countryId);
  const freeSlots = serviceIds.length ? slots : null;

  // Horarios libres (el back ignora la anticipación mínima en mostrador).
  useEffect(() => {
    if (!serviceIds.length) return;
    let alive = true;
    api
      .getAvailability({ date, barberId, serviceIds, channel: 'counter' })
      .then((a) => {
        if (!alive) return;
        const free = a.slots.filter((s) => s.free).map((s) => s.start);
        setSlots(free);
        setTime((prev) => (prev !== '' && free.includes(Number(prev)) ? prev : free.length ? String(free[0]) : ''));
      })
      .catch(() => alive && setSlots([]));
    return () => {
      alive = false;
    };
  }, [api, date, barberId, serviceIds, slotsKey]);

  const toggle = (id: string) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const summary = chosen.length
    ? `${chosen.length > 1 ? `${chosen.length} servicios` : chosen[0].name} · ${chosen.reduce((a, s) => a + s.minutes, 0)} min · ${money(chosen.reduce((a, s) => a + s.price, 0))}`
    : '';

  const changeCountry = (id: string) => {
    setCountryId(id);
    try {
      localStorage.setItem(CC_KEY, JSON.stringify(id));
    } catch {
      /* ignorar */
    }
  };

  const save = async () => {
    const trimmed = name.trim();
    const digits = nationalDigits(phone, country);
    const okTime = time !== '' && freeSlots !== null && freeSlots.length > 0;
    setErrName(trimmed ? '' : 'Poné el nombre del cliente');
    setErrPhone(!digits || isPlausiblePhone(digits) ? '' : 'Poné un número válido o dejalo vacío');
    setErrSvc(serviceIds.length ? '' : 'Elegí al menos un servicio');
    setErrTime(okTime ? '' : 'Elegí un horario libre');
    if (!trimmed || (digits && !isPlausiblePhone(digits)) || !serviceIds.length || !okTime || saving) return;
    setSaving(true);
    try {
      await api.createCounterAppointment({
        serviceIds,
        barberId,
        date,
        start: Number(time),
        customerName: trimmed,
        countryId,
        phone: digits,
      });
      onCreated(date);
    } catch (e) {
      setSaving(false);
      if (e instanceof ApiError && e.code === 'slot_taken') {
        setErrTime('Ese horario se ocupó. Elegí otro.');
        setSlotsKey((k) => k + 1);
      } else {
        setErrTime('No se pudo guardar. Probá de nuevo.');
      }
    }
  };

  return (
    <Modal open onClose={onClose} id="mAdd" labelledBy="aT">
      <div className="ticket aForm">
        <div className="top">
          <h3 id="aT">Cargar turno</h3>
          <div>Reserva tomada en el local</div>
        </div>
        <div className="aBody">
          <div>
            <label htmlFor="aName">Nombre</label>
            <input id="aName" autoComplete="off" placeholder="Ej.: Martín" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            <div className="err" id="eaName">{errName}</div>
          </div>
          <div>
            <label htmlFor="aPhone">WhatsApp <span className="note">(opcional)</span></label>
            <div className="phn">
              <select id="aCc" aria-label="Código de país" value={countryId} onChange={(e) => changeCountry(e.target.value)}>
                {COUNTRIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} +{c.prefix}</option>
                ))}
              </select>
              <input
                id="aPhone"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                placeholder={`Ej.: ${country.example}`}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="err" id="eaPhone">{errPhone}</div>
          </div>
          <fieldset className="aF">
            <legend>Servicios</legend>
            <div className="aChk" id="aSvcs">
              {services.map((s) => (
                <label key={s.id} className="chk">
                  <input type="checkbox" value={s.id} checked={selected.includes(s.id)} onChange={() => toggle(s.id)} />
                  <span>{s.name}<small>{s.minutes} min · {money(s.price)}</small></span>
                </label>
              ))}
            </div>
            <div className="err" id="eaSvc">{errSvc}</div>
          </fieldset>
          <div className="row2">
            <div>
              <label htmlFor="aBarb">Barbero</label>
              <select id="aBarb" value={barberId} onChange={(e) => setBarberId(e.target.value)}>
                <option value="any">El primero libre</option>
                {barbers.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="aDay">Día</label>
              <select id="aDay" value={date} onChange={(e) => setDate(e.target.value)}>
                {days.map((k) => (
                  <option key={k} value={k}>{capitalize(formatDay(parseDateKey(k)))}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="aTime">Horario</label>
            <select id="aTime" value={time} disabled={!freeSlots || !freeSlots.length} onChange={(e) => setTime(e.target.value)}>
              {!serviceIds.length ? (
                <option value="">Elegí un servicio</option>
              ) : freeSlots && freeSlots.length ? (
                freeSlots.map((m) => (
                  <option key={m} value={m}>{formatMinutes(m)}</option>
                ))
              ) : (
                <option value="">{freeSlots ? 'Sin horarios libres' : 'Buscando horarios…'}</option>
              )}
            </select>
            <div className="err" id="eaTime">{errTime}</div>
          </div>
          <div className="note" id="aSum">{summary}</div>
        </div>
        <div className="act">
          <button className="btn" id="aSave" type="button" disabled={saving} onClick={() => void save()}>Guardar turno</button>
          <button className="btn ghost" id="aCancel" type="button" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </Modal>
  );
}
