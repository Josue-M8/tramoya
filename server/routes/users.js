import { Router } from 'express';
import { get, run } from '../db.js';
import { hashPassword } from '../auth.js';
import { assert, can, isAdmin } from '../perms.js';
import { kick } from '../realtime.js';
import { bad, bool, changed, id, notFound, oneOf, str } from '../util.js';

const r = Router();
const ROLE_NAME = { admin: 'Administrador', jefe: 'Jefe de lado', usuario: 'Usuario / Ayudante' };

function readUser(body, me, existing) {
  const u = {
    name: str(body.name, { max: 80, required: true, label: 'El nombre' }),
    username: str(body.username, { max: 40, required: true, label: 'El usuario' }).toLowerCase(),
    role: oneOf(body.role, ['admin', 'jefe', 'usuario'], 'El rol'),
    side_id: id(body.side_id, 'El lado'),
    is_mic_manager: bool(body.is_mic_manager),
    can_control_live: 0, // permiso retirado: el control en vivo es sólo de admin y jefes
    active: body.active === undefined ? 1 : bool(body.active),
    phone: str(body.phone, { max: 30, label: 'El teléfono' }),
  };
  if (!/^[a-z0-9._-]{3,40}$/.test(u.username))
    throw bad('El usuario debe tener 3 a 40 caracteres: letras, números, punto, guion o guion bajo.');
  if (u.role === 'jefe' && !u.side_id) throw bad('Un jefe de lado necesita un lado asignado.');
  if (u.side_id && !get('SELECT id FROM sides WHERE id = ?', u.side_id)) throw bad('El lado elegido no existe.');
  if (!isAdmin(me)) {
    // Un jefe sólo crea/edita ayudantes de su lado y no otorga permisos especiales.
    u.role = 'usuario';
    u.side_id = me.side_id;
    u.is_mic_manager = existing ? existing.is_mic_manager : 0;
  }
  return u;
}

function adminCountExcluding(userId) {
  return get("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id != ?", userId).n;
}

r.post('/users', (req, res) => {
  const me = req.user;
  assert(isAdmin(me) || me.role === 'jefe');
  const u = readUser(req.body || {}, me, null);
  const password = str(req.body?.password, { max: 200, required: true, label: 'La contraseña' });
  if (password.length < 6) throw bad('La contraseña debe tener al menos 6 caracteres.');
  if (get('SELECT id FROM users WHERE username = ?', u.username)) throw bad(`El usuario "${u.username}" ya existe.`);
  const out = run(
    `INSERT INTO users (name, username, password_hash, role, side_id, is_mic_manager, can_control_live, active, phone)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    u.name, u.username, hashPassword(password), u.role, u.side_id, u.is_mic_manager, u.can_control_live, u.active, u.phone
  );
  changed(me, 'crear', 'usuario', Number(out.lastInsertRowid), `Creó la cuenta de ${u.name} (${ROLE_NAME[u.role]})`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/users/:id', (req, res) => {
  const me = req.user;
  const target = get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!target) throw notFound('El usuario');
  assert(can.manageUser(me, target), 'Sólo puedes editar a los ayudantes de tu lado.');
  const u = readUser(req.body || {}, me, target);
  if (target.id === me.id && (u.role !== 'admin' || !u.active) && isAdmin(me) && adminCountExcluding(me.id) === 0)
    throw bad('Eres el único administrador activo: no puedes quitarte el rol ni desactivarte.');
  const dup = get('SELECT id FROM users WHERE username = ? AND id != ?', u.username, target.id);
  if (dup) throw bad(`El usuario "${u.username}" ya existe.`);
  run(
    `UPDATE users SET name=?, username=?, role=?, side_id=?, is_mic_manager=?, can_control_live=?, active=?, phone=?,
     updated_at=datetime('now') WHERE id=?`,
    u.name, u.username, u.role, u.side_id, u.is_mic_manager, u.can_control_live, u.active, u.phone, target.id
  );
  const password = str(req.body?.password, { max: 200 });
  if (password) {
    if (password.length < 6) throw bad('La contraseña debe tener al menos 6 caracteres.');
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), target.id);
    if (target.id !== me.id) {
      run('DELETE FROM sessions WHERE user_id = ?', target.id);
      kick(target.id);
    }
  }
  if (!u.active) {
    run('DELETE FROM sessions WHERE user_id = ?', target.id);
    kick(target.id);
  }
  const notes = [];
  if (target.role !== u.role) notes.push(`rol: ${ROLE_NAME[target.role]} → ${ROLE_NAME[u.role]}`);
  if (target.side_id !== u.side_id) notes.push('cambió de lado');
  if (!!target.active !== !!u.active) notes.push(u.active ? 'reactivada' : 'desactivada');
  if (password) notes.push('nueva contraseña');
  changed(me, 'editar', 'usuario', target.id, `Editó la cuenta de ${u.name}${notes.length ? ` (${notes.join(', ')})` : ''}`);
  res.json({ ok: true });
});

r.patch('/users/:id/active', (req, res) => {
  const me = req.user;
  const target = get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!target) throw notFound('El usuario');
  assert(can.manageUser(me, target), 'Sólo puedes desactivar a los ayudantes de tu lado.');
  const active = bool(req.body?.active);
  if (target.id === me.id && !active) throw bad('No puedes desactivar tu propia cuenta.');
  run("UPDATE users SET active = ?, updated_at = datetime('now') WHERE id = ?", active, target.id);
  if (!active) {
    run('DELETE FROM sessions WHERE user_id = ?', target.id);
    kick(target.id);
  }
  changed(me, active ? 'activar' : 'desactivar', 'usuario', target.id, `${active ? 'Reactivó' : 'Desactivó'} la cuenta de ${target.name}`);
  res.json({ ok: true });
});

r.delete('/users/:id', (req, res) => {
  const me = req.user;
  assert(isAdmin(me), 'Sólo el administrador puede eliminar cuentas. Puedes desactivarla.');
  const target = get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!target) throw notFound('El usuario');
  if (target.id === me.id) throw bad('No puedes eliminar tu propia cuenta.');
  if (target.role === 'admin' && adminCountExcluding(target.id) === 0) throw bad('No puedes eliminar al último administrador.');
  kick(target.id);
  run('DELETE FROM users WHERE id = ?', target.id);
  changed(me, 'eliminar', 'usuario', target.id, `Eliminó la cuenta de ${target.name}`);
  res.json({ ok: true });
});

export default r;
