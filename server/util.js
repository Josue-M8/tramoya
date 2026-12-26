// Errores HTTP, validación de entradas, historial y avisos en tiempo real.
import { run } from './db.js';
import { broadcast } from './realtime.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const bad = (msg) => new HttpError(400, msg);
export const forbidden = (msg = 'No tienes permiso para esta acción.') => new HttpError(403, msg);
export const notFound = (what = 'El elemento') => new HttpError(404, `${what} no existe o fue eliminado.`);

export function str(v, { max = 500, required = false, label = 'El campo' } = {}) {
  const s = v == null ? '' : String(v).trim();
  if (required && !s) throw bad(`${label} es obligatorio.`);
  if (s.length > max) throw bad(`${label} admite como máximo ${max} caracteres.`);
  return s;
}

export function int(v, { min = -1e9, max = 1e9, nullable = false, label = 'El valor' } = {}) {
  if ((v === null || v === undefined || v === '') && nullable) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${label} no es válido.`);
  return n;
}

export const id = (v, label) => int(v, { min: 1, nullable: true, label });

export function oneOf(v, options, label = 'El valor') {
  if (!options.includes(v)) throw bad(`${label} no es válido.`);
  return v;
}

export function date(v, { nullable = false, label = 'La fecha' } = {}) {
  if (!v && nullable) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v || ''))) throw bad(`${label} no es válida.`);
  return String(v);
}

export function time(v, label = 'La hora') {
  if (!v) return '';
  if (!/^\d{2}:\d{2}$/.test(String(v))) throw bad(`${label} no es válida.`);
  return String(v);
}

export const bool = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);

/** Registra la modificación en el historial y avisa a todos los clientes conectados. */
export function changed(user, action, entity, entityId, summary) {
  run(
    'INSERT INTO audit_log (user_id, user_name, action, entity, entity_id, summary) VALUES (?, ?, ?, ?, ?, ?)',
    user?.id ?? null,
    user?.name ?? 'Sistema',
    action,
    entity,
    entityId ?? null,
    summary || ''
  );
  broadcast({ type: 'sync', entity, action, by: user?.name ?? 'Sistema' });
}
