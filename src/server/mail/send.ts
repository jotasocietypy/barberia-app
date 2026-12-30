import 'server-only';

/**
 * Manda un correo. Un solo lugar para todos los correos de la app (invitaciones, recuperar contraseña,
 * códigos de ingreso). Las plantillas están en ./templates.ts.
 *
 *  · Producción: Resend (RESEND_API_KEY y MAIL_FROM, con el dominio verificado en Resend).
 *  · En la PC (base local): Mailpit, el buzón de prueba que levanta Supabase (http://127.0.0.1:54324).
 *    No sale nada a internet.
 *
 * Devuelve false si no se pudo mandar (el detalle queda en el registro del servidor, sin la dirección).
 */
export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Nombre que ve quien recibe (la barbería). */
  fromName: string;
}

const isLocalBase = () => /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(process.env.SUPABASE_URL ?? '');

export async function sendMail(mail: Mail): Promise<boolean> {
  const from = process.env.MAIL_FROM || 'no-responder@barberia.localhost';
  const fromName = mail.fromName.replace(/["<>\r\n]/g, '').slice(0, 60) || 'Panel';
  try {
    if (process.env.RESEND_API_KEY) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: `${fromName} <${from}>`, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
      });
      if (!res.ok) console.error('[correo] Resend respondió', res.status);
      return res.ok;
    }
    if (isLocalBase()) {
      const res = await fetch(`${process.env.MAILPIT_URL || 'http://127.0.0.1:54324'}/api/v1/send`, {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          From: { Email: from, Name: fromName },
          To: [{ Email: mail.to }],
          Subject: mail.subject,
          HTML: mail.html,
          Text: mail.text,
        }),
      });
      if (!res.ok) console.error('[correo] Mailpit respondió', res.status);
      return res.ok;
    }
    console.error('[correo] Falta RESEND_API_KEY: no se puede mandar correos fuera de la PC.');
    return false;
  } catch (e) {
    console.error('[correo] no se pudo mandar', (e as Error).message);
    return false;
  }
}
