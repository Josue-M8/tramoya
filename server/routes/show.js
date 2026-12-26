// Funciones, configuración, lados y control del modo En Vivo.
import { Router } from 'express';
import { all, get, run, setSetting, tx } from '../db.js';
import { assert, can } from '../perms.js';
import { bad, bool, changed, date, id, notFound, oneOf, str, time } from '../util.js';

const r = Router();
const ADMIN_ONLY = 'Sólo el administrador puede cambiar esto.';

// ---- Funciones y ensayos ----
function readPerf(b) {
  return {
    title: str(b.title, { max: 120, required: true, label: 'El título' }),
    kind: oneOf(b.kind || 'funcion', ['ensayo', 'funcion'], 'El tipo'),
    date: date(b.date),
    time: time(b.time),
    call_time: time(b.call_time, 'La hora de citación'),
    venue: str(b.venue, { max: 160, label: 'El lugar' }),
    notes: str(b.notes, { max: 1000, label: 'Las notas' }),
    status: oneOf(b.status || 'programada', ['programada', 'en_curso', 'finalizada'], 'El estado'),
  };
}

r.post('/performances', (req, res) => {
  assert(can.manageSettings(req.user), ADMIN_ONLY);
  const p = readPerf(req.body || {});
  const out = run('INSERT INTO performances (title, kind, date, time, call_time, venue, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    p.title, p.kind, p.date, p.time, p.call_time, p.venue, p.notes, p.status);
  changed(req.user, 'crear', 'funcion', Number(out.lastInsertRowid), `Programó "${p.title}" para el ${p.date}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/performances/:id', (req, res) => {
  assert(can.manageSettings(req.user), ADMIN_ONLY);
  const old = get('SELECT * FROM performances WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La función');
  const p = readPerf(req.body || {});
  run('UPDATE performances SET title=?, kind=?, date=?, time=?, call_time=?, venue=?, notes=?, status=? WHERE id=?',
    p.title, p.kind, p.date, p.time, p.call_time, p.venue, p.notes, p.status, old.id);
  changed(req.user, 'editar', 'funcion', old.id, `Editó "${p.title}"`);
  res.json({ ok: true });
});

r.delete('/performances/:id', (req, res) => {
  assert(can.manageSettings(req.user), ADMIN_ONLY);
  const old = get('SELECT * FROM performances WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('La función');
  const live = get('SELECT * FROM live_state WHERE id = 1');
  if (live.active && live.performance_id === old.id) throw bad('Esta función está en curso. Termínala antes de eliminarla.');
  run('DELETE FROM performances WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'funcion', old.id, `Eliminó "${old.title}" del ${old.date}`);
  res.json({ ok: true });
});

// ---- Configuración ----
r.put('/settings', (req, res) => {
  assert(can.manageSettings(req.user), ADMIN_ONLY);
  const b = req.body || {};
  setSetting('play_title', str(b.play_title, { max: 120, required: true, label: 'El título de la obra' }));
  setSetting('company', str(b.company, { max: 120, label: 'La compañía' }));
  setSetting('venue', str(b.venue, { max: 160, label: 'El teatro' }));
  setSetting('jefe_can_edit_scenes', bool(b.jefe_can_edit_scenes) ? '1' : '0');
  changed(req.user, 'editar', 'configuracion', null, 'Actualizó los datos de la obra y permisos');
  res.json({ ok: true });
});

// ---- Lados ----
function readSide(b) {
  const color = str(b.color, { max: 7, required: true, label: 'El color' });
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw bad('El color debe tener el formato #RRGGBB.');
  return {
    name: str(b.name, { max: 40, required: true, label: 'El nombre del lado' }),
    short: str(b.short, { max: 4, label: 'La abreviatura' }).toUpperCase(),
    color,
  };
}

r.post('/sides', (req, res) => {
  assert(can.manageSettings(req.user), ADMIN_ONLY);
  const s = readSide(req.body || {});
  const sort = (get('SELECT MAX(sort) AS m FROM sides').m ?? 0) + 1;
  const out = run('INSERT INTO sides (name, short, color, sort) VALUES (?, ?, ?, ?)', s.name, s.short || s.name[0].toUpperCase(), s.color, sort);
  changed(req.user, 'crear', 'lado', Number(out.lastInsertRowid), `Creó el lado ${s.name}`);
  res.json({ id: Number(out.lastInsertRowid) });
});

r.put('/sides/:id', (req, res) => {
  assert(can.manageSettings(req.user), ADMIN_ONLY);
  const old = get('SELECT * FROM sides WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El lado');
  const s = readSide(req.body || {});
  run('UPDATE sides SET name=?, short=?, color=? WHERE id=?', s.name, s.short || s.name[0].toUpperCase(), s.color, old.id);
  changed(req.user, 'editar', 'lado', old.id, `Editó el lado ${s.name}`);
  res.json({ ok: true });
});

r.delete('/sides/:id', (req, res) => {
  assert(can.manageSettings(req.user), ADMIN_ONLY);
  const old = get('SELECT * FROM sides WHERE id = ?', Number(req.params.id));
  if (!old) throw notFound('El lado');
  if (get('SELECT COUNT(*) AS n FROM sides').n <= 1) throw bad('Debe existir al menos un lado.');
  run('DELETE FROM sides WHERE id = ?', old.id);
  changed(req.user, 'eliminar', 'lado', old.id, `Eliminó el lado ${old.name}`);
  res.json({ ok: true });
});

// ---- En Vivo ----
const NO_LIVE = 'No tienes permiso para controlar la función en vivo.';
const sceneIds = () => all('SELECT id FROM scenes ORDER BY sort, id').map((x) => x.id);
const liveRow = () => get('SELECT * FROM live_state WHERE id = 1');
const sceneLabel = (sid) => {
  const s = get('SELECT number, name FROM scenes WHERE id = ?', sid);
  return s ? `escena ${s.number}: ${s.name}` : 'sin escena';
};

r.post('/live/start', (req, res) => {
  assert(can.controlLive(req.user), NO_LIVE);
  const perfId = id(req.body?.performance_id, 'La función');
  const ids = sceneIds();
  if (!ids.length) throw bad('No hay escenas. Crea al menos una escena antes de iniciar.');
  const perf = perfId ? get('SELECT * FROM performances WHERE id = ?', perfId) : null;
  if (perfId && !perf) throw notFound('La función');
  tx(() => {
    run('DELETE FROM live_completed');
    run("UPDATE performances SET status = 'programada' WHERE status = 'en_curso'");
    if (perf) run("UPDATE performances SET status = 'en_curso' WHERE id = ?", perf.id);
    run(
      "UPDATE live_state SET active = 1, performance_id = ?, current_scene_id = ?, started_at = ?, scene_started_at = ?, started_by = ?, ended_at = NULL, message = '' WHERE id = 1",
      perf?.id ?? null, ids[0], new Date().toISOString(), new Date().toISOString(), req.user.name
    );
  });
  changed(req.user, 'iniciar', 'en_vivo', perf?.id ?? null, `Inició el teatro${perf ? ` (${perf.title})` : ''}`);
  res.json({ ok: true });
});

r.post('/live/stop', (req, res) => {
  assert(can.controlLive(req.user), NO_LIVE);
  const live = liveRow();
  if (!live.active) throw bad('El teatro no está en curso.');
  tx(() => {
    if (live.performance_id) run("UPDATE performances SET status = 'finalizada' WHERE id = ?", live.performance_id);
    run("UPDATE live_state SET active = 0, ended_at = ?, message = '' WHERE id = 1", new Date().toISOString());
  });
  changed(req.user, 'terminar', 'en_vivo', live.performance_id, 'Terminó la función en vivo');
  res.json({ ok: true });
});

function moveTo(req, sceneId, verb) {
  const live = liveRow();
  if (!live.active) throw bad('El teatro no está en curso.');
  if (live.current_scene_id === sceneId) return;
  run('UPDATE live_state SET current_scene_id = ?, scene_started_at = ? WHERE id = 1', sceneId, new Date().toISOString());
  changed(req.user, verb, 'en_vivo', sceneId, `${verb === 'avanzar' ? 'Avanzó' : verb === 'retroceder' ? 'Retrocedió' : 'Saltó'} a la ${sceneLabel(sceneId)}`);
}

r.post('/live/next', (req, res) => {
  assert(can.controlLive(req.user), NO_LIVE);
  const ids = sceneIds();
  const live = liveRow();
  const i = ids.indexOf(live.current_scene_id);
  if (i >= ids.length - 1) throw bad('Ya estás en la última escena.');
  // Avanzar marca la escena que termina como completada.
  if (i >= 0) run('INSERT OR IGNORE INTO live_completed (scene_id) VALUES (?)', ids[i]);
  moveTo(req, ids[i + 1], 'avanzar');
  res.json({ ok: true });
});

r.post('/live/prev', (req, res) => {
  assert(can.controlLive(req.user), NO_LIVE);
  const ids = sceneIds();
  const i = ids.indexOf(liveRow().current_scene_id);
  if (i <= 0) throw bad('Ya estás en la primera escena.');
  moveTo(req, ids[i - 1], 'retroceder');
  res.json({ ok: true });
});

r.post('/live/goto', (req, res) => {
  assert(can.controlLive(req.user), NO_LIVE);
  const sid = id(req.body?.scene_id, 'La escena');
  if (!sid || !get('SELECT id FROM scenes WHERE id = ?', sid)) throw notFound('La escena');
  moveTo(req, sid, 'saltar');
  res.json({ ok: true });
});

r.post('/live/complete', (req, res) => {
  assert(can.controlLive(req.user), NO_LIVE);
  const sid = id(req.body?.scene_id, 'La escena');
  if (!sid || !get('SELECT id FROM scenes WHERE id = ?', sid)) throw notFound('La escena');
  const done = bool(req.body?.done);
  if (done) run('INSERT OR IGNORE INTO live_completed (scene_id) VALUES (?)', sid);
  else run('DELETE FROM live_completed WHERE scene_id = ?', sid);
  changed(req.user, done ? 'completar' : 'reabrir', 'en_vivo', sid, `${done ? 'Completó' : 'Reabrió'} la ${sceneLabel(sid)}`);
  res.json({ ok: true });
});

/** Aviso corto visible en todas las pantallas En Vivo (por ejemplo "Atentos: cambio rápido"). */
r.post('/live/message', (req, res) => {
  assert(can.controlLive(req.user), NO_LIVE);
  const text = str(req.body?.text, { max: 140, label: 'El aviso' });
  run('UPDATE live_state SET message = ? WHERE id = 1', text);
  changed(req.user, 'aviso', 'en_vivo', null, text ? `Envió el aviso: "${text}"` : 'Borró el aviso en vivo');
  res.json({ ok: true });
});

export default r;
