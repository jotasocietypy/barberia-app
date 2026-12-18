'use client';

import { COUNTRIES } from '@/core/constants';
import { countryOf } from '@/lib/phone';
import type { CustomerErrors, CustomerDraft } from './customer';

interface CustomerFormProps {
  value: CustomerDraft;
  errors: CustomerErrors;
  onChange: <K extends keyof CustomerDraft>(field: K, value: CustomerDraft[K]) => void;
}

/** "Tus datos": nombre, WhatsApp (país + número) y correo opcional. */
export function CustomerForm({ value, errors, onChange }: CustomerFormProps) {
  const country = countryOf(value.countryId);
  return (
    <div className="step s2">
      <h2>
        <i aria-hidden="true"></i>Tus datos
      </h2>
      <div className="row2">
        <div>
          <label htmlFor="fName">Nombre</label>
          <input id="fName" autoComplete="name" placeholder="Ej.: Martín" value={value.name} onChange={(e) => onChange('name', e.target.value)} />
          <div className="err" id="eName">{errors.name}</div>
        </div>
        <div>
          <label htmlFor="fPhone">WhatsApp</label>
          <div className="phn">
            <select id="fCc" aria-label="Código de país" value={country.id} onChange={(e) => onChange('countryId', e.target.value)}>
              {COUNTRIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} +{c.prefix}
                </option>
              ))}
            </select>
            <input id="fPhone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder={`Ej.: ${country.example}`} value={value.phone} onChange={(e) => onChange('phone', e.target.value)} />
          </div>
          <div className="err" id="ePhone">{errors.phone}</div>
        </div>
      </div>
      <div className="mailF">
        <label htmlFor="fMail">
          Correo <span className="note">(opcional)</span>
        </label>
        <input id="fMail" type="email" inputMode="email" autoComplete="email" placeholder="Para recibir el enlace de tu turno" value={value.email} onChange={(e) => onChange('email', e.target.value)} />
        <div className="err" id="eMail">{errors.email}</div>
        <p className="note">Solo lo usamos para enviarte el enlace con el que podés cancelar o reprogramar. No lo guardamos.</p>
      </div>
    </div>
  );
}
