'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { MovementType, PayMethod } from '@/core/types';
import { EXPENSE_SUGGESTIONS, MOVEMENT_LABEL, PAY_METHOD_LABEL } from '@/core/constants';
import { dateKey, formatDay, parseDateKey } from '@/lib/dates';
import { useSite } from '@/modules/shared/AppProviders';
import { usePanelApi } from '@/modules/panel/PanelDataProvider';
import { Modal } from '@/modules/shared/Modal';
import { usePanel, type MovementPreset } from '../PanelProvider';

const TYPES: MovementType[] = ['sale', 'expense', 'advance'];
const ADVANCE_CONCEPT = 'Adelanto de comisión';

const PLACEHOLDER: Record<MovementType, string> = {
  sale: 'Ej.: Corte clásico, cera, gel…',
  expense: 'Ej.: Insumos, limpieza…',
  advance: ADVANCE_CONCEPT,
};

interface Props {
  preset: MovementPreset;
  onClose: () => void;
  onSaved: () => void;
}

/** Ventana "Registrar movimiento": venta, gasto o adelanto. */
export function MovementModal({ preset, onClose, onSaved }: Props) {
  const api = usePanelApi();
  const { site } = useSite();
  const { saved } = usePanel();
  const todayKey = useMemo(() => dateKey(new Date()), []);
  const date = preset.date ?? todayKey;
  const appointmentId = preset.appointmentId ?? null;

  const [type, setType] = useState<MovementType>(preset.type ?? 'sale');
  const [concept, setConcept] = useState(preset.concept ?? '');
  const [amount, setAmount] = useState(String(preset.amount ?? ''));
  const [barberId, setBarberId] = useState(preset.barberId ?? '');
  const [method, setMethod] = useState<PayMethod>('cash');
  const [errAmount, setErrAmount] = useState('');
  const [errBarber, setErrBarber] = useState('');
  const [saving, setSaving] = useState(false);

  const conceptRef = useRef<HTMLInputElement>(null);
  const methodRef = useRef<HTMLSelectElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const barberRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    (appointmentId ? methodRef : conceptRef).current?.focus();
  }, [appointmentId]);

  const team = (saved?.team ?? []).filter((b) => b.active || b.id === preset.barberId);
  const services = site?.services ?? [];
  const suggestions = type === 'sale' ? services.map((s) => s.name) : type === 'expense' ? EXPENSE_SUGGESTIONS : [ADVANCE_CONCEPT];

  const changeType = (t: MovementType) => {
    setType(t);
    setConcept(t === 'advance' ? ADVANCE_CONCEPT : '');
  };

  const changeConcept = (v: string) => {
    setConcept(v);
    const svc = services.find((s) => s.name === v);
    if (type === 'sale' && svc && !amount) setAmount(String(svc.price));
  };

  const save = async () => {
    const value = Math.round(Number(amount));
    const barber = type === 'expense' ? '' : barberId;
    setErrAmount(value > 0 ? '' : 'Poné un monto mayor a 0');
    setErrBarber(type === 'advance' && !barber ? 'Elegí a qué barbero' : '');
    if (!(value > 0)) return amountRef.current?.focus();
    if (type === 'advance' && !barber) return barberRef.current?.focus();
    if (saving) return;
    setSaving(true);
    try {
      await api.createMovement({
        date,
        type,
        amount: value,
        method: type === 'advance' ? 'cash' : method,
        barberId: barber,
        concept: concept.trim() || MOVEMENT_LABEL[type],
        appointmentId: type === 'sale' ? appointmentId : null,
      });
      onSaved();
    } catch {
      setSaving(false);
      setErrAmount('No se pudo guardar. Probá de nuevo.');
    }
  };

  const subtitle = (appointmentId ? 'Cobro de turno · ' : '') + (date === todayKey ? 'Caja de hoy' : `Caja del ${formatDay(parseDateKey(date))}`);

  return (
    <Modal open onClose={onClose} id="mMov" labelledBy="mvT">
      <div className="ticket aForm">
        <div className="top">
          <h3 id="mvT">Registrar movimiento</h3>
          <div id="mvSub">{subtitle}</div>
        </div>
        <div className="aBody">
          <div className="seg" id="mvTipo" role="group" aria-label="Tipo de movimiento">
            {TYPES.map((t) => (
              <button key={t} type="button" className={type === t ? 'on' : ''} aria-pressed={type === t} onClick={() => changeType(t)}>
                {MOVEMENT_LABEL[t]}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="mvCon">Concepto</label>
            <input
              id="mvCon"
              ref={conceptRef}
              list="mvDl"
              autoComplete="off"
              placeholder={PLACEHOLDER[type]}
              value={concept}
              onChange={(e) => changeConcept(e.target.value)}
            />
            <datalist id="mvDl">
              {suggestions.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="mvMonto">Monto</label>
            <input
              id="mvMonto"
              ref={amountRef}
              type="number"
              inputMode="numeric"
              min={0}
              step={5000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <div className="err" id="emvMonto">{errAmount}</div>
          </div>
          <div className="row2">
            <div id="mvBW" hidden={type === 'expense'}>
              <label htmlFor="mvB" id="mvBL">{type === 'advance' ? 'Barbero' : 'Barbero (opcional)'}</label>
              <select id="mvB" ref={barberRef} value={barberId} onChange={(e) => setBarberId(e.target.value)}>
                <option value="">Sin barbero</option>
                {team.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <div className="err" id="emvB">{errBarber}</div>
            </div>
            <div id="mvMW" hidden={type === 'advance'}>
              <label htmlFor="mvM">Método de pago</label>
              <select id="mvM" ref={methodRef} value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>
                {(Object.keys(PAY_METHOD_LABEL) as PayMethod[]).map((m) => (
                  <option key={m} value={m}>{PAY_METHOD_LABEL[m]}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <div className="act">
          <button className="btn" id="mvSave" type="button" disabled={saving} onClick={() => void save()}>Guardar</button>
          <button className="btn ghost" id="mvCancel" type="button" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </Modal>
  );
}
