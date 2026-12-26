// Partes, escenas y guion.
import { Router } from 'express';
import { all, get, run, tx } from '../db.js';
import { assert, can } from '../perms.js';
import { bad, changed, id, int, notFound, oneOf, str } from '../util.js';

const r = Router();
const NO_SCENES = 'No tienes permiso para editar escenas. Pide al administrador que lo habilite.';

// ---- Partes ----
r.post('/parts', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const name = str(req.body?.name, { max: 80, required: true, label: 'El nombre de la parte' });
  const sort = (get('SELECT MAX(sort) AS m FROM parts').m ?? 0) + 1;
  const out = run('INSERT INTO parts (name, sort) VALUES (?, ?)', name, sort);
  changed(req.user, 'crear', 'parte', Number(out.lastInsertRowid), `Creó la parte "${name}"`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/parts/:id', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const p = get('SELECT * FROM parts WHERE id = ?', Number(req.params.id));
  if (!p) throw notFound('La parte');
  const name = str(req.body?.name, { max: 80, required: true, label: 'El nombre de la parte' });
  run('UPDATE parts SET name = ? WHERE id = ?', name, p.id);
  changed(req.user, 'editar', 'parte', p.id, `Renombró la parte "${p.name}" a "${name}"`);
  res.json({ ok: true });
});

r.delete('/parts/:id', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const p = get('SELECT * FROM parts WHERE id = ?', Number(req.params.id));
  if (!p) throw notFound('La parte');
  run('DELETE FROM parts WHERE id = ?', p.id);
  changed(req.user, 'eliminar', 'parte', p.id, `Eliminó la parte "${p.name}" (sus escenas quedan sin parte)`);
  res.json({ ok: true });
});

r.put('/parts-order', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const ids = (req.body?.ids || []).map((x) => int(x, { min: 1 }));
  tx(() => ids.forEach((pid, i) => run('UPDATE parts SET sort = ? WHERE id = ?', i + 1, pid)));
  changed(req.user, 'ordenar', 'parte', null, 'Reordenó las partes de la obra');
  res.json({ ok: true });
});

// ---- Escenas ----
function readScene(b) {
  const s = {
    part_id: id(b.part_id, 'La parte'),
    number: str(b.number, { max: 20, label: 'El número' }),
    name: str(b.name, { max: 120, required: true, label: 'El nombre de la escena' }),
    description: str(b.description, { max: 2000, label: 'La descripción' }),
    duration_min: int(b.duration_min, { min: 0, max: 600, nullable: true, label: 'La duración' }),
    special_notes: str(b.special_notes, { max: 2000, label: 'Las indicaciones especiales' }),
  };
  if (s.part_id && !get('SELECT id FROM parts WHERE id = ?', s.part_id)) throw bad('La parte elegida no existe.');
  return s;
}

r.post('/scenes', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const s = readScene(req.body || {});
  const sort = (get('SELECT MAX(sort) AS m FROM scenes').m ?? 0) + 1;
  if (!s.number) s.number = String(get('SELECT COUNT(*) AS n FROM scenes').n + 1);
  const out = run(
    'INSERT INTO scenes (part_id, number, name, sort, description, duration_min, special_notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
    s.part_id, s.number, s.name, sort, s.description, s.duration_min, s.special_notes
  );
  changed(req.user, 'crear', 'escena', Number(out.lastInsertRowid), `Creó la escena ${s.number}: ${s.name}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/scenes/:id', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const old = get('SELECT * FROM scenes WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La escena');
  const s = readScene(req.body || {});
  run(
    'UPDATE scenes SET part_id=?, number=?, name=?, description=?, duration_min=?, special_notes=? WHERE id=?',
    s.part_id, s.number, s.name, s.description, s.duration_min, s.special_notes, old.id
  );
  changed(req.user, 'editar', 'escena', old.id, `Editó la escena ${s.number}: ${s.name}`);
  res.json({ ok: true });
});

r.delete('/scenes/:id', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const old = get('SELECT * FROM scenes WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La escena');
  run('DELETE FROM scenes WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'escena', old.id, `Eliminó la escena ${old.number}: ${old.name}`);
  res.json({ ok: true });
});

/** Recibe la lista completa de ids en el orden nuevo. Opcionalmente renumera. */
r.put('/scenes-order', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const ids = (req.body?.ids || []).map((x) => int(x, { min: 1 }));
  const renumber = !!req.body?.renumber;
  tx(() =>
    ids.forEach((sid, i) => {
      if (renumber) run('UPDATE scenes SET sort = ?, number = ? WHERE id = ?', i + 1, String(i + 1), sid);
      else run('UPDATE scenes SET sort = ? WHERE id = ?', i + 1, sid);
    })
  );
  changed(req.user, 'ordenar', 'escena', null, renumber ? 'Reordenó y renumeró las escenas' : 'Reordenó las escenas');
  res.json({ ok: true });
});

// ---- Guion (diálogos e indicaciones por escena) ----
function readLine(b) {
  return {
    kind: oneOf(b.kind || 'dialogo', ['dialogo', 'indicacion'], 'El tipo de línea'),
    character: str(b.character, { max: 80, label: 'El personaje' }),
    text: str(b.text, { max: 4000, required: true, label: 'El texto' }),
  };
}

r.post('/scenes/:id/lines', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const sc = get('SELECT * FROM scenes WHERE id = ?', Number(req.params.id));
  if (!sc) throw notFound('La escena');
  const l = readLine(req.body || {});
  const sort = (get('SELECT MAX(sort) AS m FROM script_lines WHERE scene_id = ?', sc.id).m ?? 0) + 1;
  const out = run('INSERT INTO script_lines (scene_id, sort, kind, character, text) VALUES (?, ?, ?, ?, ?)', sc.id, sort, l.kind, l.character, l.text);
  changed(req.user, 'crear', 'guion', Number(out.lastInsertRowid), `Añadió ${l.kind === 'dialogo' ? 'un diálogo' : 'una indicación'} al guion de la escena ${sc.number}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/lines/:id', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const old = get('SELECT * FROM script_lines WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La línea del guion');
  const l = readLine(req.body || {});
  run('UPDATE script_lines SET kind=?, character=?, text=? WHERE id=?', l.kind, l.character, l.text, old.id);
  changed(req.user, 'editar', 'guion', old.id, 'Editó una línea del guion');
  res.json({ ok: true });
});

r.delete('/lines/:id', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const old = get('SELECT * FROM script_lines WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La línea del guion');
  run('DELETE FROM script_lines WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'guion', old.id, 'Eliminó una línea del guion');
  res.json({ ok: true });
});

r.put('/scenes/:id/lines-order', (req, res) => {
  assert(can.editScenes(req.user), NO_SCENES);
  const sid = Number(req.params.id);
  const ids = (req.body?.ids || []).map((x) => int(x, { min: 1 }));
  const own = new Set(all('SELECT id FROM script_lines WHERE scene_id = ?', sid).map((x) => x.id));
  tx(() => ids.filter((x) => own.has(x)).forEach((lid, i) => run('UPDATE script_lines SET sort = ? WHERE id = ?', i + 1, lid)));
  changed(req.user, 'ordenar', 'guion', sid, 'Reordenó el guion de una escena');
  res.json({ ok: true });
});

export default r;
