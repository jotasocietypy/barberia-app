# barberia-app

Web app de turnos para barberías, que se vende a **varias barberías con mensualidad** (una sola base compartida, un subdominio por barbería).

## Cómo trabajar en este proyecto
- Responder en español, tuteando con voseo (como el usuario).
- **No empezar a implementar nada hasta que el usuario lo pida.** Primero conversar, proponer y dejar decisiones anotadas.
- Fuente de verdad de las decisiones: `docs/REQUISITOS-BACKEND.md`. Si algo cambia, actualizar ese archivo.
- Historia y contexto de la conversación previa (qué se hizo, qué se descartó, cómo prefiere trabajar el usuario): `docs/CONTEXTO-CONVERSACION.md`. Leerlo al empezar.
- Ramas: `main` (producción, no se toca salvo hotfix urgente), `develop` (pruebas) y ramas de trabajo cortas. Se prueba en `develop` antes de llevar a `main`. El contexto inicial (documentación y maqueta) va directo en `develop`; **desde el paso 1 del plan, siempre en ramas de trabajo**.
- Nunca guardar claves en el repo. Usar variables de entorno y un `.env.example` sin valores.
- Idioma de los textos de la interfaz: español (Paraguay).

## Stack previsto
Next.js + TypeScript en Vercel y Supabase. El detalle del stack (correos, anti-bot, límites de pedidos, tareas programadas) está en `docs/REQUISITOS-BACKEND.md`, que es la fuente de verdad; no se repite acá.

## Resolución de la barbería (multi-barbería)
La barbería se resuelve (por host, por ruta `/b/<slug>` o por variable de entorno) **en un único lugar del código**. En local: `filo.localhost:3000`. Detalle y reglas de subdominios en los requisitos.

## La maqueta (punto de partida del front)
`maqueta/index.html` (+ `maqueta/img/`, en la raíz del repo) es una maqueta de un solo archivo HTML/CSS/JS, ya aprobada visualmente por el cliente. Hay que **conservar su diseño, textos y comportamiento visual**, pero **no su lógica**: la maqueta calcula todo en el navegador y guarda en `localStorage`.

Qué muestra la maqueta:
- Portada de bienvenida animada con botón "¡Reservar ya!".
- Reserva en dos pasos: 1) servicios agrupados en desplegables por categoría (los hay sin categoría) y un ticket con el total y el botón "Último paso"; 2) barbero, día (calendario desplegable) y horario, datos del cliente y "Confirmar turno". La reserva se envía opcionalmente por WhatsApp a la barbería.
- Cierre de la reserva: pantalla de éxito con enlace para cancelar o reprogramar (Copiar, correo opcional que no se guarda) y página del enlace del turno (`/turno/<código>` en producción) con Cancelar y Reprogramar. Detalle en `docs/CONTEXTO-CONVERSACION.md`.
- Pie de página con datos del negocio, Instagram y WhatsApp con enlace. (Cambio aprobado en el paso 4: el pie suma "Acceso para el equipo" y el botón del panel del encabezado ya no lo ven los clientes; se llama "Panel" y solo aparece en dispositivos donde alguien del equipo ingresó.)
- Panel del dueño con pestañas: Resumen, Agenda, Caja, Equipo, Servicios (categorías, fotos, alta en ventana emergente), Reportes, Mi negocio, Configuración (colores, tipografía, pantalla de bienvenida día/noche, fotos de inicio). Los cambios del panel se editan en una copia y se aplican al tocar Guardar.
- Maqueta publicada: https://claude.ai/artifact/EdqqZRf93ATbqXK25pBE2d
- La carpeta `maqueta/` se queda como referencia hasta terminar la migración.

## Lógica de la maqueta que se mueve al back
Horarios libres, solapamientos, anticipación mínima y máxima, cierres y feriados, precio y duración del turno, límites por IP y teléfono, estados del turno, permisos por rol, comisiones, caja y reportes, guardado de la configuración y los datos de ejemplo (que pasan a ser datos de prueba en la base).

## Lógica mínima que se queda en el front
Estado de la interfaz (paso actual, desplegables abiertos, elecciones), formato de precios, fechas y teléfonos, avisos rápidos de formularios (solo ayuda de uso, no seguridad), dibujar calendario y grilla con lo que responde el back, aplicar colores y letras guardados, y la copia de edición del panel hasta tocar Guardar. El total del ticket puede sumarse en pantalla como referencia; el back recalcula al confirmar.

## Plan de trabajo
1. Migrar el front a Next.js + TypeScript con datos de prueba, usando una **capa de datos separada** (las pantallas piden datos a un cliente de API; al principio responde una versión de prueba, después la API real).
2. Diseñar la base: barberías, usuarios y roles, barberos, horarios, cierres y feriados, categorías, servicios, turnos, módulos, movimientos de caja. Restricción de exclusión para solapamientos, reglas RLS y pruebas de esas reglas.
3. Back: horarios libres, reservar (el horario se toma recién al confirmar, sin reserva temporal), cancelar y reprogramar con enlace, límites, anti-bot, correos.
4. Login con roles, invitación a barberos, verificación en dos pasos, modo soporte.
5. Conectar el front al back real, agenda en tiempo real y correos al dueño.
6. Panel de plataforma: altas de barberías, estados de pago con 2 días de gracia, módulos, tareas diarias.
7. Pruebas de carga (200 personas), de concurrencia (5 pidiendo el mismo horario) y de aislamiento entre barberías; despliegue pasando por `develop`.
8. Barbería piloto.

## Dónde quedamos (actualizar al cerrar cada paso)
Si alguien pregunta "¿qué queda por hacer?", responder con esto (corto) y confirmar con la persona antes de empezar.
- **Hecho y en `develop`:** pasos 1, 2, 3 (parte 1) y 4 (último: PR #6, 29/12/2026).
- **En curso: paso 5, conectar el front a la base real**, en 4 partes (ver "Paso 5" en `docs/REQUISITOS-BACKEND.md`). **Parte 1, reserva del cliente** (rama `feat/conectar-reservas`): lista y probada; **falta el PR a `develop`**. Siguen: 2) Agenda, Caja, Resumen y Reportes; 3) edición del panel, fotos, cierres y feriados; 4) avisos.
- Ya usan la base real: la reserva y el enlace del turno (`src/data/http` → `src/server/public-api.ts`), el ingreso, Mi cuenta y "Cuentas del panel". El resto del panel sigue con los **datos de prueba del navegador** (`src/data/mock`, elegidos en `src/data/panel.ts`).
- **Cómo encarar las partes 2 y 3:** implementar `ApiClient` (`src/data/api.ts`) contra la base, desde el servidor con `@supabase/ssr` (la sesión de la persona, no la clave de servicio), y cambiar la elección en `src/data/panel.ts`, sin rehacer pantallas. La lógica ya está en funciones de la base (`docs/MODELO-DE-DATOS.md`); lo pendiente está marcado con **"Falta (paso 5)"** en `docs/REQUISITOS-BACKEND.md` (desactivar barbero con la lista "sin lugar", eliminar barbero, agenda en tiempo real, correos al dueño). La agenda se actualiza consultando al servidor cada 15 segundos (sin Realtime ni token en el navegador).
- **Bloqueado:** paso 3 parte 2 (Turnstile, Upstash, Resend) hasta que se creen esas cuentas; preguntar antes.
- **Paso 6, panel de plataforma** (no depende del 5: se puede hacer en paralelo): ruta protegida para los admins dentro de la misma app; alta de barberías (crea la cuenta del dueño con la clave de servicio, solo en el servidor), fecha "activa hasta" con 2 días de gracia y corte, módulos por barbería, entrar en modo soporte desde ahí y quitarle la verificación a un admin. Tareas diarias con `pg_cron`. Detalle en "Modelo de negocio (multi-barbería)" de los requisitos.
- **Paso 7, pruebas y despliegue** (después del 5 y el 6): carga (200 personas), concurrencia (5 pidiendo el mismo horario) y aislamiento entre barberías; límite de ingresos por IP. Recién ahí se suben las migraciones a la nube (`supabase link` + `db push`, parado en `develop`); **desde la primera subida, solo migraciones nuevas** (hoy todavía se pueden editar). Claves de producción solo en Vercel. Necesita el dominio.
- **Paso 8, barbería piloto:** lo coordina el equipo con el cliente; no es de código.
- **Faltan datos del equipo** (preguntar, no inventar): dominio y nombre de la app, qué incluye el módulo de caja, feriados de 2028.

### Cómo se trabaja cada paso (igual que hasta ahora)
1. Conversar el alcance y anotar las decisiones en `docs/REQUISITOS-BACKEND.md` antes de implementar.
2. **Rama nueva desde `develop` actualizado:** `feat/<tema>` (por ejemplo `feat/conectar-front`).
3. "Reiniciar con datos de prueba" (o `npx supabase db reset`, solo local; **nunca** `--remote`) y `npm run db:test` para partir de algo que pasa.
4. Cada regla nueva de la base lleva sus pruebas pgTAP. Antes de dar algo por hecho: `npm run check`, `npm run db:test` y probarlo en el navegador (escritorio y celular, día y noche). Al final, dejar un paso a paso para que la persona lo pruebe.
5. Commit con el formato `[DEV] tarea N. Título.` y una lista corta de lo hecho. Commits y push los hace la persona (si pide que los haga Claude, sin firma).
6. PR de la rama hacia `develop`. **La rama no se borra** después del merge: queda abierta por si hace falta corregir algo.
7. Al cerrar el paso, actualizar esta sección "Dónde quedamos".

## Decisiones clave (detalle en docs/REQUISITOS-BACKEND.md)
- ⚠️ **El token de sesión NUNCA se guarda en `localStorage` ni `sessionStorage` del front.** La sesión la maneja el back con una cookie `HttpOnly` + `Secure`. Ojo: el cliente de Supabase para el navegador usa `localStorage` por defecto; usar `@supabase/ssr` del lado del servidor. Regla fija al principio de `docs/REQUISITOS-BACKEND.md`.
- Roles: cliente (sin login), barber, owner, admin de plataforma (3 personas). Verificación en dos pasos con app y QR (TOTP de Supabase, gratis), opcional para todos (admins incluidos). Cajero: más adelante, solo si lo piden.
- Grilla de horarios de 15 minutos; anticipación mínima de 45 minutos; pausa de limpieza interna; cancelar hasta 1 hora antes (o dentro de los 10 minutos de haber reservado); máximo 2 turnos activos por teléfono y 2 reprogramaciones por turno.
- Estados del turno: confirmado, atendido, no se presentó, cancelado (sin "en espera": el horario se toma al confirmar). Desde el panel solo se eliminan turnos cancelados, con confirmación. "Cobrado" no es un estado: es una venta de caja vinculada al turno (solo con el módulo de caja).
- Modo soporte: solo lectura por defecto, con registro mínimo de ingresos (no es auditoría).
- Feed de actividad del panel: lista operativa del día calculada de turnos y caja, sin tabla propia.
- Sin verificación del teléfono por código, sin login con Google, sin registro de auditoría en el plan base.
- Caja, comisiones, adelantos y reportes son un módulo extra de pago. En la maqueta se ven, en producción no vienen en el plan base.
