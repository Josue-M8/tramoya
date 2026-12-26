// Instantánea completa de los datos visibles para el usuario + canal de eventos en vivo.
import { Router } from 'express';
import { all, get, getSetting } from '../db.js';
import { requireAuth } from '../auth.js';
import { can, isAdmin, isJefe } from '../perms.js';
import { onlineUserIds, subscribe } from '../realtime.js';

const r = Router();

const USER_COLS = 'id, username, name, role, side_id, is_mic_manager, can_control_live, active, phone, created_at';
const bools = (rows, keys) => rows.map((x) => { for (const k of keys) x[k] = !!x[k]; return x; });

export function buildState(me) {
  const staff = isAdmin(me) || isJefe(me);
  const live = get('SELECT * FROM live_state WHERE id = 1');
  live.active = !!live.active;
  live.completed = all('SELECT scene_id FROM live_completed').map((x) => x.scene_id);
  return {
    me,
    serverTime: new Date().toISOString(),
    settings: {
      play_title: getSetting('play_title', 'Obra sin título'),
      company: getSetting('company', ''),
      venue: getSetting('venue', ''),
      jefe_can_edit_scenes: getSetting('jefe_can_edit_scenes', '1') === '1',
    },
    sides: all('SELECT * FROM sides ORDER BY sort, id'),
    users: bools(
      all(`SELECT ${USER_COLS} FROM users ${staff ? '' : 'WHERE active = 1'} ORDER BY name COLLATE NOCASE`),
      ['is_mic_manager', 'can_control_live', 'active']
    ),
    performances: all('SELECT * FROM performances ORDER BY date, time'),
    parts: all('SELECT * FROM parts ORDER BY sort, id'),
    scenes: all('SELECT * FROM scenes ORDER BY sort, id'),
    script_lines: all('SELECT * FROM script_lines ORDER BY scene_id, sort, id'),
    props: all('SELECT * FROM props ORDER BY name COLLATE NOCASE'),
    scene_props: all('SELECT * FROM scene_props ORDER BY scene_id, id'),
    actors: all('SELECT * FROM actors ORDER BY name COLLATE NOCASE'),
    mics: bools(all('SELECT * FROM mics ORDER BY length(code), code'), ['active']),
    mic_assignments: all('SELECT * FROM mic_assignments ORDER BY scene_id, mic_id'),
    duties: all('SELECT * FROM duties ORDER BY date DESC, side_id, id'),
    tasks: bools(all('SELECT * FROM tasks ORDER BY done, date IS NULL, date, id'), ['done']),
    live,
    audit: can.viewAudit(me) ? all('SELECT * FROM audit_log ORDER BY id DESC LIMIT 500') : [],
    online: onlineUserIds(),
  };
}

r.get('/state', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(buildState(req.user));
});

r.get('/events', requireAuth, (req, res) => subscribe(req, res, req.user));

export default r;
