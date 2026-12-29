# Botones de PyCharm (configuraciones de ejecución)

El repo trae 5 configuraciones listas en la carpeta [`.run/`](../.run/). Aparecen solas en el selector de arriba a la derecha de PyCharm al abrir el proyecto: elegís una y tocás ▶ (o ■ para cortarla).

> Necesitás **PyCharm Professional** (o WebStorm / IntelliJ Ultimate) y tener indicado el intérprete de Node en **Settings → Languages & Frameworks → Node.js**. La guía de instalación completa está en el [README](../README.md).

## Las 5 de un vistazo

| Botón | Cuándo usarlo | Qué hace por dentro |
|---|---|---|
| **Barbería · Dev (localhost:3000)** | Para programar, todos los días | `npm run dev` |
| **Barbería · Producción local (localhost:3000)** | Para ver cómo anda de verdad antes de subir algo | `npm run preview` |
| **Barbería · Verificar (tipos + lint)** | Antes de cada commit | `npm run check` |
| **Barbería · Base de datos · Reiniciar con datos de prueba** | Para empezar la base local de cero o aplicar migraciones nuevas | `npm run db:reset` |
| **Barbería · Base de datos · Probar reglas** | Después de tocar la base, antes del commit | `npm run db:test` |

## 1. Dev (localhost:3000)
**Para qué:** programar. Al guardar un archivo, el navegador se actualiza solo.

**Qué pasa al tocarlo, en orden:**
1. Si es la primera vez, instala las dependencias (`node_modules`).
2. Abre **Docker Desktop** si está cerrado y espera a que responda.
3. Levanta la **base de datos local** de Supabase (la primera vez baja varios GB: tarda unos minutos).
4. Completa `.env.local` con la dirección y las claves de la base **local**, si faltan (git lo ignora; nunca toca uno que apunte a la nube).
5. Levanta la app en http://localhost:3000 (también sirve http://filo.localhost:3000).

Si Docker no está instalado, el botón avisa y **sigue igual**: las pantallas públicas andan con los datos de prueba del navegador, pero **en el panel no vas a poder ingresar** (el ingreso usa la base).

**Ojo:** es el modo de desarrollo, más lento que el real. Las animaciones de la portada se ven peor que en producción: para juzgar la fluidez usá el botón siguiente.

## 2. Producción local (localhost:3000)
**Para qué:** ver la app como va a andar de verdad (fluidez de las animaciones, velocidad) y dar el visto bueno antes de subir un cambio.

**Qué hace:** lo mismo que Dev al principio (instala, abre Docker, levanta la base) y después **compila la versión optimizada** y la levanta. Tarda un poco más en arrancar.

**Ojo:** no se actualiza al editar archivos. Si cambiás algo, hay que cortarla (■) y volver a ejecutarla.

> **Dev y Producción local usan el mismo puerto (3000):** cortá una antes de levantar la otra.

## 3. Verificar (tipos + lint)
**Para qué:** confirmar que no rompiste nada **antes de hacer commit**. Revisa los tipos de TypeScript y las reglas de ESLint.

**Resultado esperado:** que termine sin errores. Si falla, no abras el Pull Request hasta arreglarlo.

## 4. Base de datos · Reiniciar con datos de prueba
**Para qué:** dejar tu base de datos **local** como nueva.
- Cuando alguien agregó o cambió una migración y querés aplicarla.
- Cuando los datos de prueba quedaron revueltos.
- Cuando algo se rompió y querés volver a empezar.

**Qué hace:** borra tu base local, ejecuta todas las migraciones desde cero (`supabase/migrations/`) y vuelve a cargar los datos de prueba (`supabase/seed.sql`: Barbería Filo, 4 barberos, turnos, caja).

**Es seguro:** solo toca tu base **local**, que es descartable. No toca la nube.

## 5. Base de datos · Probar reglas
**Para qué:** correr las pruebas automáticas, en dos tandas:
1. **Las de la base** (`supabase/tests/`). Comprueban que una barbería no puede ver los datos de otra, que dos turnos del mismo
   barbero no se pueden pisar, que cada rol (dueño, barbero, cajero…) hace solo lo que le toca, que la caja no se borra
   (solo se anula) y todas las reglas de horarios y reservas (feriados, anticipación, límite por teléfono,
   cancelar y reprogramar).
2. **Las del servidor** (`src/server/*.test.ts`): reservan de punta a punta contra la base local, incluido **5 personas confirmando
   el mismo horario a la vez** (tiene que ganar una sola). Crean una barbería de prueba y la borran al terminar.

**Cuándo:** siempre que toques algo de `supabase/` o de `src/server/`. Tiene que decir `Result: PASS` y, al final, `fail 0`.

## Cosas que no tienen botón (se hacen por terminal)

| Para… | Comando |
|---|---|
| Levantar solo la base de datos, sin la app | `npm run db:up` |
| Frenar la base local y liberar memoria (los datos se conservan) | `npm run db:stop` |
| Ver las direcciones de la base local | `npm run db:status` |
| Compilar como en Vercel | `npm run build` |
| Regenerar los tipos de TypeScript desde la base | `npm run db:types` |

Para liberar aún más memoria al terminar, cerrá Docker Desktop del todo: clic derecho en la ballena junto al reloj → **Quit Docker Desktop**.

## Preguntas frecuentes

**¿Por qué no aparece ningún botón?** Revisá que abriste la carpeta del repo como proyecto y que el intérprete de Node está configurado (ver arriba).

**¿Me dice que no encuentra el comando `docker`?** Instalaste Docker después de abrir PyCharm. Cerrá PyCharm del todo y volvelo a abrir.

**¿Tarda muchísimo la primera vez?** Es normal: se descargan las imágenes de Supabase (varios GB). Las siguientes veces arranca en segundos.

**¿Aparece una configuración que no está en esta lista (por ejemplo `Next.js: debug client-side`)?** La creó PyCharm en tu máquina. Es personal, no viene del repo, y la podés borrar desde **Edit Configurations**.

**¿Cómo agrego un botón nuevo para todo el equipo?** Creá la configuración (tipo npm), marcá **Store as project file** y subí el archivo que aparece en `.run/`.
