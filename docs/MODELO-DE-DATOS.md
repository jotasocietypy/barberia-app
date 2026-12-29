# Modelo de datos (pasos 2 y 3)

Resumen de la base de datos tal como quedó en `supabase/migrations/`. Las decisiones de negocio están en
`docs/REQUISITOS-BACKEND.md` (fuente de verdad); este archivo explica **cómo se tradujeron a tablas**.
Si algo se contradice, manda el de requisitos y este se corrige.

## Reglas que valen para todas las tablas
- **`tenant_id` en todo** lo que pertenece a una barbería. Las claves foráneas son **compuestas** `(id, tenant_id)`:
  la propia base impide que un turno apunte a un barbero de otra barbería.
- **RLS activada en todas las tablas** (hay una prueba que falla si falta alguna) y **permisos explícitos**: ninguna tabla
  nueva queda expuesta por defecto. Quien no inició sesión (`anon`) no lee ninguna tabla, salvo `holidays`.
- **Los clientes no leen tablas.** Lo público (servicios, barberos, horarios) lo sirve el servidor de Next.js con la clave de
  servicio; lo único que se llama sin sesión es `public_busy_intervals` (rangos ocupados, sin datos personales).
- Dinero en guaraníes enteros (`bigint`). Horas en `timestamptz`. Horario semanal en minutos desde la medianoche.
- Identificadores en inglés (igual que `src/core/types.ts`); textos y comentarios en español.

## Tablas

| Grupo | Tabla | Qué guarda |
|---|---|---|
| Plataforma | `tenants` | Una fila por barbería: slug, estado de pago (`active` / `grace` / `suspended`), "activa hasta", días de gracia propios |
| | `platform_settings` | Una fila: días de gracia por defecto (2) |
| | `reserved_slugs` | Nombres que no se pueden usar como dirección (`www`, `admin`, `api`…) |
| | `modules`, `tenant_modules` | Catálogo de módulos (hoy solo `cash`) y cuáles tiene cada barbería |
| | `platform_admins` | Los admins de plataforma (siempre ≥ 2 activos) |
| | `support_sessions` | Registro mínimo de ingresos en modo soporte (quién, cuándo, a qué barbería) |
| Configuración | `tenant_settings` | Negocio, apariencia y reglas de reserva de cada barbería (1 a 1 con `tenants`) |
| Acceso | `roles`, `permissions`, `role_permissions` | Qué es cada rol y qué puede hacer (**son datos, no código**) |
| | `memberships` | La cuenta de cada persona: a qué barbería pertenece, con qué rol, y qué barbero es (si atiende) |
| Equipo | `barbers`, `barber_hours` | Barberos (se desactivan, no se borran) y su horario semanal |
| Catálogo | `categories`, `services` | Categorías y servicios (el servicio se borra "lógicamente": `deleted_at`) |
| Días sin atención | `holidays` | Feriados de referencia por país (hoy Paraguay 2027) |
| | `closures` | Cierres: vacaciones, un día puntual… de toda la barbería o de un barbero |
| | `day_openings` | Día abierto a propósito: un feriado o un día que normalmente está cerrado |
| Turnos | `appointments` | El turno, con la **restricción de exclusión** contra solapamientos |
| | `appointment_lines` | Copia de cada servicio del turno (nombre, precio, duración de ese momento) |
| Caja (módulo) | `cash_movements` | Ventas, gastos y adelantos. No se borran: se anulan |

## Turnos y solapamientos
- Un turno guarda `starts_at`, `ends_at` y `blocked_until` (= fin + pausa interna de limpieza). La base bloquea el rango
  `[starts_at, blocked_until)` **por barbero** (`appointments_no_overlap`).
- Cuentan como ocupados: `confirmed` y `attended`. **Liberan** el horario: `cancelled` y `no_show`. No hay estado "en espera":
  el horario se toma recién al confirmar la reserva (decisión del paso 3).
- Si dos personas piden el mismo horario, la base acepta una y a la otra le da el error `23P01` ("horario ocupado"). Lo verifican
  las pruebas de la base y, con 5 pedidos simultáneos de verdad, las del servidor (`src/server/booking.test.ts`).
- **Reprogramar** es un `UPDATE` del mismo turno: si el horario nuevo está ocupado, falla y el turno conserva el suyo.
  El enlace (`code_hash`) se conserva.
- **Días pasados de la agenda** (decisión tomada): se pueden ver. Sobre un turno pasado se puede marcar atendido / no se presentó
  y cobrar; **no** se puede cancelar ni cargar un turno de mostrador en una fecha pasada (eliminar, solo si está cancelado). Estas dos prohibiciones las
  aplican las funciones del panel (paso 3): no dejan cancelar, reprogramar ni cargar un turno cuya hora ya llegó.

## Funciones de reserva (paso 3)
Todas las reglas de horario están **una sola vez**, en la base. La lista de horarios y la validación al reservar usan las mismas
funciones, así nunca se ofrece un horario que después no se pueda tomar. Errores: `raise exception '<código>'` con el texto para
mostrar en `detail` (códigos de `ApiError`: `slot_taken`, `closed`, `too_soon`, `too_far`, `invalid`, `not_found`, `not_allowed`,
`limit_reached`).

| Función | Quién la llama | Qué hace |
|---|---|---|
| `get_open_days`, `get_availability` | servidor | Días con atención y horarios del día (con feriados, cierres, días abiertos, anticipación, pausa). |
| `create_booking` | servidor | Reserva en una sola operación: valida, controla el máximo por teléfono y toma el horario. "El primero libre" prueba barbero por barbero. |
| `get_appointment_by_code`, `cancel_by_code`, `reschedule_by_code` | servidor | La página del enlace (`/turno/<código>`). |
| `create_counter_appointment`, `cancel_appointment`, `reschedule_appointment`, `delete_appointment` (solo cancelados) | panel, con sesión | Cada una comprueba el permiso con `has_permission`. |
| `my_panel_access(slug)` | panel, con sesión | Rol, barbero vinculado y permisos vigentes de la cuenta en esa barbería (para mostrar u ocultar). Sin fila = sin acceso. Un admin de plataforma recibe una fila con rol `support` y `is_support`. |
| `mfa_ok()` | interna | La sesión pasó el código de la app (token `aal2`), o la cuenta no tiene la verificación activada. La usan `is_active_member`, `has_permission` e `is_platform_admin`. |
| `needs_second_step(user)` / `session_verified()` | interna | Si la cuenta activó la app (tiene un factor TOTP verificado en `auth.mfa_factors`) / si el token de la sesión dice `aal2`. Igual para todos, admins incluidos. |
| `my_second_step()` | con sesión | Para la pantalla: si hace falta el código de la app y si esta sesión ya lo pasó. |
| `issue_account_code(user, session, purpose, new_email)` | solo servidor | Crea un código de 6 cifras para confirmar un correo nuevo (`email_change`; 1 por minuto, 6 por hora) y lo devuelve para mandarlo por correo. Guarda solo el hash. |
| `verify_account_code(purpose, code)` | con sesión | 'ok' / 'wrong' / 'expired' (5 intentos, 10 minutos), para confirmar el correo nuevo. |
| `mail_allowed(key)` | solo servidor | Límite de correos que cualquiera puede pedir (recuperar contraseña, reenviar invitación). |
| `deactivate_barber(barber)` | panel, `team.manage` | Desactiva al barbero y su cuenta, y reparte al azar sus turnos futuros entre los barberos libres. Devuelve los que quedaron sin lugar. |
| `team_accounts(tenant)` | panel, `users.manage` | Cuentas de la barbería: correo, rol, barbero, activa, pendiente (nunca ingresó), verificación, si es la propia. |
| `validate_new_member(tenant, email, role, barber)` | solo servidor (service_role) | Valida una invitación antes de mandar el correo. |
| `set_membership_active(membership, active)` | panel, `users.manage` | Desactivar o reactivar una cuenta (sin dejar la barbería sin dueño, sin desactivarse a uno mismo). |
| `mfa_reset_target(membership)` | panel, `users.manage` | Controla que se pueda quitar la verificación con app de esa cuenta (perdió el celular; nunca la propia) y devuelve el usuario. El servidor borra el factor en Auth. |
| `support_enter(slug)` | admin de plataforma (con el código, si lo activó) | Registra el ingreso en `support_sessions`. |
| `support_set_edit(slug, minutos)` | admin en soporte | Abre la edición por 1 a 60 minutos (0 la cierra). Guarda `support_sessions.edit_until`. |
| `barber_day_window`, `shop_day_window`, `slot_candidates`, `services_minutes` | internas | Horario de un barbero/del local en una fecha, validación del pedido y duración. |

"Servidor" = el código de `src/server/` con la clave de servicio (nunca el navegador). Ese código solo valida la forma de los
datos, genera el código del enlace, normaliza el teléfono y traduce las respuestas a los tipos de las pantallas.

## Seguridad: quién puede qué

### Una sola pregunta: ¿tiene el permiso?
Las políticas RLS **nunca preguntan "¿es owner?"**; preguntan `has_permission(tenant, 'permiso')`. Esa función mira el rol de la
cuenta, que la cuenta esté activa, que la barbería esté al día (`active` o `grace`) y que tenga el módulo del permiso.

- **Dueño** (`owner`): todos los permisos. **Barbero** (`barber`): su agenda, marcar atendido / no se presentó, ver el teléfono
  y su propia caja (con el módulo de caja).
- **Lectura**: el equipo de una barbería la lee si está al día. Una barbería **suspendida** solo deja ver su propia fila de
  `tenants` (para mostrar el aviso de pago); el resto devuelve vacío.
- **Escritura desde el panel**: catálogo, equipo, configuración, cierres y caja, con el permiso correspondiente. Los **turnos**
  se crean, cancelan y reprograman desde el servidor (clave de servicio); desde la sesión del panel solo se marca
  atendido / no se presentó. Las **cuentas** (altas, bajas, cambios de rol) también las hace el servidor.
- **Las reglas que fija la plataforma** (límite de turnos por teléfono, reprogramaciones, plazos de cancelación) y el estado de
  pago no las puede cambiar el dueño: están protegidas con permisos por columna.
- **Admin de plataforma**: si activó la verificación, solo cuenta cuando la sesión pasó el código de la app (`mfa_ok()`, token `aal2`);
  la verificación es opcional también para los admins. Lee todo; edita una
  barbería solo con la edición de soporte activada (`support_set_edit`, hasta 60 minutos).
- **Salvaguardas**: no se puede desactivar ni borrar al último dueño de una barbería; siempre hay ≥ 2 admins de plataforma activos.

### Cómo agregar un rol nuevo (por ejemplo, "cajero")
**No hace falta tocar tablas, políticas ni funciones.** Se escribe una migración nueva solo con datos:

```sql
insert into public.roles (code, name, description) values ('cashier', 'Cajero', 'Cobra y ve la caja');
insert into public.role_permissions (role_code, permission_code) values
  ('cashier', 'agenda.view_all'), ('cashier', 'cash.view_all'), ('cashier', 'cash.charge'), ('cashier', 'cash.void');
```

Después, el servidor crea la cuenta con `role_code = 'cashier'`. La prueba `04_roles_permissions.test.sql` hace exactamente esto
y comprueba que el cajero ve y registra la caja pero no edita servicios ni marca atendidos.

- Si el rol atiende clientes, marcá `requires_barber = true` en `roles` y la cuenta tendrá que vincularse a un barbero.
- Si el rol necesita un **permiso nuevo**, se agrega una fila a `permissions` (con su `module_code` si depende de un módulo) y se
  usa `has_permission(tenant_id, 'permiso.nuevo')` en la política que corresponda.
- Si la política de una tabla nueva tiene que respetarlo, se escribe con `has_permission` (no con nombres de rol).
- Un **módulo nuevo** (por ejemplo `loyalty`) es una fila en `modules`; los permisos que lo usan llevan `module_code = 'loyalty'` y
  desaparecen solos para las barberías que no lo contrataron.
- Roles **distintos por barbería** (propios de un cliente): hoy los roles son globales. Cuando haga falta, se agrega un
  `tenant_id` opcional a `roles` sin romper nada de lo existente.

## Datos de prueba y feriados
- **`supabase/seed.sql`** (solo local, nunca se sube): Barbería Filo con los datos de la maqueta, 14 días de historial y su caja.
  Cuentas de prueba: `owner@filo.test` (dueño) y `nico@filo.test` (barbero), contraseña `filo-local-1234`.
- **Feriados de Paraguay 2027** van en una migración (son datos de referencia que también necesita producción). Para 2028 se agrega
  otra migración con su lista. Un feriado queda **cerrado por defecto** hasta que el dueño lo abre (`day_openings`).

## Qué NO está en este paso
Se hace en los pasos siguientes: límite de pedidos por IP (Upstash), anti-bot (Turnstile) y correos (Resend), que esperan
las cuentas (paso 3); login y sesión por cookie `HttpOnly` (paso 4); conectar la app a la base y la
agenda en tiempo real (paso 5); panel de plataforma y tareas de pago (paso 6); pruebas de carga y de concurrencia real (paso 7).
Las fotos subidas (Storage) se agregan cuando se conecte la subida de imágenes.
