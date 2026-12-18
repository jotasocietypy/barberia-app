# Modelo de datos (paso 2)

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
- Cuentan como ocupados: `pending` (espera), `confirmed` y `attended`. **Liberan** el horario: `cancelled`, `no_show` y `expired`
  (espera que venció).
- Si dos personas piden el mismo horario, la base acepta una y a la otra le da el error `23P01`. Esto se verifica en las pruebas;
  la prueba de carga con concurrencia real es del paso 7.
- **Reserva temporal (5 min):** la restricción no puede depender de la hora, así que antes de reservar el servidor llama a
  `expire_pending_holds()` para vencer las esperas pasadas. La limpieza periódica con `pg_cron` se agrega en el paso 3.
- **Reprogramar** es un `UPDATE` del mismo turno: si el horario nuevo está ocupado, falla y el turno conserva el suyo.
  El enlace (`code_hash`) se conserva.
- **Días pasados de la agenda** (decisión tomada): se pueden ver. Sobre un turno pasado se puede marcar atendido / no se presentó
  y cobrar; **no** se puede eliminar/cancelar ni cargar un turno de mostrador en una fecha pasada. Estas dos prohibiciones las
  aplica el servidor en el paso 3 (la base ya no deja cancelar ni crear turnos desde la sesión del panel).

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
- **Admin de plataforma**: solo cuenta si la sesión tiene verificación en dos pasos (`aal2`). Lee todo; no edita datos de una
  barbería (eso lo hace el servidor al activar el modo soporte).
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
Se hace en los pasos siguientes: calcular horarios libres, tomar y confirmar reservas, límites por IP y teléfono, anti-bot,
correos y la limpieza con `pg_cron` (paso 3); login y sesión por cookie `HttpOnly` (paso 4); conectar la app a la base y la
agenda en tiempo real (paso 5); panel de plataforma y tareas de pago (paso 6); pruebas de carga y de concurrencia real (paso 7).
Las fotos subidas (Storage) se agregan cuando se conecte la subida de imágenes.
