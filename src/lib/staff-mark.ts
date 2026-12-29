/**
 * Marca "en este dispositivo ingresó alguien del equipo" (decisión del paso 4).
 *
 * Es una cookie sin el token ni datos de la cuenta, y no da acceso a nada (el panel igual pide sesión).
 * Su valor es una etiqueta corta de la cuenta (un resumen irreversible de su id): no dice quién es, pero
 * cambia si en este navegador ingresa OTRA cuenta. Sirve para dos cosas:
 *  · el encabezado muestra el botón "Panel" a quien ya ingresó en este dispositivo (los clientes no lo ven);
 *  · una pestaña del panel abierta con otra cuenta se da cuenta y avisa que su sesión se cerró.
 * La escribe el servidor al ingresar y la borra al salir. El navegador SÍ la puede leer: no hay nada que proteger.
 */
export const STAFF_MARK = 'equipo';

/** Valor de la marca en las cookies del navegador ('' si no hay). */
export function readStaffMark(cookieHeader: string): string {
  const pair = cookieHeader.split(/;\s*/).find((c) => c.startsWith(`${STAFF_MARK}=`));
  return pair ? decodeURIComponent(pair.slice(STAFF_MARK.length + 1)) : '';
}

export function hasStaffMark(cookieHeader: string): boolean {
  return readStaffMark(cookieHeader) !== '';
}
