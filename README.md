# Barbería App

Web app de turnos para barberías. Se vende a varias barberías con mensualidad: una sola base compartida y un subdominio por barbería (`filo.dominio`, `otra.dominio`…).

## Estado del proyecto

En desarrollo, en el **paso 5: conectar las pantallas a la base**. La **reserva del cliente**, el **ingreso** y las **cuentas del panel** usan la base de Supabase (en local, con Docker). El resto del **panel** (Agenda, Caja, Equipo, Servicios…) todavía usa **datos de prueba guardados en el navegador**. El detalle está en "Dónde quedamos" de [`CLAUDE.md`](CLAUDE.md).

El plan completo y las decisiones tomadas están en [`docs/REQUISITOS-BACKEND.md`](docs/REQUISITOS-BACKEND.md) (fuente de verdad), cómo se tradujeron a tablas en [`docs/MODELO-DE-DATOS.md`](docs/MODELO-DE-DATOS.md) y el contexto de cómo se llegó a ellas, en [`docs/CONTEXTO-CONVERSACION.md`](docs/CONTEXTO-CONVERSACION.md).

## Cómo levantarlo

### Requisitos

- **Node.js 20.9 o más nuevo** (se probó con Node 26). Para ver tu versión: `node -v`.
- **Git**.
- **Docker Desktop** (para la base de datos local). En Windows necesita WSL 2; si la virtualización no arranca, activá la "Plataforma de máquina virtual" de Windows y reiniciá. No hace falta cuenta de Docker. Sin Docker la app abre, pero sin datos: ni la reserva ni el ingreso al panel funcionan.
- Para el botón ▶ de PyCharm: **PyCharm Professional** (la edición Community no trae soporte de Node ni de npm). También sirve WebStorm o IntelliJ IDEA Ultimate.

### Con PyCharm (recomendado)

El repo trae las configuraciones de ejecución en la carpeta `.run/`, así que aparecen solas al abrir el proyecto.

1. Cloná el repo y abrí la carpeta en PyCharm.
2. La primera vez, indicale dónde está Node: **Settings → Languages & Frameworks → Node.js → Node interpreter** (elegí el Node instalado en tu máquina).
3. Arriba a la derecha, en el selector de configuraciones, elegí una y tocá ▶ (hay una guía más completa, paso a paso, en [`docs/CONFIGURACIONES-PYCHARM.md`](docs/CONFIGURACIONES-PYCHARM.md)):

| Configuración | Para qué | Qué hace |
|---|---|---|
| **Barbería · Dev (localhost:3000)** | Programar día a día. | `npm run dev`. Antes abre Docker Desktop si está cerrado y levanta la base local. La primera vez instala las dependencias solo y baja las imágenes de Supabase (varios GB: tarda unos minutos). Al guardar un archivo, el navegador se actualiza solo. |
| **Barbería · Producción local (localhost:3000)** | Ver cómo anda de verdad: fluidez de animaciones, velocidad, visto bueno antes de subir algo. | `npm run preview`: igual que Dev, y después compila la versión optimizada y la levanta. No se actualiza al editar: hay que volver a ejecutarla. |
| **Barbería · Verificar (tipos + lint)** | Antes de hacer commit. | `npm run check`: revisa tipos de TypeScript y reglas de ESLint. Tiene que terminar sin errores. |
| **Barbería · Base de datos · Reiniciar con datos de prueba** | Empezar de cero o aplicar migraciones nuevas. | `npm run db:reset`: borra la base **local**, aplica las migraciones y carga `supabase/seed.sql`. |
| **Barbería · Base de datos · Probar reglas** | Antes de hacer commit si tocaste la base. | `npm run db:test`: corre las pruebas de la base (`supabase/tests/`) y las del servidor de reservas (`src/server/`). |

4. Abrí **http://localhost:3000** (o **http://filo.localhost:3000**, ver abajo).

> **Dev** y **Producción local** usan el mismo puerto (3000): cortá una (■) antes de levantar la otra.
>
> Docker Desktop puede quedar en segundo plano (el icono de la ballena junto al reloj); no hace falta tener su ventana abierta. Para liberar memoria al terminar: `npm run db:stop` y, mejor aún, cerrar Docker Desktop del todo (clic derecho en la ballena → Quit).

### Sin PyCharm (desde la terminal)

```bash
npm install        # solo la primera vez (o cuando cambie package.json)
npm run dev        # modo desarrollo → http://localhost:3000
npm run preview    # versión de producción en local
npm run check      # tipos + lint

npm run build      # compila como en Vercel (Producción local ya lo hace)
npm run db:up      # abre Docker si hace falta y levanta la base local
npm run db:stop    # frena la base local (conserva los datos)
npm run db:reset   # base local desde cero: migraciones + datos de prueba
npm run db:test    # pruebas de la base y del servidor de reservas
npm run test:server  # solo las del servidor (necesita la base local levantada)
npm run db:status  # direcciones de la base local
```

### La base de datos local

Es una copia completa de Supabase corriendo en tu PC con Docker (cada desarrollador tiene la suya). Los datos son de prueba y se pueden borrar y recrear cuando quieras con `npm run db:reset`.

- **Panel para mirar las tablas (Studio):** http://127.0.0.1:54323
- **Base:** `postgresql://postgres:postgres@127.0.0.1:54322/postgres`
- **Cuentas de prueba** (solo existen en tu base local): `owner@filo.test` (dueño) y `nico@filo.test` (barbero), contraseña `filo-local-1234`.
- La estructura vive en [`supabase/migrations/`](supabase/migrations/) y los datos de prueba en [`supabase/seed.sql`](supabase/seed.sql). **Cambios en la base = una migración nueva** (`npx supabase migration new <nombre>`), nunca cambios a mano en el panel.
- Para subir migraciones al proyecto de pruebas en la nube se usa `npx supabase link` y `npx supabase db push`. **Nunca** uses `db reset --remote`: borra la base de la nube.

### Variables de entorno

No tenés que crear nada a mano: al abrir la app con **Dev** (o **Producción local**), si la base local está levantada se completa solo `.env.local` con su dirección y sus claves de demostración (solo agrega lo que falta y nunca toca un `.env.local` que apunte a la nube). **Nunca** se suben claves al repo: `.env.local` está ignorado por git. Para el resto, mirá `.env.example`.

| Variable | Para qué | Valor por defecto |
|---|---|---|
| `NEXT_PUBLIC_DEFAULT_TENANT` | Barbería que se muestra cuando la dirección no trae subdominio. | `filo` |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Conexión con la base para iniciar sesión en el panel (solo el servidor las usa). | Se completan solas en local |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio del servidor de reservas. **Jamás** con `NEXT_PUBLIC_`. | Se completa sola en local |

## Qué vas a ver

| Dirección | Pantalla |
|---|---|
| `/` | Portada de bienvenida animada con "¡Reservar ya!". |
| `/reservar` | Reserva, paso 1: servicios y ticket con el total. |
| `/reservar/ultimo-paso` | Reserva, paso 2: barbero, día, horario y datos del cliente. |
| `/turno/<código>` | Página del enlace del turno: cancelar o reprogramar. |
| `/ingresar` | Ingreso al panel (correo y contraseña). También `/ingresar/recuperar` y `/ingresar/codigo` (verificación en dos pasos). |
| `/panel` | Panel (pide ingresar). Dueño: Resumen, Agenda, Caja, Equipo, Servicios, Reportes, Mi negocio, Configuración y Mi cuenta. Barbero: su Agenda y Mi cuenta. |
| `/cuenta/activar` | Destino del enlace de los correos (invitación y recuperar contraseña). |

**Cuentas de prueba** (contraseña `filo-local-1234`): `owner@filo.test` (dueño), `nico@filo.test` (barbero) y `admin@plataforma.test` (admin de plataforma: entra en modo soporte). La verificación en dos pasos se activa en Mi cuenta con una app de códigos (Google Authenticator, Microsoft Authenticator, 2FAS) escaneando un QR.

**Correos en local:** no salen a internet; caen en **Mailpit**, http://127.0.0.1:54324 (invitaciones, recuperar contraseña y cambio de correo).

### La barbería y el subdominio

La barbería se elige por el subdominio, igual que en producción: **http://filo.localhost:3000** muestra la barbería "filo". Los navegadores modernos resuelven `*.localhost` solos, sin tocar nada. En `http://localhost:3000` (sin subdominio) se usa `NEXT_PUBLIC_DEFAULT_TENANT`.

### Los datos de prueba

La reserva usa los de la base local (se reinician con `npm run db:reset`). En el **panel**, hasta terminar el paso 5, los datos de ejemplo (servicios, barberos, turnos, caja) se generan y se guardan **en el navegador** (`localStorage`). Eso significa:

- El panel **no muestra las reservas reales**, y lo que se edita ahí no cambia la página de reservas.
- Cada navegador y cada computadora tiene **sus propios datos** del panel.
- Dev y Producción local comparten los datos, porque usan la misma dirección.
- Para empezar de cero: herramientas del navegador (F12) → *Application* → *Local Storage* → borrar las claves `filo.mock.*` y recargar.

## Estructura del repo

```
src/
  app/        Rutas (cada carpeta es una dirección) y el marco común (layout.tsx)
  modules/    Pantallas por módulo: landing, booking, appointment, panel (una carpeta por pestaña), shared
  core/       Contrato de datos (types.ts) y reglas por defecto (constants.ts)
  data/       Capa de datos: api.ts (qué se puede pedir), http/ (páginas públicas, base real) y mock/ (panel, de prueba)
  lib/        Utilidades: fechas, precios, teléfonos, tema, y tenant.ts (resolución de la barbería)
  server/     Código que corre SOLO en el servidor (clave de servicio): reservas, código del enlace, errores
  styles/     CSS de la maqueta aprobada por el cliente
public/       Archivos servidos tal cual (fotos de ejemplo)
scripts/      ensure-deps.mjs (instala dependencias si faltan) y ensure-db.mjs (abre Docker y levanta la base local)
supabase/     Base de datos: config.jsonc, migrations/ (estructura y reglas), seed.sql (datos de prueba) y tests/ (pruebas)
.run/         Configuraciones de ejecución compartidas de PyCharm
docs/         Requisitos, modelo de datos y contexto del proyecto
```

Las pantallas **nunca** calculan reglas de negocio ni leen la base directamente: piden todo a un cliente de API (`src/data/api.ts`). Las páginas públicas usan `src/data/index.ts` (la base real, a través de `/api`) y el panel, `src/data/panel.ts` (todavía la versión de prueba).

Se generan solos y se pueden borrar sin miedo (no se suben a git): `node_modules/`, `.next/` y `tsconfig.tsbuildinfo`.

## Tecnologías

- **Front y back:** Next.js 16 (App Router) + React 19 + TypeScript, desplegado en Vercel.
- **Base de datos, login, fotos y tiempo real:** Supabase (PostgreSQL). En local corre con la CLI de Supabase y Docker.
- Detalle del resto (correos, anti-bot, límites de pedidos, tareas programadas) en [`docs/REQUISITOS-BACKEND.md`](docs/REQUISITOS-BACKEND.md).

## Gestión del desarrollo

El proyecto utiliza GitHub para el control de versiones y la colaboración entre desarrolladores.

### Estrategia de ramas

- `main`: producción. No se toca salvo hotfix urgente.
- `develop`: integración y pruebas. Todo pasa por acá antes de ir a `main`.
- Ramas de trabajo cortas (`feat/*`, `fix/*`) que salen de `develop`.

Los cambios se integran mediante Pull Requests. Antes de abrir uno, correr **Barbería · Verificar** (o `npm run check`) y que termine sin errores.

## Equipo

Proyecto desarrollado de manera colaborativa.
