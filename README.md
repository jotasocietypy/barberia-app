# Barbería App

Web app de turnos para barberías. Se vende a varias barberías con mensualidad: una sola base compartida y un subdominio por barbería (`filo.dominio`, `otra.dominio`…).

## Estado del proyecto

En desarrollo. **Paso 1 terminado:** el front está migrado a Next.js + TypeScript y funciona completo con **datos de prueba guardados en el navegador** (todavía no hay base de datos). Lo siguiente es diseñar la base en Supabase (paso 2).

El plan completo y las decisiones tomadas están en [`docs/REQUISITOS-BACKEND.md`](docs/REQUISITOS-BACKEND.md) (fuente de verdad) y el contexto de cómo se llegó a ellas, en [`docs/CONTEXTO-CONVERSACION.md`](docs/CONTEXTO-CONVERSACION.md).

## Cómo levantarlo

### Requisitos

- **Node.js 20.9 o más nuevo** (se probó con Node 26). Para ver tu versión: `node -v`.
- **Git**.
- Para el botón ▶ de PyCharm: **PyCharm Professional** (la edición Community no trae soporte de Node ni de npm). También sirve WebStorm o IntelliJ IDEA Ultimate.

### Con PyCharm (recomendado)

El repo trae las configuraciones de ejecución en la carpeta `.run/`, así que aparecen solas al abrir el proyecto.

1. Cloná el repo y abrí la carpeta en PyCharm.
2. La primera vez, indicale dónde está Node: **Settings → Languages & Frameworks → Node.js → Node interpreter** (elegí el Node instalado en tu máquina).
3. Arriba a la derecha, en el selector de configuraciones, elegí una y tocá ▶:

| Configuración | Para qué | Qué hace |
|---|---|---|
| **Barbería · Dev (localhost:3000)** | Programar día a día. | `npm run dev`. La primera vez instala las dependencias sola (`node_modules`). Al guardar un archivo, el navegador se actualiza solo. |
| **Barbería · Producción local (localhost:3000)** | Ver cómo anda de verdad: fluidez de animaciones, velocidad, visto bueno antes de subir algo. | `npm run preview`: compila la versión optimizada y la levanta. No se actualiza al editar: hay que volver a ejecutarla. |
| **Barbería · Verificar (tipos + lint)** | Antes de hacer commit. | `npm run check`: revisa tipos de TypeScript y reglas de ESLint. Tiene que terminar sin errores. |
| **Barbería · Build de producción** | Confirmar que compila como en Vercel. | `npm run build`. |

4. Abrí **http://localhost:3000** (o **http://filo.localhost:3000**, ver abajo).

> **Dev** y **Producción local** usan el mismo puerto (3000): cortá una (■) antes de levantar la otra.

### Sin PyCharm (desde la terminal)

```bash
npm install        # solo la primera vez (o cuando cambie package.json)
npm run dev        # modo desarrollo → http://localhost:3000
npm run preview    # versión de producción en local
npm run check      # tipos + lint
```

### Variables de entorno

Por ahora no hace falta ninguna. Si querés cambiar algo, copiá `.env.example` a `.env.local` y completalo. **Nunca** se suben claves al repo: `.env.local` está ignorado por git.

| Variable | Para qué | Valor por defecto |
|---|---|---|
| `NEXT_PUBLIC_DEFAULT_TENANT` | Barbería que se muestra cuando la dirección no trae subdominio. | `filo` |

## Qué vas a ver

| Dirección | Pantalla |
|---|---|
| `/` | Portada de bienvenida animada con "¡Reservar ya!". |
| `/reservar` | Reserva, paso 1: servicios y ticket con el total. |
| `/reservar/ultimo-paso` | Reserva, paso 2: barbero, día, horario y datos del cliente. |
| `/turno/<código>` | Página del enlace del turno: cancelar o reprogramar. |
| `/panel` | Panel del dueño: Resumen, Agenda, Caja, Equipo, Servicios, Reportes, Mi negocio y Configuración. |

### La barbería y el subdominio

La barbería se elige por el subdominio, igual que en producción: **http://filo.localhost:3000** muestra la barbería "filo". Los navegadores modernos resuelven `*.localhost` solos, sin tocar nada. En `http://localhost:3000` (sin subdominio) se usa `NEXT_PUBLIC_DEFAULT_TENANT`.

### Los datos de prueba

Hasta que exista la base (pasos 2 a 5), los datos de ejemplo (servicios, barberos, turnos, caja) se generan y se guardan **en el navegador** (`localStorage`). Eso significa:

- Cada navegador y cada computadora tiene **sus propios datos**: lo que reservás vos no lo ve tu compañero.
- Dev y Producción local comparten los datos, porque usan la misma dirección.
- Para empezar de cero: herramientas del navegador (F12) → *Application* → *Local Storage* → borrar las claves `filo.mock.*` y recargar.

## Estructura del repo

```
src/
  app/        Rutas (cada carpeta es una dirección) y el marco común (layout.tsx)
  modules/    Pantallas por módulo: landing, booking, appointment, panel (una carpeta por pestaña), shared
  core/       Contrato de datos (types.ts) y reglas por defecto (constants.ts)
  data/       Capa de datos: api.ts (qué se puede pedir) y mock/ (versión de prueba en el navegador)
  lib/        Utilidades: fechas, precios, teléfonos, tema, y tenant.ts (resolución de la barbería)
  styles/     CSS de la maqueta aprobada por el cliente
public/       Archivos servidos tal cual (fotos de ejemplo)
scripts/      ensure-deps.mjs: instala dependencias si faltan antes de `npm run dev`
.run/         Configuraciones de ejecución compartidas de PyCharm
docs/         Requisitos y contexto del proyecto
```

Las pantallas **nunca** calculan reglas de negocio ni leen la base directamente: piden todo a un cliente de API (`src/data/api.ts`). Hoy responde la versión de prueba; cuando esté el back, se cambia la implementación en `src/data/index.ts` y las pantallas no se tocan.

Se generan solos y se pueden borrar sin miedo (no se suben a git): `node_modules/`, `.next/` y `tsconfig.tsbuildinfo`.

## Tecnologías

- **Front y back:** Next.js 16 (App Router) + React 19 + TypeScript, desplegado en Vercel.
- **Base de datos, login, fotos y tiempo real:** Supabase (PostgreSQL), a partir del paso 2.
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
