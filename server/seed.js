// Datos iniciales de ejemplo. Se cargan solos la primera vez (base vacía).
// `npm run reset` borra la base y la vuelve a crear desde cero (ver reset.js).
import { hashPassword } from './auth.js';

const iso = (d) => d.toISOString().slice(0, 10);
const plus = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return iso(new Date(d.getTime() - d.getTimezoneOffset() * 60000));
};

export function seed({ get, run, tx, setSetting }) {
  if (get('SELECT COUNT(*) AS n FROM users').n > 0) return false;
  tx(() => {
    setSetting('play_title', 'El farolero de la bahía');
    setSetting('company', 'Compañía de teatro universitaria');
    setSetting('venue', 'Auditorio principal');
    setSetting('jefe_can_edit_scenes', '1');

    const L = Number(run("INSERT INTO sides (name, short, color, sort) VALUES ('Izquierdo', 'IZQ', '#F5A524', 1)").lastInsertRowid);
    const R = Number(run("INSERT INTO sides (name, short, color, sort) VALUES ('Derecho', 'DER', '#5AB4FF', 2)").lastInsertRowid);

    const user = (username, name, pw, role, side, mic = 0, live = 0) =>
      Number(run(
        'INSERT INTO users (username, name, password_hash, role, side_id, is_mic_manager, can_control_live) VALUES (?, ?, ?, ?, ?, ?, ?)',
        username, name, hashPassword(pw), role, side, mic, live
      ).lastInsertRowid);

    user('admin', 'Dirección general', 'admin123', 'admin', null, 1, 1);
    const carla = user('carla', 'Carla Méndez', 'teatro123', 'jefe', L);
    const andres = user('andres', 'Andrés Paz', 'teatro123', 'jefe', R);
    const rosa = user('rosa', 'Rosa Quispe', 'teatro123', 'usuario', L, 1, 0);
    const mateo = user('mateo', 'Mateo Rivas', 'teatro123', 'usuario', L);
    const luis = user('luis', 'Luis Torres', 'teatro123', 'usuario', R);
    const vale = user('valeria', 'Valeria Soto', 'teatro123', 'usuario', R);

    run("INSERT INTO performances (title, kind, date, time, call_time, venue) VALUES ('Ensayo general', 'ensayo', ?, '18:00', '16:30', 'Auditorio principal')", plus(2));
    run("INSERT INTO performances (title, kind, date, time, call_time, venue, notes) VALUES ('Función de estreno', 'funcion', ?, '19:30', '17:30', 'Auditorio principal', 'Sala llena. Revisar pilas de todos los micrófonos a las 18:30.')", plus(6));
    run("INSERT INTO performances (title, kind, date, time, call_time, venue) VALUES ('Segunda función', 'funcion', ?, '19:30', '17:30', 'Auditorio principal')", plus(7));

    const p1 = Number(run("INSERT INTO parts (name, sort) VALUES ('Primer acto', 1)").lastInsertRowid);
    const p2 = Number(run("INSERT INTO parts (name, sort) VALUES ('Segundo acto', 2)").lastInsertRowid);
    const scene = (part, n, name, dur, desc, notes) =>
      Number(run('INSERT INTO scenes (part_id, number, name, sort, duration_min, description, special_notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
        part, String(n), name, n, dur, desc, notes).lastInsertRowid);
    const s1 = scene(p1, 1, 'La llegada del barco', 8, 'Muelle al atardecer.', 'Entrar en penumbra. El farol debe estar encendido antes de abrir telón.');
    const s2 = scene(p1, 2, 'El mercado', 10, 'Plaza del pueblo con puestos.', 'Cambio rápido: menos de 40 segundos para montar los puestos.');
    const s3 = scene(p1, 3, 'Tormenta en el faro', 7, 'Interior del faro.', 'Sin luz de trabajo entre bastidores durante toda la escena.');
    const s4 = scene(p2, 4, 'La carta', 9, 'Casa del farolero.', '');
    const s5 = scene(p2, 5, 'Amanecer', 6, 'Muelle, final.', 'Telón lento al terminar. Todo el elenco sale por el lado derecho.');

    const prop = (name, qty, side, loc, desc = '') =>
      Number(run('INSERT INTO props (name, total_qty, side_id, location, description) VALUES (?, ?, ?, ?, ?)', name, qty, side, loc, desc).lastInsertRowid);
    const farol = prop('Farol de aceite', 1, L, 'Mesa de utilería izquierda', 'Luz LED a pilas, revisar encendido.');
    const baul = prop('Baúl de madera', 1, R, 'Fondo derecho');
    const cajas = prop('Cajas de fruta', 3, L, 'Bajo la escalera izquierda');
    const red = prop('Red de pesca', 1, R, 'Perchero derecho');
    const carta = prop('Carta sellada', 1, L, 'Mesa de utilería izquierda');
    const sillas = prop('Silla', 2, R, 'Fondo derecho');
    const paraguas = prop('Paraguas', 2, R, 'Perchero derecho');

    const sp = (scene, prop, qty, side, resp, enter, exit, instr) =>
      run('INSERT INTO scene_props (scene_id, prop_id, quantity, side_id, responsible_id, enter_cue, exit_cue, instructions) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        scene, prop, qty, side, resp, enter, exit, instr);
    sp(s1, farol, 1, L, mateo, 'Antes de abrir telón', 'Al apagón final de la escena', 'Colocarlo encendido sobre el muelle, marca amarilla.');
    sp(s1, red, 1, R, luis, 'Con la entrada del capitán', 'Se queda para la escena 2', 'Entregarla al actor en la pierna 2 derecha.');
    sp(s2, cajas, 3, L, mateo, 'En el cambio de escena (oscuro)', 'Al terminar la canción del mercado', 'Apilar dos y dejar una abierta con fruta.');
    sp(s2, paraguas, 2, R, vale, 'Cuando empieza a llover (efecto de sonido)', 'Al salir del mercado', 'Entregar cerrados.');
    sp(s3, farol, 1, L, mateo, 'Al iniciar la tormenta', 'Apagón final', 'El actor lo toma de la pierna 1 izquierda.');
    sp(s4, carta, 1, L, rosa, 'Antes de que Marina entre', 'La lleva el actor al salir', 'Sellada con cera roja, sin abrir.');
    sp(s4, sillas, 2, R, luis, 'Cambio de escena (oscuro)', 'Cambio a escena 5', 'Una a cada lado de la mesa.');
    sp(s4, baul, 1, R, vale, 'Cambio de escena (oscuro)', 'Final de la obra', 'Entre dos personas, sin arrastrar.');
    sp(s5, red, 1, R, luis, 'Inicio de la escena', 'Telón', '');

    const actor = (name, character) => Number(run('INSERT INTO actors (name, character) VALUES (?, ?)', name, character).lastInsertRowid);
    const juan = actor('Juan', 'Tomás, el farolero');
    const pedro = actor('Pedro', 'Capitán Ruiz');
    const lucia = actor('Lucía', 'Marina');
    const sofia = actor('Sofía', 'Vendedora');

    const mic = (code, type, ch) => Number(run('INSERT INTO mics (code, type, channel) VALUES (?, ?, ?)', code, type, ch).lastInsertRowid);
    const m1 = mic('M1', 'diadema', 'Canal 1');
    const m2 = mic('M2', 'diadema', 'Canal 2');
    const m3 = mic('M3', 'solapa', 'Canal 3');
    mic('M4', 'mano', 'Canal 4');

    const ma = (scene, mic, actor, side, from, to, dm, rm) =>
      run('INSERT INTO mic_assignments (scene_id, mic_id, actor_id, side_id, receive_from, deliver_to, deliver_moment, return_moment) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        scene, mic, actor, side, from, to, dm, rm);
    ma(s1, m1, juan, L, 'Encargado de micrófonos', 'Pedro', '15 min antes de abrir telón', 'Al salir de escena 1');
    ma(s2, m1, pedro, L, 'Juan', 'Encargado de micrófonos', 'Al terminar escena 1', 'Al salir de escena 2');
    ma(s1, m2, lucia, R, '', '', 'En camerino', '');
    ma(s2, m2, lucia, R, '', '', '', '');
    ma(s2, m3, sofia, R, '', '', 'Antes del cambio', 'Al salir del mercado');
    ma(s4, m2, lucia, R, '', '', '', 'Al terminar la obra');
    ma(s4, m1, juan, L, '', '', '', '');

    const duty = (date, u, side, role) => run('INSERT INTO duties (date, user_id, side_id, role_label) VALUES (?, ?, ?, ?)', date, u, side, role);
    for (const d of [plus(0), plus(2), plus(6)]) {
      duty(d, carla, L, 'Jefa de lado');
      duty(d, mateo, L, 'Utilería');
      duty(d, rosa, L, 'Micrófonos');
      duty(d, andres, R, 'Jefe de lado');
      duty(d, luis, R, 'Utilería y escenografía');
      duty(d, vale, R, 'Telón y utilería');
    }

    const task = (title, date, side, to, scene = null) =>
      run('INSERT INTO tasks (title, date, side_id, assigned_to, scene_id) VALUES (?, ?, ?, ?, ?)', title, date, side, to, scene);
    task('Probar encendido del farol y cambiar pilas', plus(0), L, mateo, s1);
    task('Marcar posiciones de las cajas con cinta', plus(0), L, mateo, s2);
    task('Revisar pilas de M1 a M4', plus(0), L, rosa);
    task('Ordenar perchero derecho', plus(0), R, luis);
    task('Probar apertura del baúl', plus(0), R, vale, s4);
    task('Revisión general de piernas y pasillos', plus(0), R, andres);
  });
  return true;
}
