// npm run claves → da una contraseña nueva y segura a cada cuenta, cierra todas las sesiones
// y guarda la lista en CUENTAS.txt (archivo local: no se publica en la web).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { all, run } from './db.js';
import { hashPassword } from './auth.js';

const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789'; // sin letras/números confusos (l, 1, o, 0, i)
const chunk = (n) => Array.from(crypto.randomBytes(n), (b) => ALPHA[b % ALPHA.length]).join('');
const newPassword = () => `${chunk(4)}-${chunk(4)}-${chunk(4)}`;

const users = all('SELECT id, username, name, role FROM users ORDER BY id');
const lines = [
  'Tramoya: cuentas y contraseñas',
  `Generadas: ${new Date().toLocaleString('es')}`,
  'Entrega a cada persona sólo la suya. Cada uno puede cambiarla desde el menú de su cuenta.',
  '',
];
for (const u of users) {
  const pw = newPassword();
  run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), u.id);
  lines.push(`${u.name.padEnd(22)} usuario: ${u.username.padEnd(10)} contraseña: ${pw}   (${u.role})`);
}
run('DELETE FROM sessions');

const out = path.resolve(import.meta.dirname, '..', 'CUENTAS.txt');
fs.writeFileSync(out, lines.join('\r\n') + '\r\n', 'utf8');
console.log(`Contraseñas cambiadas para ${users.length} cuentas. Lista guardada en ${out}`);
