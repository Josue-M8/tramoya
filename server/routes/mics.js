// Micrófonos, elenco y asignaciones por escena.
import { Router } from 'express';
import { get, run } from '../db.js';
import { assert, can } from '../perms.js';
import { bad, bool, changed, id, notFound, oneOf, str } from '../util.js';

const r = Router();
const NO_MICS = 'Necesitas el permiso de encargado de micrófonos.';

// ---- Inventario ----
function readMic(b) {
  return {
    code: str(b.code, { max: 20, required: true, label: 'La identificación del micrófono' }).toUpperCase(),
    type: oneOf(b.type || 'diadema', ['diadema', 'solapa', 'mano', 'ambiente'], 'El tipo'),
    channel: str(b.channel, { max: 40, label: 'El canal' }),
    notes: str(b.notes, { max: 500, label: 'Las notas' }),
    active: b.active === undefined ? 1 : bool(b.active),
  };
}

r.post('/mics', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const m = readMic(req.body || {});
  if (get('SELECT id FROM mics WHERE code = ?', m.code)) throw bad(`Ya existe el micrófono ${m.code}.`);
  const out = run('INSERT INTO mics (code, type, channel, notes, active) VALUES (?, ?, ?, ?, ?)', m.code, m.type, m.channel, m.notes, m.active);
  changed(req.user, 'crear', 'microfono', Number(out.lastInsertRowid), `Registró el micrófono ${m.code}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/mics/:id', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const old = get('SELECT * FROM mics WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El micrófono');
  const m = readMic(req.body || {});
  if (get('SELECT id FROM mics WHERE code = ? AND id != ?', m.code, old.id)) throw bad(`Ya existe el micrófono ${m.code}.`);
  run('UPDATE mics SET code=?, type=?, channel=?, notes=?, active=? WHERE id=?', m.code, m.type, m.channel, m.notes, m.active, old.id);
  changed(req.user, 'editar', 'microfono', old.id, `Editó el micrófono ${m.code}`);
  res.json({ ok: true });
});

r.delete('/mics/:id', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const old = get('SELECT * FROM mics WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El micrófono');
  run('DELETE FROM mics WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'microfono', old.id, `Eliminó el micrófono ${old.code} y sus asignaciones`);
  res.json({ ok: true });
});

// ---- Elenco ----
function readActor(b) {
  const a = {
    name: str(b.name, { max: 80, required: true, label: 'El nombre del actor' }),
    character: str(b.character, { max: 80, label: 'El personaje' }),
    user_id: id(b.user_id, 'El usuario'),
    notes: str(b.notes, { max: 500, label: 'Las notas' }),
  };
  if (a.user_id && !get('SELECT id FROM users WHERE id = ?', a.user_id)) throw bad('El usuario enlazado no existe.');
  return a;
}

r.post('/actors', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const a = readActor(req.body || {});
  const out = run('INSERT INTO actors (name, character, user_id, notes) VALUES (?, ?, ?, ?)', a.name, a.character, a.user_id, a.notes);
  changed(req.user, 'crear', 'actor', Number(out.lastInsertRowid), `Añadió al actor ${a.name}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/actors/:id', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const old = get('SELECT * FROM actors WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El actor');
  const a = readActor(req.body || {});
  run('UPDATE actors SET name=?, character=?, user_id=?, notes=? WHERE id=?', a.name, a.character, a.user_id, a.notes, old.id);
  changed(req.user, 'editar', 'actor', old.id, `Editó al actor ${a.name}`);
  res.json({ ok: true });
});

r.delete('/actors/:id', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const old = get('SELECT * FROM actors WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El actor');
  run('DELETE FROM actors WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'actor', old.id, `Eliminó al actor ${old.name} y sus asignaciones de micrófono`);
  res.json({ ok: true });
});

// ---- Asignaciones ----
function readAssign(b) {
  const a = {
    scene_id: id(b.scene_id, 'La escena'),
    mic_id: id(b.mic_id, 'El micrófono'),
    actor_id: id(b.actor_id, 'El actor'),
    side_id: id(b.side_id, 'El lado'),
    receive_from: str(b.receive_from, { max: 80, label: '"Recibe de"' }),
    deliver_to: str(b.deliver_to, { max: 80, label: '"Entrega a"' }),
    deliver_moment: str(b.deliver_moment, { max: 200, label: 'El momento de entrega' }),
    return_moment: str(b.return_moment, { max: 200, label: 'El momento de devolución' }),
    notes: str(b.notes, { max: 500, label: 'Las notas' }),
  };
  if (!a.scene_id || !get('SELECT id FROM scenes WHERE id = ?', a.scene_id)) throw bad('Elige una escena.');
  if (!a.mic_id || !get('SELECT id FROM mics WHERE id = ?', a.mic_id)) throw bad('Elige un micrófono.');
  if (!a.actor_id || !get('SELECT id FROM actors WHERE id = ?', a.actor_id)) throw bad('Elige un actor.');
  return a;
}

function assertNoConflict(a, ignoreId = 0) {
  const clash = get(
    `SELECT ma.id, ac.name AS actor, m.code, s.number FROM mic_assignments ma
     JOIN actors ac ON ac.id = ma.actor_id JOIN mics m ON m.id = ma.mic_id JOIN scenes s ON s.id = ma.scene_id
     WHERE ma.scene_id = ? AND ma.mic_id = ? AND ma.id != ?`,
    a.scene_id, a.mic_id, ignoreId
  );
  if (clash) throw bad(`El micrófono ${clash.code} ya lo tiene ${clash.actor} en la escena ${clash.number}. Un micrófono no puede estar con dos actores a la vez.`);
}

const desc = (a) => {
  const m = get('SELECT code FROM mics WHERE id = ?', a.mic_id);
  const ac = get('SELECT name FROM actors WHERE id = ?', a.actor_id);
  const s = get('SELECT number FROM scenes WHERE id = ?', a.scene_id);
  return `${m?.code} a ${ac?.name} en la escena ${s?.number}`;
};

r.post('/mic-assignments', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const a = readAssign(req.body || {});
  assertNoConflict(a);
  const out = run(
    `INSERT INTO mic_assignments (scene_id, mic_id, actor_id, side_id, receive_from, deliver_to, deliver_moment, return_moment, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    a.scene_id, a.mic_id, a.actor_id, a.side_id, a.receive_from, a.deliver_to, a.deliver_moment, a.return_moment, a.notes
  );
  changed(req.user, 'crear', 'asignacion_mic', Number(out.lastInsertRowid), `Asignó ${desc(a)}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/mic-assignments/:id', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const old = get('SELECT * FROM mic_assignments WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La asignación');
  const a = readAssign(req.body || {});
  assertNoConflict(a, old.id);
  run(
    `UPDATE mic_assignments SET scene_id=?, mic_id=?, actor_id=?, side_id=?, receive_from=?, deliver_to=?, deliver_moment=?,
     return_moment=?, notes=? WHERE id=?`,
    a.scene_id, a.mic_id, a.actor_id, a.side_id, a.receive_from, a.deliver_to, a.deliver_moment, a.return_moment, a.notes, old.id
  );
  changed(req.user, 'editar', 'asignacion_mic', old.id, `Editó la asignación de ${desc(a)}`);
  res.json({ ok: true });
});

r.delete('/mic-assignments/:id', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  const old = get('SELECT * FROM mic_assignments WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La asignación');
  const text = desc(old);
  run('DELETE FROM mic_assignments WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'asignacion_mic', old.id, `Quitó la asignación de ${text}`);
  res.json({ ok: true });
});

r.patch('/mic-assignments/:id/status', (req, res) => {
  const old = get('SELECT * FROM mic_assignments WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La asignación');
  assert(can.updateMicStatus(req.user, old.side_id), NO_MICS);
  const status = oneOf(req.body?.status, ['pendiente', 'entregado', 'devuelto'], 'El estado');
  run('UPDATE mic_assignments SET status = ? WHERE id = ?', status, old.id);
  changed(req.user, 'estado', 'asignacion_mic', old.id, `Marcó ${desc(old)} como ${status}`);
  res.json({ ok: true });
});

r.post('/mic-assignments/reset', (req, res) => {
  assert(can.manageMics(req.user), NO_MICS);
  run("UPDATE mic_assignments SET status = 'pendiente'");
  changed(req.user, 'reiniciar', 'asignacion_mic', null, 'Reinició el estado de todos los micrófonos');
  res.json({ ok: true });
});

export default r;
