import type { ReactNode } from 'react';

/** Marco de las pantallas de cuenta (ingreso, código, contraseña…): título grande y una tarjeta centrada. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <section id="vLogin">
      <div className="hero">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <main>{children}</main>
    </section>
  );
}
