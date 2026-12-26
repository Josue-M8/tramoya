// Autenticación: contraseñas con scrypt, sesiones con cookie httpOnly.
import crypto from 'node:crypto';
import { get, run } from './db.js';
import { HttpError } from './util.js';

export const COOKIE = 'tramoya_sid';
const SESSION_DAYS = 7;

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(pw, stored) {
  const [algo, saltHex, hashHex] = String(stored).split('$');
  if (algo !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', sha(token), userId, expires);
  return { token, maxAge: SESSION_DAYS * 864e5 };
}

export function destroySession(token) {
  if (token) run('DELETE FROM sessions WHERE token_hash = ?', sha(token));
}

export function readCookie(req, name = COOKIE) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function setSessionCookie(res, token, maxAge) {
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', maxAge, path: '/', secure: process.env.HTTPS === '1' });
}

export function userFromRequest(req) {
  const token = readCookie(req);
  if (!token) return null;
  const row = get(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`,
    sha(token),
    new Date().toISOString()
  );
  if (!row) return null;
  delete row.password_hash;
  row.is_mic_manager = !!row.is_mic_manager;
  row.can_control_live = !!row.can_control_live;
  row.active = !!row.active;
  return row;
}

export function requireAuth(req, _res, next) {
  const user = userFromRequest(req);
  if (!user) throw new HttpError(401, 'Tu sesión terminó. Vuelve a iniciar sesión.');
  req.user = user;
  next();
}

// Límite de intentos: 6 fallos seguidos bloquean ese usuario/IP 60 segundos.
const attempts = new Map();
export function checkRateLimit(key) {
  const a = attempts.get(key);
  if (a && a.lockUntil > Date.now()) {
    const s = Math.ceil((a.lockUntil - Date.now()) / 1000);
    throw new HttpError(429, `Demasiados intentos. Espera ${s} s y vuelve a probar.`);
  }
}
export function registerFail(key) {
  const a = attempts.get(key) || { count: 0, lockUntil: 0 };
  a.count += 1;
  if (a.count >= 6) {
    a.lockUntil = Date.now() + 60_000;
    a.count = 0;
  }
  attempts.set(key, a);
}
export function clearFails(key) {
  attempts.delete(key);
}
