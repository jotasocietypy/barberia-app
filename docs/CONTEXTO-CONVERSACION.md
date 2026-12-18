# Contexto de la conversación previa (resumen para continuar el trabajo)

Este documento resume lo hablado en una sesión anterior de Claude (en la nube), donde se construyó la maqueta y se definió el back. No es una transcripción literal sino un resumen de lo importante: qué se hizo, qué se decidió, qué se descartó y cómo le gusta trabajar al usuario. Las decisiones vigentes están en `REQUISITOS-BACKEND.md`; si algo contradice a este archivo, manda `REQUISITOS-BACKEND.md`.

## 1. Origen del proyecto
- El usuario partió de un zip con una maqueta HTML de "Turnos Barbería Filo" y pidió publicarla como artifact para **mostrársela a clientes y hacer pruebas**, con datos de ejemplo de servicios, barberos y reservas. El plan siempre fue después conectarla a una base de datos y subirla a la nube.
- El negocio: una barbería de Asunción, Paraguay. El cliente reserva servicios y elige barbero, día y hora, y la reserva puede enviarse por WhatsApp al local. El dueño administra todo desde un panel.
- El modelo de negocio final: **vender la misma app a varias barberías con mensualidad**, con un subdominio por barbería (ver requisitos).
- El usuario trabaja con 2 compañeros (los 3 serán los admins de la plataforma).

## 2. Qué se hizo en la maqueta (en orden)
1. Datos de prueba: precios en guaraníes (Gs.), 10 servicios, 4 barberos (Nico, Leo, Juanma, Fede), 12 reservas de ejemplo con nombre y teléfono, y turnos de relleno generados por día.
2. Calendario del día: se probó una vista semanal (no gustó); se volvió al **calendario de mes clásico**, cerrado por defecto, que se abre con una animación suave y se cierra al elegir un día.
3. **Reserva en dos pasos:** primero servicios (desplegables por categoría), con el ticket a la derecha y el botón "Último paso"; después barbero, día, horario y datos del cliente, con "Confirmar turno".
4. **Categorías de servicios** creadas por el dueño; un servicio puede no tener categoría (se muestra suelto). Las categorías se **pliegan** (acordeón con flecha grande del color principal). Las del panel también se pliegan; **no se ocultan** (se probó una casilla "Visible" y el usuario dijo que no era eso).
5. Fotos por servicio (varias, subidas desde el panel; no se pidió que fueran visuales en la reserva más que la primera).
6. Alta de servicio en una **ventana emergente** donde se elige la categoría; también hay botón "agregar" dentro de cada categoría.
7. **Botón Guardar** en el panel: aparece arriba, bajo las pestañas, **solo cuando hay cambios**, con "Descartar" y "Guardar". Al salir con cambios pendientes aparece un aviso. El panel edita una **copia** y no aplica nada al resto de la página hasta guardar.
8. **Configuración** (pestaña a la derecha de "Mi negocio"): colores (principal y oscuro), tipografía de títulos y textos, pantalla de bienvenida en modo **día o noche** (aplica SOLO a la pantalla de bienvenida, no a toda la página), fotos de inicio (mostrar u ocultar y elegir cuáles). Hay vistas previas dentro de la pestaña.
9. **Pie de página** configurable en "Mi negocio": dirección, horario de hoy, Instagram y WhatsApp con su logo y enlace (el de WhatsApp abre el chat con un mensaje ya escrito), y un texto adicional. Reemplazó la línea de información que estaba bajo el título.
10. Se quitó el crédito "Fotos de Pexels" de la página de reservas (el usuario dijo que los usuarios finales pondrán sus propias fotos).
11. Se agregó una opción de eliminar servicios individualmente (con doble toque para confirmar), igual que las categorías.
12. **Cierre de la reserva (diseño final, a conservar al migrar a Next.js):**
    - Tras confirmar: pantalla de carga, tilde verde animado, resumen y, al tocar "Listo", se vuelve a "Reservá tu turno" (paso de servicios).
    - En "Tus datos" hay un campo de **correo opcional**: no se guarda, solo sirve para enviar el enlace.
    - La pantalla de éxito muestra el **enlace para cancelar o reprogramar**, con botón Copiar; si no se ingresó correo, ofrece un campo para enviarlo en ese momento. El mensaje opcional de WhatsApp a la barbería incluye el enlace.
13. **Página del enlace del turno** (`#mi-turno-<código>` en la maqueta; en producción `/turno/<código>`): detalle del turno, **Cancelar** (con confirmación) y **Reprogramar** (modo reprogramación sobre el mismo selector, sin pedir datos otra vez).
14. **Reglas ya implementadas en la maqueta** para cancelar y reprogramar: cancelar hasta 1 h antes o durante los 10 min posteriores a reservar; reprogramar hasta 1 h antes y máximo 2 veces. Si no se puede, los botones quedan desactivados con una explicación y un botón para escribir por WhatsApp a la barbería.
    - **Ojo:** la maqueta sigue con grilla de 30 min y sin la anticipación mínima de 45 min. En el producto aplican los requisitos de `REQUISITOS-BACKEND.md`, no la maqueta.

## 3. Modelo de datos que usa la maqueta (útil para diseñar la base)
Todo vive en `localStorage` con claves `filo.*`. Formas principales:
- Servicio: `{id, n (nombre), d (descripción), min (duración), p (precio), cat (id de categoría o ''), ph (fotos), on (activo), del (borrado)}`.
- Categoría: `{id, n}`.
- Barbero: `{id, n, d (especialidad), com (% de comisión), on, hrs[7]}`, con `hrs[día] = {on, o (apertura en minutos), c (cierre)}`.
- Negocio: `{n, sl (frase), dir, ig, fDir, fHoy, fIg, fWa, fx (texto adicional)}` y el número de WhatsApp aparte.
- Configuración: `{or, dk (colores), fh, fb (tipografías), land ('dark'|'light'), covOn, cov[4] (fotos de portada)}`.
- Turno: `{id, date, start (minutos), svc, svcs[], barb, name, phone, cc, wa, src ('mostrador' o vacío), at}`.
- Movimiento de caja: `{id, date, h, tipo ('venta'|'gasto'|'adel'), monto, met ('ef'|'tr'|'ta'), barb, con (concepto), tId (turno cobrado)}`.
- La grilla de horarios de la maqueta es de 30 min; **en el producto pasa a 15 min** (ver requisitos).

## 4. Preguntas técnicas que hizo el usuario y lo que se respondió
- **¿En qué está escrito el front?** HTML, CSS y JavaScript puro en un solo archivo. Se recomendó migrar a **Next.js + TypeScript** antes de conectar la base, porque un archivo de ~1.300 líneas con lógica mezclada es difícil de mantener.
- **¿Qué lenguaje para el back?** TypeScript en todo, con Next.js (rutas de API y acciones de servidor) y Supabase como base, login y almacenamiento. No hace falta un back en otro lenguaje.
- **¿Next.js es el back?** Es front y back a la vez: las pantallas con React y la lógica de negocio en rutas de servidor que corren en Vercel. Supabase aporta la base de datos y servicios ya hechos.
- **¿La lógica del HTML va en el front o en el back?** La del negocio (horarios libres, solapamientos, precios, permisos, límites, comisiones, caja) va en el **back**. En el front queda lo mínimo: estado de la interfaz, formato, avisos rápidos de formularios (no son seguridad) y dibujar lo que responde el back.
- **Seguridad:** la protección real está en el back y en la base (RLS). Ocultar pestañas no es seguridad. Las claves privadas de Supabase nunca van al navegador.
- **Cómo evitar reservas duplicadas:** una restricción de exclusión en Postgres por rango de tiempo y barbero; gana la primera solicitud y las demás reciben "horario ocupado". Se cuenta la pausa de limpieza en el rango bloqueado.

## 5. Descartado o rechazado por el usuario (no volver a proponer sin motivo)
- Inicio de sesión con Google.
- Verificación del teléfono con código.
- Registro de auditoría en el plan base.
- Ocultar categorías de la página de reservas (solo se pliegan).
- Modo día o noche para toda la página (solo la pantalla de bienvenida).
- Notificaciones push al celular por ahora (mucho más adelante).
- Aviso de privacidad (dijo que no es necesario).
- Prestarle el usuario del dueño al cajero: el rol de cajero se agrega después si un cliente lo pide.

## 6. Estado actual
- La maqueta está publicada como artifact: https://claude.ai/artifact/EdqqZRf93ATbqXK25pBE2d y su código es `maqueta/` (raíz del repo, con `index.html` e `img/`).
- Repositorio: `jotasocietypy/barberia-app` (ramas `main`, `develop` y de trabajo). La organización del usuario no permite la integración de GitHub con Claude en la nube, por eso se trabaja ahora con Claude Code localmente desde PyCharm.
- **Todavía no se implementó nada del back.** El usuario avisará cuándo empezar. El primer paso será migrar el front a Next.js + TypeScript con datos de prueba y una capa de datos separada (ver `CLAUDE.md`).
- Pendientes (ver requisitos): qué incluye el módulo de caja, la lista de feriados de Paraguay (la aporta el usuario) y la compra del dominio y el nombre de la app. El modo soporte ya está definido.

## 7. Cómo prefiere trabajar el usuario
- Español con voseo, tono cercano.
- Quiere que le digas qué pensás, que le sugieras y que le marques lo que falta antes de implementar. Decide él, punto por punto, y suele confirmar con "me parece bien".
- Pide que las decisiones queden anotadas en los `.md`.
- No quiere que se implemente nada hasta que lo diga ("avisame cuándo empezar").
- Le gusta ver los cambios probados: antes de dar algo por hecho, verificar que funciona en el navegador (escritorio y celular, modo día y noche).
- Cuando no queda claro qué quiso decir, conviene decir la interpretación elegida y preguntar, en vez de hacer dos cosas.
- Quiere salir al mercado bien pulido y que el código quede estable, aunque siempre habrá mantenimiento mínimo (actualizaciones de seguridad, errores del uso real).
