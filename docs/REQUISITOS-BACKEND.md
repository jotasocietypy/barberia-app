# Requisitos del back (acordados; el avance está en "Dónde quedamos" de `CLAUDE.md`)

> ## ⚠️ REGLA FIJA: EL TOKEN DE SESIÓN NUNCA VA EN EL `localStorage`
> **Decisión tomada, no se negocia.** Aplica a todos los roles (dueño, barbero, admin de plataforma).
> - El token de sesión y el de renovación **NO** se guardan en `localStorage`, `sessionStorage` ni en ningún lugar que pueda leer el JavaScript de la página.
> - La sesión la maneja **el back**: el inicio de sesión, la renovación y el cierre pasan por el servidor de Next.js (acciones de servidor y rutas de API), y la sesión viaja en una **cookie `HttpOnly` + `Secure` + `SameSite=Lax`**. El navegador la manda sola, pero el código de la página no puede leerla.
> - **Cuidado con Supabase:** su librería para el navegador guarda la sesión en `localStorage` **por defecto**. No se usa para iniciar sesión desde el navegador. Se usa `@supabase/ssr` del lado del servidor, con las cookies configuradas como `HttpOnly`.
> - **Por qué:** si se cuela código en la página (XSS, una extensión, una librería comprometida), puede leer el `localStorage` y robar la sesión. Una cookie `HttpOnly` no se puede leer desde la página.
> - **Resuelto en el paso 5:** la agenda se actualiza sola preguntándole al servidor cada 15 segundos, sin Realtime en el navegador. Así **ningún token llega a la página**, ni siquiera en memoria.
> - Los datos de prueba del paso 1 (`filo.mock.*` en `localStorage`) no son sesiones y desaparecen al conectar el back real.

## Stack previsto (fuente de verdad)
- Next.js + TypeScript en Vercel. Supabase (Postgres, Auth, Storage, Realtime) en São Paulo. Dos proyectos de Supabase: pruebas y producción.
- Correos con **Resend** (SMTP propio; el envío por defecto de Supabase es solo para pruebas). Anti-bot con **Cloudflare Turnstile**.
- Límite de pedidos (por IP y por teléfono) con **Upstash Redis**: herramienta prevista, a confirmar al implementar.
- Tareas programadas con **pg_cron de Supabase** (no el cron de Vercel).
- Migraciones SQL versionadas en el repo.
- **Alternativas evaluadas y descartadas** (decisión tomada, 2026-12-18): **Django** (necesita un servidor propio y alguien que lo opere; Vercel no sirve para tiempo real; el aislamiento entre barberías quedaría en el código y no en la base) y **Keycloak** (otro servidor propio que mantener; Supabase Auth ya resuelve login, correos de invitación y 2FA). Motivo principal: deploy simple y rápido (git push → Vercel) y poder sumar barberías sin tocar infraestructura.
- **Desarrollo de la base en local** (decisión tomada): CLI de Supabase + Docker Desktop. Cada desarrollador tiene su propia base local, que se crea y se borra con un comando; las migraciones viven en `supabase/migrations/` y se suben después al proyecto de pruebas (y de ahí a producción). Los datos de ejemplo de la maqueta pasan a ser la semilla (`seed`) de la base local.
- **Un solo botón para levantar todo** (decisión tomada, **hecho en el paso 2**: `scripts/ensure-db.mjs`; si Docker no está instalado avisa y sigue, salvo con `--required`): las configuraciones `.run` de PyCharm (Dev y Producción local) abren Docker Desktop si está cerrado, esperan a que el motor responda, levantan la base local de Supabase y recién después la app. Debe funcionar igual en la PC de cualquier compañero, sin rutas fijas de instalación.
- **Orden de trabajo con la base (decisión tomada):** se trabaja **solo en local** (base de Docker) hasta que toda la app esté conectada a ella; recién entonces se prueba todo junto y se suben las migraciones al proyecto de pruebas de la nube (`supabase link` + `db push`, parado en `develop`). Mientras no se haya subido ninguna, las migraciones se pueden editar (cada uno corre `npm run db:reset`); **desde la primera subida, solo migraciones nuevas**. Recomendado: una subida corta de verificación antes de cerrar el paso 3, para detectar diferencias de la nube (versión de Postgres, Auth, correo, `pg_cron`).
- La cuenta de Supabase y los proyectos (pruebas y producción) los crea el usuario antes de empezar el paso 2. Las claves van en `.env.local` de cada uno, nunca en el repo ni en el chat.

## Modelo de negocio: una app, varias barberías (multi-barbería)
- La misma app se vende a varias barberías con **mensualidad**. Cada barbería tiene su propio enlace.
- Solo tienen acceso las barberías que están al día con el pago.
- Todas las tablas llevan el identificador de la barbería (`tenant_id`) y las reglas RLS aíslan los datos: una barbería jamás ve datos de otra. Una sola base compartida.
- Cada barbería tiene su propia configuración (colores, letras, fotos de inicio, textos, WhatsApp, reglas de reserva).
- **Módulos activables por barbería** (según lo que contrate): el plan base incluye reservas, agenda, equipo, servicios, negocio y configuración. **Caja, comisiones, adelantos y reportes son un módulo extra, de mayor precio.**
- Hace falta un **panel de administración de la plataforma** (el tuyo, distinto al del dueño de cada barbería) para crear barberías, activar o suspender el acceso por pago, y activar módulos.
- **Se construye dentro de la misma app Next.js**, en una ruta protegida solo para admins de plataforma. No es el panel de Supabase, que es una herramienta de desarrollo.
- Hay **3 admins de plataforma** (vos y tus compañeros), cada uno con su usuario. **Siempre tiene que haber al menos 2.** Verificación en dos pasos **opcional** también para ellos (decisión del usuario del 18/12/2026, cambia la anterior que la hacía obligatoria): se recomienda activarla porque pueden suspender a todas las barberías, pero no se exige.
- Se sugiere una **barbería demo** con todos los módulos activos para presentaciones.
- Los límites (por ejemplo, 2 turnos activos por teléfono) se cuentan **dentro de cada barbería**, no entre barberías.
- Una cuenta de panel pertenece a una sola barbería.
- **Falta de pago:** **2 días de gracia** y luego se corta el plan. Los días de gracia los configura el admin de plataforma desde su panel (valor general, con posibilidad de ajustarlo por barbería).
- Cada barbería tiene una fecha "activa hasta". Una tarea programada diaria revisa los estados: al vencer pasa a gracia (aviso en el panel del dueño) y pasados los días de gracia queda suspendida. Al suspender: la página pública muestra "no disponible", el panel del dueño solo muestra el aviso para regularizar, los datos y turnos ya tomados no se borran, y al pagar se reactiva.
- **Cobro:** empezar manual (el admin actualiza la fecha "activa hasta"). Pasarela automática más adelante.

### Subdominios y dominio
- **Un dominio propio** (todavía no está comprado y el nombre de la app está pendiente). La app sigue desplegada en Vercel con Supabase; el dominio solo apunta ahí.
- Un **dominio comodín** (`*.dominio`) atiende a todas las barberías: el alta de una barbería es una fila en la base y su dirección (`filo.dominio`) ya funciona. Más adelante, dominio propio por barbería si lo piden.
- La app lee el subdominio para saber de qué barbería se trata, y todas las consultas se filtran por ella. Las reservas de una barbería nunca se mezclan con las de otra.
- **La resolución de la barbería (por host, por ruta o por variable de entorno) se concentra en un único lugar del código.**
- Mientras no haya dominio: en local, `filo.localhost:3000`; en despliegues de prueba, la barbería se resuelve por ruta (`/b/<slug>`) o por variable de entorno.
- Staging con dominio aparte: `*.staging.<dominio>`.
- El dominio propio hace falta **antes de trabajar correos y login** (Resend necesita dominio verificado) y antes de la barbería piloto.
- **Nombre (slug) de la barbería:** minúsculas, números y guiones, de 3 a 30 caracteres, único, con lista de nombres prohibidos (`www`, `admin`, `api`, `app`, `soporte`, `staging`, `mail`, `plataforma`, etc.). Se trata como definitivo.
- Los correos salen desde el dominio de la plataforma, con el nombre de la barbería como remitente.

### Modo soporte
- Los admins de plataforma pueden entrar al panel de cualquier barbería para dar soporte (decisión tomada). Se entra desde el panel de plataforma.
- **Solo lectura por defecto**, con cartel visible de "modo soporte". La edición se activa a propósito.
- Se guarda un **registro mínimo del ingreso** (quién, cuándo, a qué barbería). **No se registran los cambios**: no es una auditoría.

## Roles
- **cliente**: sin login. Solo reserva. Solo ve lo público (servicios, barberos, horarios libres).
- **barber**: con login. Solo ve su agenda y lo propio.
- **owner**: con login. Administrador de su barbería. Puede haber más de uno. Normalmente el dueño es también quien cobra.
- **cajero**: se agrega **después**, solo si un cliente lo pide (normalmente hay uno o ninguno por barbería; el dueño suele ser el cajero). No se desarrolla ahora, **pero la base ya está preparada** (decisión tomada): los roles y sus permisos son **datos** (`roles`, `permissions`, `role_permissions`) y las reglas de seguridad preguntan por permisos, no por nombres de rol. Agregar el cajero u otro rol es una migración de solo inserts, sin tocar tablas ni políticas. Ver `docs/MODELO-DE-DATOS.md`.
- **admin de plataforma**: vos. Fuera del alcance de cada barbería.
- El rol es un dato del usuario (perfil), no está fijo en el código. El owner crea las cuentas de los demás usuarios de su barbería.
- **Alta de barberos:** el dueño crea el usuario con el correo personal del barbero. El barbero recibe una invitación por correo y elige su contraseña. Para esto hace falta Resend con dominio verificado.
- **Solo el owner** cambia precios, servicios, categorías, barberos, horarios, negocio y configuración.

### Cuentas
- **Recuperación de contraseña:** con Supabase Auth y el SMTP propio.
- **Barbero que se va:** se **desactiva, no se borra**. No entra, no recibe reservas nuevas y su historial queda. Antes de desactivarlo se muestran sus turnos futuros para reasignarlos o cancelarlos.
- **No se puede desactivar al último owner** de una barbería.
- **Owner que pierde el acceso** o el dispositivo de la verificación en dos pasos: un admin de plataforma lo restablece, verificando la identidad por otro canal. (Hasta el panel de plataforma, se hace desde Supabase Studio → Authentication → el usuario → borrar su factor.)

## Agenda: días pasados
- La agenda del panel permite elegir **días pasados**, no solo de hoy en adelante (decisión tomada). El dueño ve todos los barberos; el barbero, solo lo suyo.
- **Acciones sobre un turno de un día pasado** (decisión tomada): **sí** marcar atendido / no se presentó (el barbero se suele olvidar y lo hace al día siguiente) y **sí** cobrar (la venta se registra con la fecha real en que se cobra). **No** eliminar/cancelar el turno (ya es historial; si fue un error se marca "no se presentó") y **no** cargar turnos de mostrador en una fecha pasada. Lo aplica el servidor en el paso 3.

## Permisos del barbero
- Puede: ver SU agenda (también días pasados), marcar turnos como **atendido** o **no se presentó**, ver el teléfono del cliente, enviar el recordatorio por WhatsApp.
- Puede ver en SOLO LECTURA su propia caja, sus comisiones y sus adelantos (si la barbería tiene el módulo de caja). Nunca los de sus compañeros.
- NO puede: registrar cobros, cargar turnos de mostrador, ver nada de otros barberos, ni editar servicios, equipo, negocio o configuración.
- Las restricciones van en el back y en la base de datos (RLS). Ocultar pestañas en la pantalla no cuenta como seguridad: la API no debe devolver datos ajenos.

## Reservas del cliente
- Se validan en el back (nunca escritura directa del cliente a la base). Las claves privadas de Supabase solo viven en el servidor, jamás llegan al navegador.
- **Concurrencia:** si 5 clientes piden el mismo horario, gana la primera solicitud que llega y las demás reciben "horario ocupado". Se garantiza en la base con una restricción de exclusión (rango de tiempo por barbero), no solo en el código.
- **Solapamientos:** se bloquean también. Ejemplo: un corte de 60 min de Nicolás a las 17:00 deja sin turno disponible a Nicolás a las 17:30. La restricción solo cuenta turnos activos (confirmado, atendido); un turno cancelado o que no se presentó libera el horario. **Atendido sigue contando** en la exclusión.
- **Antiabuso:** límite de pedidos por IP y por teléfono (Upstash), control anti-bot invisible (Cloudflare Turnstile o similar), y **máximo 2 turnos activos por teléfono**.
- **No** se verifica el teléfono con código (decisión tomada).

### Sin reserva temporal: el horario se toma al confirmar (decisión tomada, paso 3)
- **No se aparta nada al elegir el horario**, por más que el cliente tarde en completar sus datos: el horario queda libre para todos hasta que alguien toca **Confirmar**. Gana el primero que confirma; a los demás les sale "Ese horario se acaba de ocupar. Elegí otro." (Reemplaza la idea anterior de una espera de 5 minutos: así además un bot no puede bloquear horarios eligiéndolos sin confirmar.)
- Por eso **no existe el estado "en espera"** ni hace falta la limpieza cada minuto con `pg_cron`.
- Reservar es **una sola operación atómica** (`create_booking`): valida, controla el límite por teléfono y toma el horario. Si 5 personas confirman el mismo horario a la vez, gana una sola (probado).
- El **código del enlace** lo genera el servidor (20 caracteres aleatorios) al reservar. A la base solo llega su hash.

### Límite de turnos activos por teléfono (máximo 2)
- **Cuentan:** los turnos confirmados que no terminaron.
- **No cuentan:** atendidos, no se presentó, cancelados ni vencidos.
- El teléfono se **normaliza** (solo dígitos, con código de país) antes de contar.
- La exclusión de solapamientos y este límite son reglas distintas: la exclusión sigue contando atendidos.

### Reglas de reserva (configurables por el dueño)
- **Anticipación mínima: 45 minutos.** Un turno tiene que empezar al menos 45 min después de la hora actual. Ejemplo: a las 18:00 no se puede reservar para las 18:30, pero sí para las 18:45. Para que 18:45 exista como horario, la grilla de horarios tiene que ser de 15 min (hoy en la maqueta es de 30 min). **La grilla pasa a 15 min** (decisión tomada), configurable por barbería. Se ofrecen los 4 horarios de cada hora (:00, :15, :30, :45); a medida que se toman turnos, los horarios que quedan solapados dejan de mostrarse.
- **Anticipación máxima:** entre 30 y 60 días (valor inicial sugerido: 30).
- **Pausa entre turnos** para limpieza: **interna**, no se informa al cliente. Valor inicial por barbería, **ajustable por barbero**. Se suma al final del turno (entra en el rango que bloquea la base). Con la grilla de 15 min solo tiene sentido 0 o múltiplos de 15. **Valor por defecto: 0.**

### "El primero libre"
- Por defecto se elige el **barbero menos cargado del día** (cantidad de turnos); los empates se resuelven por orden.
- El dueño puede cambiar el criterio a un **orden de barberos que él define**.
- La elección es **atómica**: el servidor prueba barbero por barbero hasta que la base acepte uno.
- El cliente ve qué barbero le tocó al confirmar.

### Varios servicios por turno
El turno guarda una **copia de cada servicio** (nombre, precio y duración de ese momento), más el **total** y la **duración sumada**.

### Días sin atención
- Los días y horarios de cada barbero (por ejemplo, el domingo cerrado) se mantienen en Equipo.
- Se agrega una tabla de **cierres**: feriados, vacaciones o un día puntual, para toda la barbería o para un barbero, con rango de fechas y motivo.
- **Feriados de Paraguay:** se carga **una sola vez** una lista de referencia, **sin mantenimiento anual a cargo de la plataforma**. No se inventan fechas: la lista la aporta el usuario. **Cargada la de 2027** (13 feriados, migración `holidays_2027`); para otro año se agrega otra migración con la lista que aporte el usuario.
- **Cada dueño decide día por día qué abre y qué no** (incluso abrir feriados, Semana Santa o domingos). **Un feriado queda cerrado por defecto** hasta que el dueño lo abra.
- Los horarios en días de cierre no se ofrecen ni se pueden reservar, y el back lo valida.

## Cancelar y reprogramar (cliente, sin login)
- Cada turno genera un enlace único, largo y aleatorio: `…/turno/<código>`. En la base solo se guarda su hash, no el código. **El enlace apunta al turno, no a la fecha: se conserva al reprogramar.**
- **Pantalla de confirmación:** siempre muestra el enlace con botón Copiar, y un aviso: "Si querés recibirlo por correo, ingresá tu correo".
- **Correo (opcional):** el cliente escribe su correo y el servidor le envía el enlace. El correo **no se guarda**: se usa para ese envío y se descarta. Necesita el dominio propio verificado para que no caiga en spam.
- **WhatsApp a la barbería (opcional, ya existente):** el mensaje que el cliente decide enviar a la barbería incluye también el enlace, así queda guardado en su propio chat. Si no toca ese botón, no se envía nada y el enlace igual se muestra en pantalla.
- Sin API de Meta por ahora: no se envía nada por WhatsApp de forma automática.
- **Si pierde el enlace:** no hay búsqueda por teléfono (sin verificar el teléfono, cualquiera cancelaría turnos ajenos). Escribe a la barbería y el dueño cancela o reprograma desde el panel.
- **La página del enlace** muestra servicio, barbero, día y hora, y los botones Cancelar y Reprogramar. No muestra teléfono ni datos de otros. No se indexa en buscadores, no filtra el código a otros sitios, tiene límite de intentos y deja de servir pasada la hora del turno.
- **Cancelar:** permitido si **(inicio − ahora ≥ 1 hora) o (ahora − creado ≤ 10 minutos)**. Es decir: hasta 1 hora antes del turno, o durante los 10 minutos posteriores a haber reservado aunque falte menos de 1 hora. Pasado eso, escribe a la barbería. Un turno cancelado libera el horario enseguida.
- **Reprogramar:** mismo límite que cancelar, **hasta 1 hora antes del turno original**. El nuevo horario cumple las reglas de siempre (45 min de anticipación, máximo de días, mismos servicios). Es atómico: se toma el horario nuevo y recién ahí se libera el viejo; si el nuevo ya se ocupó, conserva el suyo. **Máximo 2 reprogramaciones por turno.**
- **"No se presentó":** lo marca el barbero (o el dueño).
- **Desde el panel** (implementado en el paso 3, con la sesión de la persona y su permiso): el dueño **carga turnos de mostrador** (sin anticipación mínima, nunca en el pasado, sin límite por teléfono, teléfono opcional), **cancela** (`appointments.cancel`; el horario y el barbero quedan libres enseguida), **reprograma** (`appointments.reschedule`, permiso nuevo del dueño; no gasta las 2 reprogramaciones del cliente) y **elimina** (`appointments.delete`, permiso nuevo del dueño).
- **Eliminar un turno** (decisión tomada, paso 3): **solo se pueden eliminar turnos cancelados**. En la agenda, un turno confirmado tiene el botón **Cancelar** (con aviso de confirmación); el cancelado se ve tenue y tachado y tiene el botón **Eliminar**, que pregunta "¿Seguro que querés eliminar el turno? No vas a poder recuperarlo.". Un turno cancelado de un día pasado también se puede eliminar. Si el turno tuvo movimientos de caja, no se elimina (la caja no pierde historia).
- **Turno que ya empezó** (decisión del paso 3, extiende la de días pasados): desde el panel no se cancela ni se reprograma un turno cuya hora ya llegó, aunque sea de hoy; si el cliente no vino, se marca "no se presentó".

## Estado del turno, cobro y caja
- **Estados del turno:** confirmado, atendido, no se presentó, cancelado (sin "en espera": ver arriba). **"Cobrado" no es un estado.**
- **El cobro es un movimiento de venta de caja vinculado al turno**, y solo existe con el módulo de caja. Lo registra el dueño (o el cajero, cuando exista).
- La agenda muestra "cobrado" si el turno tiene una **venta vigente**. Si la venta se anula, el turno sigue atendido y vuelve a figurar sin cobrar.
- Al cobrar un turno **confirmado**, pasa solo a **atendido**. Un turno **cancelado** o **no presentado** no se puede cobrar.
- **Plan base (sin módulo de caja):** el barbero marca atendido y no hay cobros.
- Los movimientos de caja **no se borran: se anulan**. La propia fila guarda **fecha y motivo** de la anulación. Quedan guardados pero no suman en totales ni reportes.
- Caja, comisiones, adelantos y reportes son un **módulo extra** con mayor mensualidad. **No viene en el plan base**: la barbería final no lo ve ni en pantalla ni en la API, salvo que lo contrate.
- En la **maqueta** sí está visible, para presentarla a clientes. En producción lo tendrán activo los usuarios del equipo (3 personas) y las barberías que paguen el módulo.
- Se define más adelante: reportes, y si ese módulo incluye registro de auditoría (en el plan base no hay auditoría).

## Feed de actividad del panel
- Lista **operativa del día**, calculada a partir de turnos y movimientos de caja. **Sin tabla de registro propia.**
- No incluye entradas tipo "guardó cambios" (eso sería auditoría).
- El barbero ve solo la suya.
- Si la barbería no tiene el módulo de caja, el feed **no muestra** cobros, gastos ni adelantos.

## Notificaciones por nuevas reservas
- **Correo al dueño** por cada reserva (también reprogramaciones y cancelaciones). El barbero puede recibir las suyas.
- Paso 5: **un correo por cada reserva, cancelación o reprogramación, con opción de apagarlo**. El **resumen diario** pasa al paso 6, con las tareas programadas (decisión tomada, 29/12/2026).
- **En el panel, la agenda se actualiza sola** (decisión del paso 5, reemplaza a Supabase Realtime): le pregunta al servidor **cada 15 segundos mientras la pestaña está a la vista**, con aviso sonoro opcional. Un turno nuevo puede tardar esos segundos en aparecer. Si algún día queda corto, se pasa a Realtime sin rehacer pantallas.
- **Primera etapa:** solo correo (uno por aviso) y la agenda que se actualiza sola.
- **Fase posterior (mucho más adelante):** notificaciones push del navegador, instalando el panel en el celular como PWA. Se envían desde el servidor, no desde Supabase directamente. En iPhone requiere instalar la PWA en la pantalla de inicio.
- Sin API de Meta: no hay avisos por WhatsApp.

## Login del panel
- Correo y contraseña. **Sin inicio de sesión con Google** (decisión tomada).
- Verificación en dos pasos **con una app y QR, opcional para todos**: dueño, barberos y admins de plataforma. La activa cada uno (decisión del usuario, 18/12/2026: que no sea un impedimento; se recomienda al dueño y a los admins, pero no se exige). Sin código por correo para ingresar, para no gastar correos.
- Solo entran cuentas creadas por el dueño; nadie se registra solo.
- **La sesión se guarda en el back (cookie `HttpOnly`), NUNCA en el `localStorage` del front.** Ver la regla fija al principio de este archivo.

### Cómo quedó (paso 4, puntos 1 a 3)
- **Pantalla `/ingresar`** con la tarjeta de la maqueta: toma el color principal y las letras de **Configuración**, igual que el resto de la app. Sin sesión, `/panel` manda acá y después vuelve al panel.
- **Ingresar** es una acción del servidor (`src/server/auth/actions.ts`): primero valida la contraseña con Auth **sin** escribir la cookie, después controla que la cuenta tenga acceso a **esta** barbería (la del subdominio) y recién ahí guarda la sesión. Una cuenta de otra barbería ve "Esta cuenta no tiene acceso".
- **Cookie de sesión:** `HttpOnly` siempre, `Secure` en todo host que no sea `…localhost` (en la PC no hay https), `SameSite=Lax`, **sin `Domain`**: cada subdominio (cada barbería) tiene su propia sesión. Comprobado en el navegador: `document.cookie` vacío y nada en `localStorage`.
- **Renovación:** el proxy de Next (`src/proxy.ts`, antes "middleware") renueva el token vencido en cada visita al panel. La página vuelve a preguntarle a Auth quién es (`getUser`), así una sesión cerrada no entra aunque alguien guarde la cookie vieja (probado).
- **Mensaje de error único** "Correo o contraseña incorrectos.": no revela si el correo existe.
- **Roles en la pantalla:** la base dice el rol y los permisos vigentes con `my_panel_access(slug)` (descuenta módulos no contratados y barbería suspendida). Cada pestaña y cada botón se muestran según el permiso. **Barbero:** solo la pestaña Agenda, solo sus turnos, solo "marcar atendido" y "recordar por WhatsApp" (sin cargar, cancelar, eliminar ni cobrar). Ocultar es comodidad: quien protege es la base (RLS y funciones).
- **Cómo entra el equipo** (decisión tomada, cambia la maqueta): los clientes **no ven** el botón del panel en el encabezado. El dueño y los barberos entran por la dirección directa `filo.<dominio>/panel` (que sin sesión muestra el ingreso; conviene guardarla como ícono en el celular) o por el enlace discreto **"Acceso para el equipo"** del pie de página. En un dispositivo donde alguien del equipo ingresó, el encabezado muestra el botón **"Panel"** (antes "Panel del dueño") para volver desde la reserva: lo decide una cookie `equipo=1` sin datos, que no da acceso a nada y se borra al salir.
- **Salir:** cierra solo la sesión de ese dispositivo. Si hay cambios sin guardar, pregunta antes (la misma ventana de siempre).
- **Puente temporal hasta el paso 5:** las pantallas siguen con los datos de prueba del navegador; el barbero de la cuenta se busca por **nombre** en esos datos. Al conectar la base real se usa el id.
- **Pendiente:** límite de intentos por IP con Upstash (Auth ya limita, pero en producción todos los ingresos salen de los servidores de Vercel: revisar ese límite en el paso 7).

### Cómo quedó (paso 4, puntos 4 a 6)
- **Invitaciones** (Equipo → "Cuentas del panel", solo el dueño): correo, rol y barbero vinculado. La base valida **antes** de mandar el correo (`validate_new_member`: correo libre, rol existente, barbero de esta barbería, activo y sin otra cuenta). La cuenta se crea con Auth y se vincula a la barbería; si el vínculo falla, la cuenta se borra (nada a medias). La lista muestra "invitación pendiente" hasta que la persona elige su contraseña, con **Reenviar**.
- **Enlace de los correos** (invitación y recuperar): lleva a `/cuenta/activar` y se confirma con un **botón "Continuar"**, no al abrirlo: los antivirus de correo abren los enlaces y gastarían el de un solo uso (decisión tomada). Vale **24 horas** (`otp_expiry`). Después, `/cuenta/clave`: mínimo **10 caracteres**.
- **Correos** (decisión tomada): los manda la app, no Auth. Auth solo arma el enlace (`generateLink`) y la app manda el correo (`src/server/mail/`) con el **nombre y el color de la barbería**: invitación, recuperar contraseña, código para cambiar el correo y aviso de correo cambiado. Plantillas con tablas y estilos en línea (Mailpit "HTML Check": **~95%**, antes 78%) y versión en texto plano. En local van a **Mailpit** (http://127.0.0.1:54324); en producción a **Resend** (`RESEND_API_KEY` y `MAIL_FROM`). En la nube no hay plantillas que copiar en Supabase; solo agregar `https://*.<dominio>/**` en Redirect URLs.
  - **Costo:** Supabase no manda estos correos (su envío propio es solo para pruebas). Resend tiene un plan gratis (al día de hoy, del orden de 3.000 correos por mes y 100 por día; verificar al contratar) y después uno pago. Ingresar **no** manda correos (la verificación es con la app), así que los únicos correos son invitaciones, recuperar contraseña y cambios de correo: pocos por mes.
- **Recuperar contraseña:** `/ingresar/recuperar`. Siempre responde lo mismo, exista o no el correo. Límite de 1 correo por minuto y 5 por hora por dirección (`mail_allowed`), para que nadie llene el buzón de otra persona.
- **Desactivar / reactivar cuentas** (`set_membership_active`): no se borra nada; no se puede desactivar uno mismo ni dejar la barbería sin dueño activo; no se reactiva un barbero que ya tiene otra cuenta activa. La cuenta desactivada no entra (probado).
- **Desactivar un barbero (decisión tomada):** sus turnos futuros se reparten **solos y al azar** entre los barberos activos que atienden ese día y tienen libre ese horario completo (`deactivate_barber`, todo o nada; la restricción anti-solapamiento sigue siendo la garantía). Los que no entran en nadie quedan en una lista **"sin lugar"** (con el WhatsApp del cliente) para que el dueño le avise. Su cuenta del panel se desactiva también. Al cliente no se le avisa (su correo no se guarda); su enlace del turno ya muestra el barbero nuevo. **Falta (paso 5):** el botón en Equipo y la lista "sin lugar" (Equipo todavía usa los datos de prueba del navegador).
- **Eliminar un barbero (decisión tomada, 29/12/2026):** solo si **no tiene turnos ni movimientos de caja** (por ejemplo, uno cargado por error); se confirma con una ventana y se aplica al tocar Guardar. Si tiene historial, la ventana lo explica y ofrece **desactivarlo**, para no perder turnos ni reportes (en la base lo impiden igual las claves foráneas de `appointments` y `cash_movements`). Ya está en la pantalla con los datos de prueba; **falta (paso 5)** hacerlo en la base: borrar el barbero (sus horarios y cierres se borran en cascada) y desvincular su cuenta del panel si tenía.
- **Verificación en dos pasos con app (decisión tomada, 18/12/2026; reemplaza el código por correo):** se activa en **"Mi cuenta"**: la pantalla muestra un **QR** (y la clave en texto, por si no se puede escanear), se escanea con una app gratis (Google Authenticator, Microsoft Authenticator, 2FAS) y se confirma con el primer código. Desde ahí, al ingresar se pide el **código de 6 cifras de la app** (`/ingresar/codigo`). Es la de Supabase Auth (TOTP): **gratis en todos los planes, sin correos ni SMS** (lo que Supabase cobra aparte es la verificación por SMS/WhatsApp, que no se usa).
  - **La base la hace cumplir** (`mfa_ok()`): si la cuenta tiene la app activada (`needs_second_step`, que mira `auth.mfa_factors`), la sesión tiene que haber pasado el código: Auth lo marca en el token firmado (`aal2`). Mientras tanto la cuenta no tiene permisos ni datos, aunque alguien llame a la API directo. Vale por sesión: otro ingreso pide el código de nuevo.
  - **Desactivarla** (Mi cuenta) pide un código vigente de la app: con la sesión abierta no alcanza.
  - **Si alguien pierde el celular:** el dueño (o un admin en soporte con la edición activada) toca **"Quitar 2 pasos"** en Equipo → Cuentas del panel (`mfa_reset_target` controla el permiso en la base; el servidor borra el factor en Auth). La persona entra con su contraseña y la vuelve a activar si quiere. Nadie se la quita a sí mismo desde Equipo. **Falta (paso 6):** quitársela a un admin de plataforma (no tiene membresía) desde el panel de plataforma; mientras tanto, desde Studio.
  - **Admins de plataforma:** también **opcional** (decisión del usuario). Mi cuenta les muestra que se recomienda. Con la app activada, `is_platform_admin()` exige `aal2`; sin ella, entran con la contraseña.
- **Cambiar el correo de ingreso** (Mi cuenta): pide la **contraseña actual** y un código que llega al **correo nuevo**; al confirmarlo se cambia y se avisa al correo viejo. No acepta un correo que ya tiene cuenta. El correo del **dueño** lo carga el admin de plataforma al dar de alta la barbería (paso 6 del plan); después cada uno lo cambia acá.
- **Una sola sesión por navegador (decisión tomada):** la sesión es una por navegador y por barbería (las pestañas comparten la cookie). Al ingresar con otra cuenta, la sesión anterior **se cierra en Auth** (no solo se pisa la cookie) y las pestañas que tenían el panel abierto muestran **"Se cerró tu sesión"**; al tocar "Entendido" vuelven a la bienvenida. Lo detectan por la marca del equipo, que ahora lleva una etiqueta irreversible de la cuenta (un resumen del id, sin datos). También avisa si se salió desde otra pestaña. Para usar dos cuentas a la vez: ventana de incógnito u otro navegador.
- **Modo soporte:** el admin ingresa en el subdominio de la barbería con su cuenta (`admin@…`) y, si activó la verificación, el código de su app. Entra como **"Soporte"**, en **solo lectura**, con un cartel visible. El ingreso queda en `support_sessions` (quién, cuándo, qué barbería).
  - En solo lectura ve todas las pestañas; las de edición (Equipo, Servicios, Mi negocio, Configuración) se ven bloqueadas y no hay Guardar. La base no le deja cambiar nada (probado).
  - **"Activar edición"** (con confirmación) la abre por **30 minutos** (la base acepta hasta 60) y solo en esa barbería; "Terminar edición" la cierra. Tampoco puede dejar una barbería sin dueño.
  - Hasta que exista el panel de plataforma (paso 6 del plan), se entra escribiendo la dirección de la barbería.

## Paso 5: conectar el front (decisiones del 29/12/2026)
Se hace en cuatro partes, cada una con su rama y su PR:
1. **Reserva del cliente** (`feat/conectar-reservas`): datos públicos, horarios, reservar y la página del enlace.
2. **Día a día del panel:** Agenda, Caja, Resumen y Reportes. Suma el botón **"No se presentó"** y **ver días pasados** en la agenda.
3. **Edición del panel:** Equipo, Servicios, Mi negocio, Configuración y fotos en Storage. Suma la pantalla de **cierres y feriados**, desactivar barbero (lista "sin lugar") y eliminarlo.
4. **Avisos:** agenda que se actualiza sola y correos al dueño.

**Para más adelante** (cuando lo pida la barbería piloto): reprogramar desde el panel, y las pantallas de la pausa de limpieza y del orden de "el primero libre". La base ya lo soporta.

### Cómo quedó la parte 1
- **Un solo punto de entrada público:** `POST /api/public/<acción>` (`src/server/public-api.ts`), más `GET /api/site` con los datos públicos (caché de 1 minuto). El código del enlace viaja en el cuerpo del pedido, no en la dirección de la API. **El anti-bot y el límite por IP van ahí**, antes de cada acción.
- ⚠️ **No publicar la reserva en internet hasta tener Turnstile y Upstash** (paso 3, parte 2).
- **Barbería inexistente o suspendida:** las páginas públicas muestran un aviso; el ingreso y el panel siguen accesibles.
- **"Hoy de … a …"** (portada y pie) tiene en cuenta feriados, cierres y días abiertos a propósito.
- **Correo con el enlace:** se manda al reservar (si el cliente lo puso) o desde la pantalla de éxito. Si falla, el turno queda reservado igual y la pantalla vuelve a ofrecer el envío. No se guarda el correo: para limitar envíos queda, hasta que se limpia (después de 1 día), una huella irreversible. El correo no incluye el nombre que escribió el cliente, para que nadie lo use para mandar mensajes a terceros.
- **Reprogramar** calcula los horarios con la duración que el turno tenía al reservar, aunque el servicio haya cambiado o ya no exista.
- **Hasta terminar las partes 2 y 3, el panel sigue con datos de prueba** (lo avisa en pantalla): no muestra las reservas reales y lo que se edita ahí no se ve en la reserva.
- **Falta (paso 5, parte 3):** fotos subidas (hoy solo se ven las incluidas), que Guardar renueve la caché de los datos públicos, y el título de la pestaña del navegador con el nombre de cada barbería (hoy fijo en "Filo").

## Velocidad y escala
- Hasta 150-200 personas navegando a la vez por barbería.
- Datos públicos (servicios, categorías, barberos, textos) en caché por unos minutos.
- Horarios libres: caché mínimo o ninguno, consulta liviana con índices por barbero y fecha.
- Pooler de conexiones de Supabase (serverless).
- Fotos en Storage, achicadas y servidas por CDN.
- Listas largas (caja, reportes, historial) con paginado y rangos de fecha.

## Seguridad de datos
- RLS en todas las tablas; la caja, comisiones y adelantos del barbero salen de vistas filtradas por su id.
- La API de horarios libres devuelve solo intervalos ocupado/libre, sin nombres ni teléfonos.
- "Atendido" y "no se presentó" los marca el barbero; los cobros los registra solo el dueño.
- Cada servicio del turno guarda su nombre, precio y duración al reservar, así los cambios o borrados posteriores no alteran el historial.
- Datos personales mínimos: nombre y teléfono; el correo, solo si el cliente lo da, y no se guarda.
- Horas guardadas con zona horaria (America/Asuncion).
- Encabezados de seguridad, respaldos automáticos de la base con prueba de restauración.
- **No** habrá registro de auditoría en el plan base (decisión tomada). La única excepción es el registro mínimo de ingresos en modo soporte (ver arriba).

## Flujo de trabajo del repositorio
- Ramas: `main` (producción, no se toca salvo hotfix urgente), `develop` (pruebas) y ramas de trabajo cortas.
- Se trabaja en la rama de trabajo, se lleva a `develop`, se prueba y recién ahí se lleva a `main`.
- **Excepción inicial:** el contexto inicial (`.gitignore`, `CLAUDE.md`, `docs/`, `maqueta/`) va directo en `develop`, porque es solo documentación. **Desde el paso 1 del plan, siempre en ramas de trabajo.**
- La `maqueta/` (raíz del repo, con `index.html` e `img/`) queda como referencia hasta terminar la migración.
- Idea a desarrollar: cada rama con su entorno (Vercel y Supabase de pruebas y de producción).
- Si hace falta, se crean ramas cortas para hotfix, partiendo de `main`, y luego se llevan también a `develop`.
- Objetivo: salir al mercado bien pulido, con pruebas de carga y de concurrencia antes del lanzamiento.

## Pendientes
- **Cuentas de servicios externos** (bloquean el cierre del paso 3): Cloudflare Turnstile (anti-bot), Upstash (límite de pedidos por IP) y Resend (correos, necesita el dominio). El código de reservas ya está listo para ponerlos delante, en las rutas del servidor del paso 5.
- **Feriados 2028 en adelante:** el usuario aporta la lista del año que corresponda.
- **Dominio y nombre de la app:** sin comprar ni definir. Bloquea correos, login y barbería piloto.
- Qué incluye exactamente el módulo de caja (auditoría, reportes).

## Repositorio
- GitHub: `jotasocietypy/barberia-app` (ramas `main`, `develop` y de trabajo).
