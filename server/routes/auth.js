import { Router } from 'express';
import { get, run } from '../db.js';
import {
  COOKIE, checkRateLimit, clearFails, createSession, destroySession, hashPassword,
  readCookie, registerFail, requireAuth, setSessionCookie, verifyPassword,
} from '../auth.js';
import { HttpError, changed, str } from '../util.js';

const r = Router();

r.post('/auth/login', (req, res) => {
  const username = str(req.body?.username, { max: 60, required: true, label: 'El usuario' });
  const password = str(req.body?.password, { max: 200, required: true, label: 'La contraseña' });
  const key = `${username.toLowerCase()}|${req.ip}`;
  checkRateLimit(key);
  const user = get('SELECT * FROM users WHERE username = ?', username);
  if (!user || !verifyPassword(password, user.password_hash)) {
    registerFail(key);
    throw new HttpError(401, 'Usuario o contraseña incorrectos.');
  }
  if (!user.active) throw new HttpError(403, 'Esta cuenta está desactivada. Habla con el administrador.');
  clearFails(key);
  const { token, maxAge } = createSession(user.id);
  setSessionCookie(res, token, maxAge);
  changed(user, 'login', 'sesion', user.id, `${user.name} inició sesión`);
  res.json({ ok: true });
});

r.post('/auth/logout', (req, res) => {
  destroySession(readCookie(req));
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

r.post('/auth/password', requireAuth, (req, res) => {
  const current = str(req.body?.current, { max: 200, required: true, label: 'La contraseña actual' });
  const next = str(req.body?.next, { max: 200, required: true, label: 'La nueva contraseña' });
  if (next.length < 6) throw new HttpError(400, 'La nueva contraseña debe tener al menos 6 caracteres.');
  const row = get('SELECT password_hash FROM users WHERE id = ?', req.user.id);
  if (!verifyPassword(current, row.password_hash)) throw new HttpError(400, 'La contraseña actual no coincide.');
  run("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?", hashPassword(next), req.user.id);
  changed(req.user, 'editar', 'usuario', req.user.id, `${req.user.name} cambió su contraseña`);
  res.json({ ok: true });
});

export default r;
