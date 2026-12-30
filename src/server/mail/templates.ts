import 'server-only';

/*
 * Plantillas de los correos. Escritas para que se vean bien en Gmail, Outlook (también el de escritorio),
 * Apple Mail y los celulares: tablas, colores como atributos y estilos en cada elemento (los programas de
 * correo ignoran las hojas de estilo). Cada correo va también en texto plano.
 * Llevan el nombre y el color principal de la barbería (los de Configuración).
 */

export interface Brand {
  /** Nombre público de la barbería. */
  name: string;
  /** Color principal (#rrggbb). */
  color: string;
}

interface Rendered {
  subject: string;
  html: string;
  text: string;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Texto blanco o casi negro según qué se lea mejor sobre el color de la barbería. */
function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#111111' : '#ffffff';
}

const FONT = "font-family:Arial,Helvetica,sans-serif;";

interface Block {
  brand: Brand;
  /** Texto corto que se ve en la bandeja antes de abrir el correo. */
  preview: string;
  title: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  code?: string;
  /** Letra chica al final (por qué le llegó, qué hacer si no fue él). */
  note: string;
}

function layout(b: Block): { html: string; text: string } {
  const color = /^#[0-9a-fA-F]{6}$/.test(b.brand.color) ? b.brand.color : '#ff5a1f';
  const ink = inkOn(color);
  const name = esc(b.brand.name);
  const paragraphs = b.paragraphs
    .map((p) => `<tr><td style="${FONT}font-size:16px;line-height:24px;color:#333333;padding:0 32px 16px 32px;">${esc(p)}</td></tr>`)
    .join('');
  const button = b.button
    ? `<tr><td style="padding:8px 32px 24px 32px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td bgcolor="${color}" style="padding:14px 28px;">
            <a href="${esc(b.button.url)}" style="${FONT}font-size:16px;color:${ink};"><b>${esc(b.button.label)}</b></a>
          </td>
        </tr></table>
      </td></tr>
      <tr><td style="${FONT}font-size:13px;line-height:20px;color:#666666;padding:0 32px 16px 32px;">
        ¿El botón no funciona? Copiá esta dirección en el navegador:<br>
        <a href="${esc(b.button.url)}" style="color:#555555;word-break:break-all;">${esc(b.button.url)}</a>
      </td></tr>`
    : '';
  const code = b.code
    ? `<tr><td style="padding:8px 32px 24px 32px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td bgcolor="#f3f3f3" style="${FONT}font-size:34px;line-height:40px;letter-spacing:8px;color:#111111;padding:14px 24px;"><b>${esc(b.code)}</b></td>
        </tr></table>
      </td></tr>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(b.title)}</title>
</head>
<body bgcolor="#f2f2f2">
<span style="display:none;">${esc(b.preview)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f2f2f2">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:560px;">
      <tr><td bgcolor="${color}" style="${FONT}font-size:20px;line-height:28px;color:${ink};padding:20px 32px;"><b>${name}</b></td></tr>
      <tr><td style="${FONT}font-size:24px;line-height:32px;color:#111111;padding:28px 32px 12px 32px;"><b>${esc(b.title)}</b></td></tr>
      ${paragraphs}
      ${code}
      ${button}
      <tr><td style="${FONT}font-size:13px;line-height:20px;color:#777777;padding:16px 32px 28px 32px;border-top:1px solid #eeeeee;">${esc(b.note)}</td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

  const text = [
    b.brand.name.toUpperCase(),
    '',
    b.title,
    '',
    ...b.paragraphs.flatMap((p) => [p, '']),
    ...(b.code ? [`Código: ${b.code}`, ''] : []),
    ...(b.button ? [`${b.button.label}: ${b.button.url}`, ''] : []),
    '—',
    b.note,
  ].join('\n');
  return { html, text };
}

/** Invitación al panel: elegir la contraseña. */
export function inviteMail(brand: Brand, roleName: string, url: string): Rendered {
  const role = roleName ? roleName.toLowerCase() : 'parte del equipo';
  return {
    subject: `Te invitaron al panel de ${brand.name}`,
    ...layout({
      brand,
      preview: `Elegí tu contraseña para entrar al panel de ${brand.name}.`,
      title: 'Te sumaron al equipo',
      paragraphs: [
        `${brand.name} te invitó a su panel como ${role}. Desde ahí vas a ver la agenda y los turnos.`,
        'Para entrar, elegí tu contraseña con el botón. El enlace sirve una sola vez y vale por 24 horas.',
      ],
      button: { label: 'Elegir mi contraseña', url },
      note: 'Si no esperabas este correo, podés ignorarlo: sin elegir la contraseña nadie puede usar la cuenta.',
    }),
  };
}

/** Recuperar la contraseña. */
export function recoveryMail(brand: Brand, url: string): Rendered {
  return {
    subject: `Elegí tu contraseña nueva · ${brand.name}`,
    ...layout({
      brand,
      preview: 'Pediste elegir una contraseña nueva para el panel.',
      title: 'Contraseña nueva',
      paragraphs: [
        'Alguien (seguramente vos) pidió elegir una contraseña nueva para tu cuenta del panel.',
        'Tocá el botón para elegirla. El enlace sirve una sola vez y vale por 24 horas.',
      ],
      button: { label: 'Elegir contraseña nueva', url },
      note: 'Si no lo pediste vos, ignorá este correo: tu contraseña sigue siendo la misma.',
    }),
  };
}

/** Código para confirmar un correo nuevo (va al correo NUEVO). */
export function emailChangeCodeMail(brand: Brand, code: string): Rendered {
  return {
    subject: `Código para confirmar tu correo: ${code}`,
    ...layout({
      brand,
      preview: `Tu código es ${code}. Vence en 10 minutos.`,
      title: 'Confirmá tu correo nuevo',
      paragraphs: ['Pediste usar este correo para ingresar al panel. Escribí este código en "Mi cuenta" para confirmarlo. Vence en 10 minutos.'],
      code,
      note: 'Si no lo pediste vos, ignorá este correo: no cambia nada.',
    }),
  };
}

/** Aviso al correo VIEJO de que el correo de ingreso cambió. */
export function emailChangedMail(brand: Brand, newEmail: string): Rendered {
  return {
    subject: `Cambió tu correo de ingreso · ${brand.name}`,
    ...layout({
      brand,
      preview: 'El correo con el que ingresás al panel cambió.',
      title: 'Cambió tu correo de ingreso',
      paragraphs: [`Desde ahora ingresás al panel con ${newEmail}. A este correo ya no van a llegar avisos del panel.`],
      note: 'Si no fuiste vos, avisale cuanto antes al dueño de la barbería o a soporte.',
    }),
  };
}

/**
 * Enlace del turno, para el cliente. No lleva el nombre que escribió la persona: cualquiera puede poner
 * cualquier texto y cualquier correo, y esto no tiene que servir para mandarle mensajes a otros.
 */
export function appointmentLinkMail(brand: Brand, a: { when: string; barberName: string; services: string }, url: string): Rendered {
  return {
    subject: `Tu turno en ${brand.name}: ${a.when}`,
    ...layout({
      brand,
      preview: `${a.when}, con ${a.barberName}.`,
      title: 'Tu turno está reservado',
      paragraphs: [`${a.when}, con ${a.barberName}.`, `Servicios: ${a.services}.`, 'Con este enlace podés ver tu turno, cancelarlo o cambiarlo de horario.'],
      button: { label: 'Ver mi turno', url },
      note: 'Si no reservaste este turno, ignorá este correo. No guardamos tu dirección: solo la usamos para este envío.',
    }),
  };
}
