'use client';

import { useState } from 'react';

/** Campo de contraseña con botón "Ver / Ocultar". */
export function PasswordInput({ id, name, autoComplete }: { id: string; name: string; autoComplete: 'current-password' | 'new-password' }) {
  const [show, setShow] = useState(false);
  return (
    <div className="lgPw">
      <input id={id} name={name} type={show ? 'text' : 'password'} autoComplete={autoComplete} required />
      <button type="button" aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={show} onClick={() => setShow((v) => !v)}>
        {show ? 'Ocultar' : 'Ver'}
      </button>
    </div>
  );
}
