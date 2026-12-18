-- ════════════════════════════════════════════════════════════════════════════════════════════
-- Paso 2 · Base de datos · 8/8 · Feriados de Paraguay 2027
--
-- Lista aportada por el usuario (se carga una sola vez; no se mantiene sola cada año).
-- Los feriados quedan CERRADOS por defecto hasta que cada dueño los abre (day_openings).
-- Cuando haga falta 2028, se agrega una migración nueva con su lista.
-- ════════════════════════════════════════════════════════════════════════════════════════════

insert into public.holidays (country, date, name) values
  ('PY', '2027-01-01', 'Año Nuevo'),
  ('PY', '2027-03-01', 'Día de los Héroes de la Patria'),
  ('PY', '2027-03-25', 'Jueves Santo'),
  ('PY', '2027-03-26', 'Viernes Santo'),
  ('PY', '2027-05-01', 'Día de los Trabajadores'),
  ('PY', '2027-05-14', 'Independencia Nacional'),
  ('PY', '2027-05-15', 'Independencia Nacional y Día de la Madre'),
  ('PY', '2027-06-12', 'Paz del Chaco'),
  ('PY', '2027-06-20', 'Jura de la Constitución Nacional'),
  ('PY', '2027-08-15', 'Fundación de Asunción'),
  ('PY', '2027-09-29', 'Batalla de Boquerón'),
  ('PY', '2027-12-08', 'Virgen de Caacupé'),
  ('PY', '2027-12-25', 'Navidad');
