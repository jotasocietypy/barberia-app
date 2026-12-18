// Deja lista la base de datos local antes de levantar la app:
//   1. Si Docker Desktop está cerrado, lo abre.
//   2. Espera a que el motor de Docker responda.
//   3. Levanta la base local de Supabase (si ya está levantada, no hace nada).
//
// Lo usan `npm run dev`, `npm run preview` y los botones de PyCharm (carpeta .run).
// Funciona igual en la PC de cualquiera: no hay rutas fijas, usa el comando `docker` del sistema.
//
// Por defecto, si no se puede (por ejemplo, Docker no está instalado) avisa y SIGUE, porque mientras la app
// lea datos de prueba del navegador no necesita la base. Con `--required` (o DB_REQUIRED=1) falla.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const required = process.argv.includes('--required') || process.env.DB_REQUIRED === '1';
const WAIT_SECONDS = 150;

const log = (msg) => console.log(`[base de datos] ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, opts = {}) => spawnSync(cmd, { shell: true, encoding: 'utf8', ...opts });

function giveUp(msg) {
  console.error(`[base de datos] ${msg}`);
  if (required) process.exit(1);
  console.error('[base de datos] Sigo sin la base local (por ahora la app usa los datos de prueba del navegador).');
  process.exit(0);
}

const engineUp = () => run('docker info', { stdio: 'ignore' }).status === 0;

// 1) ¿Está instalado Docker?
if (run('docker --version', { stdio: 'ignore' }).status !== 0) {
  giveUp(
    'No encuentro el comando "docker". Instalá Docker Desktop (docker.com) y, si PyCharm estaba abierto, ' +
      'cerralo y volvelo a abrir para que reconozca el comando.',
  );
}

// 2) Abrirlo si está cerrado.
if (!engineUp()) {
  log('Docker está apagado. Abriendo Docker Desktop…');
  let started = run('docker desktop start', { stdio: 'ignore' }).status === 0;
  if (!started && process.platform === 'win32') {
    const exe = [process.env.DOCKER_DESKTOP_PATH, `${process.env.ProgramFiles}\\Docker\\Docker\\Docker Desktop.exe`]
      .filter(Boolean)
      .find((p) => existsSync(p));
    if (exe) started = run(`start "" "${exe}"`, { stdio: 'ignore' }).status === 0;
  } else if (!started && process.platform === 'darwin') {
    started = run('open -a Docker', { stdio: 'ignore' }).status === 0;
  }
  if (!started) giveUp('No pude abrir Docker Desktop solo. Abrilo a mano y volvé a intentar.');

  // 3) Esperar al motor.
  log('Esperando a que el motor responda (la primera vez puede tardar un minuto)…');
  const t0 = Date.now();
  while (!engineUp()) {
    if ((Date.now() - t0) / 1000 > WAIT_SECONDS) giveUp(`Docker no respondió en ${WAIT_SECONDS} segundos.`);
    await sleep(3000);
  }
  log('Docker listo.');
}

// 4) Levantar Supabase local (la primera vez baja varias imágenes: puede tardar unos minutos).
if (run('npx supabase status', { stdio: 'ignore' }).status === 0) {
  log('La base local ya estaba levantada.');
} else {
  log('Levantando la base local de Supabase (la primera vez descarga varios GB)…');
  // stdout lo ignoramos: la CLI imprime ahí un bloque con las claves locales de demo, que no hace falta mostrar.
  const r = run('npx supabase start', { stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) giveUp('No se pudo levantar la base local. Mirá el mensaje de arriba.');
}

log('Lista · API: http://127.0.0.1:54321 · Panel (Studio): http://127.0.0.1:54323 · Base: postgresql://postgres@127.0.0.1:54322/postgres');
