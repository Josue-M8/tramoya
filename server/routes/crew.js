// Encargados por día y tareas.
import { Router } from 'express';
import { get, run } from '../db.js';
import { assert, can, isAdmin } from '../perms.js';
import { bad, bool, changed, date, id, notFound, str } from '../util.js';

const r = Router();
const sideMsg = 'Sólo puedes gestionar encargados y tareas de tu lado.';

// ---- Encargados del día ----
function readDuty(b, me) {
  const d = {
    date: date(b.date),
    user_id: id(b.user_id, 'El encargado'),
    side_id: id(b.side_id, 'El lado'),
    role_label: str(b.role_label, { max: 80, label: 'La función' }),
    notes: str(b.notes, { max: 500, label: 'Las notas' }),
  };
  if (!isAdmin(me)) d.side_id = me.side_id;
  if (!d.user_id || !get('SELECT id FROM users WHERE id = ? AND active = 1', d.user_id)) throw bad('Elige un encargado activo.');
  if (!d.side_id) throw bad('Elige el lado al que pertenece.');
  return d;
}

const dutyText = (d) => {
  const u = get('SELECT name FROM users WHERE id = ?', d.user_id);
  const s = get('SELECT name FROM sides WHERE id = ?', d.side_id);
  return `${u?.name} en el lado ${s?.name} para el ${d.date}`;
};

r.post('/duties', (req, res) => {
  const d = readDuty(req.body || {}, req.user);
  assert(can.manageSide(req.user, d.side_id), sideMsg);
  if (get('SELECT id FROM duties WHERE date = ? AND user_id = ? AND side_id = ?', d.date, d.user_id, d.side_id))
    throw bad('Esa persona ya está asignada a ese lado ese día.');
  const out = run(
    'INSERT INTO duties (date, user_id, side_id, role_label, notes, created_by) VALUES (?, ?, ?, ?, ?, ?)',
    d.date, d.user_id, d.side_id, d.role_label, d.notes, req.user.id
  );
  changed(req.user, 'crear', 'encargado', Number(out.lastInsertRowid), `Asignó a ${dutyText(d)}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/duties/:id', (req, res) => {
  const old = get('SELECT * FROM duties WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La asignación');
  assert(can.manageSide(req.user, old.side_id), sideMsg);
  const d = readDuty(req.body || {}, req.user);
  run('UPDATE duties SET date=?, user_id=?, side_id=?, role_label=?, notes=? WHERE id=?', d.date, d.user_id, d.side_id, d.role_label, d.notes, old.id);
  changed(req.user, 'editar', 'encargado', old.id, `Editó la asignación de ${dutyText(d)}`);
  res.json({ ok: true });
});

r.delete('/duties/:id', (req, res) => {
  const old = get('SELECT * FROM duties WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La asignación');
  assert(can.manageSide(req.user, old.side_id), sideMsg);
  const text = dutyText(old);
  run('DELETE FROM duties WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'encargado', old.id, `Quitó a ${text}`);
  res.json({ ok: true });
});

/** Copia los encargados de un día a otro (útil entre funciones). */
r.post('/duties/copy', (req, res) => {
  const from = date(req.body?.from, { label: 'La fecha de origen' });
  const to = date(req.body?.to, { label: 'La fecha de destino' });
  const sideFilter = isAdmin(req.user) ? null : req.user.side_id;
  assert(isAdmin(req.user) || sideFilter, sideMsg);
  const out = run(
    `INSERT INTO duties (date, user_id, side_id, role_label, notes, created_by)
     SELECT ?, d.user_id, d.side_id, d.role_label, d.notes, ? FROM duties d
     WHERE d.date = ? AND (? IS NULL OR d.side_id = ?)
       AND NOT EXISTS (SELECT 1 FROM duties x WHERE x.date = ? AND x.user_id = d.user_id AND x.side_id = d.side_id)`,
    to, req.user.id, from, sideFilter, sideFilter, to
  );
  changed(req.user, 'crear', 'encargado', null, `Copió ${out.changes} encargados del ${from} al ${to}`);
  res.json({ copied: out.changes });
});

// ---- Tareas ----
function readTask(b, me) {
  const t = {
    title: str(b.title, { max: 160, required: true, label: 'El título de la tarea' }),
    description: str(b.description, { max: 1000, label: 'La descripción' }),
    date: date(b.date, { nullable: true }),
    side_id: id(b.side_id, 'El lado'),
    assigned_to: id(b.assigned_to, 'El responsable'),
    scene_id: id(b.scene_id, 'La escena'),
  };
  if (!isAdmin(me)) t.side_id = me.side_id;
  if (t.assigned_to && !get('SELECT id FROM users WHERE id = ?', t.assigned_to)) throw bad('El responsable no existe.');
  if (t.scene_id && !get('SELECT id FROM scenes WHERE id = ?', t.scene_id)) throw bad('La escena no existe.');
  return t;
}

r.post('/tasks', (req, res) => {
  const t = readTask(req.body || {}, req.user);
  assert(isAdmin(req.user) || can.manageSide(req.user, t.side_id), sideMsg);
  const out = run(
    'INSERT INTO tasks (title, description, date, side_id, assigned_to, scene_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
    t.title, t.description, t.date, t.side_id, t.assigned_to, t.scene_id, req.user.id
  );
  changed(req.user, 'crear', 'tarea', Number(out.lastInsertRowid), `Creó la tarea "${t.title}"`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/tasks/:id', (req, res) => {
  const old = get('SELECT * FROM tasks WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La tarea');
  assert(isAdmin(req.user) || can.manageSide(req.user, old.side_id), sideMsg);
  const t = readTask(req.body || {}, req.user);
  run('UPDATE tasks SET title=?, description=?, date=?, side_id=?, assigned_to=?, scene_id=? WHERE id=?',
    t.title, t.description, t.date, t.side_id, t.assigned_to, t.scene_id, old.id);
  changed(req.user, 'editar', 'tarea', old.id, `Editó la tarea "${t.title}"`);
  res.json({ ok: true });
});

r.delete('/tasks/:id', (req, res) => {
  const old = get('SELECT * FROM tasks WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La tarea');
  assert(isAdmin(req.user) || can.manageSide(req.user, old.side_id), sideMsg);
  run('DELETE FROM tasks WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'tarea', old.id, `Eliminó la tarea "${old.title}"`);
  res.json({ ok: true });
});

r.patch('/tasks/:id/done', (req, res) => {
  const old = get('SELECT * FROM tasks WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La tarea');
  assert(can.toggleTask(req.user, old), 'Esta tarea no es tuya ni de tu lado.');
  const done = bool(req.body?.done);
  run('UPDATE tasks SET done = ?, done_by = ?, done_at = ? WHERE id = ?', done, done ? req.user.id : null, done ? new Date().toISOString() : null, old.id);
  changed(req.user, done ? 'completar' : 'reabrir', 'tarea', old.id, `${done ? 'Completó' : 'Reabrió'} la tarea "${old.title}"`);
  res.json({ ok: true });
});

export default r;
