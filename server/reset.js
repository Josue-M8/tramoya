// npm run reset → borra la base de datos y la recrea con los datos de ejemplo.
// Detén el servidor antes de ejecutarlo.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.env.TRAMOYA_DATA || path.join(path.resolve(import.meta.dirname, '..'), 'data');
const file = path.join(dir, 'tramoya.db');
for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });

const db = await import('./db.js');
const { seed } = await import('./seed.js');
seed(db);
console.log('Base de datos recreada con datos de ejemplo en', file);
