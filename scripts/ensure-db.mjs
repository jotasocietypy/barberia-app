// Deja lista la base de datos local antes de levantar la app:
//   1. Si Docker Desktop está cerrado, lo abre.
//   2. Espera a que el motor de Docker responda.
//   3. Levanta la base local de Supabase (si ya está levantada, no hace nada).
//   4. Completa `.env.local` con la dirección y las claves de la base LOCAL, si faltan (ver `syncLocalEnv`).
//
// Lo usan `npm run dev`, `npm run preview` y los botones de PyCharm (carpeta .run).
// Funciona igual en la PC de cualquiera: no hay rutas fijas, usa el comando `docker` del sistema.
//
// Por defecto, si no se puede (por ejemplo, Docker no está instalado) avisa y SIGUE: las pantallas públicas
// todavía leen datos de prueba del navegador. El panel sí necesita la base (para iniciar sesión).
// Con `--required` (o DB_REQUIRED=1) falla.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const required = process.argv.includes('--required') || process.env.DB_REQUIRED === '1';
const WAIT_SECONDS = 150;

const log = (msg) => console.log(`[base de datos] ${msg}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, opts = {}) => spawnSync(cmd, { shell: true, encoding: 'utf8', ...opts });

function giveUp(msg) {
  console.error(`[base de datos] ${msg}`);
  if (required) process.exit(1);
  console.error('[base de datos] Sigo sin la base local: las pantallas públicas andan, pero en el panel no vas a poder ingresar.');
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

// 5) `.env.local` para la app (git lo ignora). Solo AGREGA lo que falta y solo con la base LOCAL:
//    si alguien apuntó `.env.local` a la nube, no se toca nada. Las claves nunca se muestran en pantalla.
//    Son las claves de demostración de la base de Docker (iguales en todas las PCs), no las de la nube.
syncLocalEnv();

function syncLocalEnv() {
  const ENV_FILE = '.env.local';
  const status = run('npx supabase status -o env', { stdio: ['ignore', 'pipe', 'ignore'] });
  if (status.status !== 0) return log('No pude leer las claves locales: completá .env.local a mano (ver .env.example).');
  const read = (name) => status.stdout.match(new RegExp(`^${name}="?([^"\r\n]*)"?`, 'm'))?.[1] ?? '';
  const wanted = {
    SUPABASE_URL: read('API_URL'),
    SUPABASE_ANON_KEY: read('ANON_KEY'),
    SUPABASE_SERVICE_ROLE_KEY: read('SERVICE_ROLE_KEY'),
  };
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(wanted.SUPABASE_URL) || !wanted.SUPABASE_ANON_KEY) {
    return log('La base no parece local: no toco .env.local.');
  }

  const current = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8') : '';
  const has = (name) => new RegExp(`^${name}=\\S`, 'm').test(current);
  const url = current.match(/^SUPABASE_URL=(\S+)/m)?.[1];
  if (url && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(url)) {
    return log('.env.local apunta a otra base (no local): no lo toco.');
  }
  const missing = Object.keys(wanted).filter((k) => !has(k));
  if (!missing.length) return;
  const lines = missing.map((k) => `${k}=${wanted[k]}`).join('\n');
  const header = current ? '' : '# Generado por scripts/ensure-db.mjs con las claves de la base LOCAL. Git lo ignora: nunca lo subas.\n';
  writeFileSync(ENV_FILE, `${current}${current && !current.endsWith('\n') ? '\n' : ''}${header}${lines}\n`);
  log(`Completé .env.local con la base local (${missing.join(', ')}). Si la app ya estaba abierta, reiniciala.`);
}
