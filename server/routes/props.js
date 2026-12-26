// Utilería: catálogo y elementos por escena.
import { Router } from 'express';
import { get, run } from '../db.js';
import { assert, can, isAdmin } from '../perms.js';
import { bad, changed, id, int, notFound, oneOf, str } from '../util.js';

const r = Router();
const STATUS = ['pendiente', 'preparado', 'en_escena', 'retirado'];
const STATUS_NAME = { pendiente: 'pendiente', preparado: 'preparado', en_escena: 'en escena', retirado: 'retirado' };
const sideMsg = 'Sólo puedes gestionar elementos de tu lado.';

// ---- Catálogo ----
function readProp(b, me) {
  const p = {
    name: str(b.name, { max: 120, required: true, label: 'El nombre del elemento' }),
    description: str(b.description, { max: 1000, label: 'La descripción' }),
    total_qty: int(b.total_qty ?? 1, { min: 0, max: 9999, label: 'La cantidad' }),
    side_id: id(b.side_id, 'El lado'),
    location: str(b.location, { max: 200, label: 'La ubicación' }),
    notes: str(b.notes, { max: 1000, label: 'Las notas' }),
  };
  if (!isAdmin(me)) p.side_id = me.side_id;
  return p;
}

r.post('/props', (req, res) => {
  const p = readProp(req.body || {}, req.user);
  assert(can.manageSide(req.user, p.side_id) || isAdmin(req.user), sideMsg);
  const out = run(
    'INSERT INTO props (name, description, total_qty, side_id, location, notes) VALUES (?, ?, ?, ?, ?, ?)',
    p.name, p.description, p.total_qty, p.side_id, p.location, p.notes
  );
  changed(req.user, 'crear', 'utileria', Number(out.lastInsertRowid), `Registró el elemento "${p.name}"`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/props/:id', (req, res) => {
  const old = get('SELECT * FROM props WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El elemento');
  assert(isAdmin(req.user) || can.manageSide(req.user, old.side_id), sideMsg);
  const p = readProp(req.body || {}, req.user);
  run('UPDATE props SET name=?, description=?, total_qty=?, side_id=?, location=?, notes=? WHERE id=?',
    p.name, p.description, p.total_qty, p.side_id, p.location, p.notes, old.id);
  changed(req.user, 'editar', 'utileria', old.id, `Editó el elemento "${p.name}"`);
  res.json({ ok: true });
});

r.delete('/props/:id', (req, res) => {
  const old = get('SELECT * FROM props WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El elemento');
  assert(isAdmin(req.user) || can.manageSide(req.user, old.side_id), sideMsg);
  run('DELETE FROM props WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'utileria', old.id, `Eliminó el elemento "${old.name}" y sus usos en escenas`);
  res.json({ ok: true });
});

// ---- Elementos por escena ----
function readSceneProp(b) {
  const sp = {
    scene_id: id(b.scene_id, 'La escena'),
    prop_id: id(b.prop_id, 'El elemento'),
    quantity: int(b.quantity ?? 1, { min: 1, max: 9999, label: 'La cantidad' }),
    side_id: id(b.side_id, 'El lado'),
    responsible_id: id(b.responsible_id, 'El responsable'),
    enter_cue: str(b.enter_cue, { max: 300, label: 'El momento de ingreso' }),
    exit_cue: str(b.exit_cue, { max: 300, label: 'El momento de retiro' }),
    instructions: str(b.instructions, { max: 1000, label: 'Las indicaciones' }),
  };
  if (!sp.scene_id || !get('SELECT id FROM scenes WHERE id = ?', sp.scene_id)) throw bad('Elige una escena.');
  if (!sp.prop_id || !get('SELECT id FROM props WHERE id = ?', sp.prop_id)) throw bad('Elige un elemento de utilería.');
  if (!sp.side_id) throw bad('Indica qué lado introduce el elemento.');
  if (sp.responsible_id && !get('SELECT id FROM users WHERE id = ?', sp.responsible_id)) throw bad('El responsable no existe.');
  return sp;
}

const label = (sp) => {
  const p = get('SELECT name FROM props WHERE id = ?', sp.prop_id);
  const s = get('SELECT number, name FROM scenes WHERE id = ?', sp.scene_id);
  return `"${p?.name}" en escena ${s?.number}`;
};

r.post('/scene-props', (req, res) => {
  const sp = readSceneProp(req.body || {});
  assert(can.manageSide(req.user, sp.side_id), sideMsg);
  const out = run(
    `INSERT INTO scene_props (scene_id, prop_id, quantity, side_id, responsible_id, enter_cue, exit_cue, instructions)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    sp.scene_id, sp.prop_id, sp.quantity, sp.side_id, sp.responsible_id, sp.enter_cue, sp.exit_cue, sp.instructions
  );
  changed(req.user, 'crear', 'elemento_escena', Number(out.lastInsertRowid), `Asignó ${label(sp)}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/scene-props/:id', (req, res) => {
  const old = get('SELECT * FROM scene_props WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El elemento de la escena');
  assert(can.manageSide(req.user, old.side_id), sideMsg);
  const sp = readSceneProp(req.body || {});
  assert(can.manageSide(req.user, sp.side_id), sideMsg);
  run(
    `UPDATE scene_props SET scene_id=?, prop_id=?, quantity=?, side_id=?, responsible_id=?, enter_cue=?, exit_cue=?,
     instructions=?, updated_at=datetime('now') WHERE id=?`,
    sp.scene_id, sp.prop_id, sp.quantity, sp.side_id, sp.responsible_id, sp.enter_cue, sp.exit_cue, sp.instructions, old.id
  );
  changed(req.user, 'editar', 'elemento_escena', old.id, `Editó ${label(sp)}`);
  res.json({ ok: true });
});

r.delete('/scene-props/:id', (req, res) => {
  const old = get('SELECT * FROM scene_props WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El elemento de la escena');
  assert(can.manageSide(req.user, old.side_id), sideMsg);
  const text = label(old);
  run('DELETE FROM scene_props WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'elemento_escena', old.id, `Quitó ${text}`);
  res.json({ ok: true });
});

r.patch('/scene-props/:id/status', (req, res) => {
  const old = get('SELECT * FROM scene_props WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El elemento de la escena');
  assert(can.updatePropStatus(req.user, old), 'Sólo el responsable o su lado pueden cambiar este estado.');
  const status = oneOf(req.body?.status, STATUS, 'El estado');
  run("UPDATE scene_props SET status = ?, updated_at = datetime('now') WHERE id = ?", status, old.id);
  changed(req.user, 'estado', 'elemento_escena', old.id, `Marcó ${label(old)} como ${STATUS_NAME[status]}`);
  res.json({ ok: true });
});

/** Devuelve a "pendiente" todos los elementos (o los de un lado) para preparar otra función. */
r.post('/scene-props/reset', (req, res) => {
  const sideId = id(req.body?.side_id, 'El lado');
  if (sideId) {
    assert(can.manageSide(req.user, sideId), sideMsg);
    run("UPDATE scene_props SET status = 'pendiente', updated_at = datetime('now') WHERE side_id = ?", sideId);
  } else {
    assert(isAdmin(req.user), 'Sólo el administrador puede reiniciar todos los lados.');
    run("UPDATE scene_props SET status = 'pendiente', updated_at = datetime('now')");
  }
  const side = sideId ? get('SELECT name FROM sides WHERE id = ?', sideId)?.name : null;
  changed(req.user, 'reiniciar', 'elemento_escena', null, `Reinició los estados de utilería${side ? ` del lado ${side}` : ''}`);
  res.json({ ok: true });
});

export default r;
