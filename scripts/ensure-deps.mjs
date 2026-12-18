// Se ejecuta antes de `npm run dev`: si es la primera vez (o falta node_modules), instala las dependencias.
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

if (!existsSync('node_modules/next')) {
  console.log('Primera vez: instalando dependencias (puede tardar un minuto)…');
  const r = spawnSync('npm install', { stdio: 'inherit', shell: true });
  process.exit(r.status ?? 1);
}
