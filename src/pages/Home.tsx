import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Check, MapPin, Play, Radio } from 'lucide-react';
import { useData } from '../store';
import { post, patch } from '../api';
import { Empty, Field, Modal, Progress, Seg, SideTag, sideStyle } from '../ui';
import {
  canControlLive, canPropStatus, cap, cx, fmtDay, fmtShort, indexes, isAdmin, nextPerformance,
  ownsSide, propStatusLabel, relDay, ROLE_NAME, todayISO,
} from '../lib';
import type { Task } from '../types';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

export default function Home() {
  const { data, run } = useData();
  const nav = useNavigate();
  const now = useClock();
  const ix = useMemo(() => indexes(data), [data]);
  const me = data.me;
  const next = nextPerformance(data.performances);
  const today = todayISO();

  // "Encargados del día": hoy; si hoy no hay nadie, el día de la próxima función.
  const [dayMode, setDayMode] = useState<'hoy' | 'funcion'>('hoy');
  const dutyDay = dayMode === 'hoy' || !next ? today : next.date;
  const dutiesOfDay = data.duties.filter((d) => d.date === dutyDay);

  const [startOpen, setStartOpen] = useState(false);
  const [perfId, setPerfId] = useState<string>('');

  // Tareas pendientes visibles para mí.
  const myTasks = data.tasks.filter((t) => {
    if (t.done) return false;
    if (isAdmin(me)) return true;
    if (me.role === 'jefe') return t.side_id === me.side_id || t.assigned_to === me.id;
    return t.assigned_to === me.id || (t.side_id != null && t.side_id === me.side_id && t.assigned_to == null);
  });
  const doneToday = data.tasks.filter((t) => t.done && t.done_at?.slice(0, 10) === today).length;

  const myProps = data.scene_props.filter((sp) => sp.responsible_id === me.id);

  const toggleTask = (t: Task) => run(() => patch(`/tasks/${t.id}/done`, { done: !t.done }), t.done ? 'Tarea reabierta' : 'Tarea completada');

  const startTheatre = async () => {
    const ok = await run(() => post('/live/start', { performance_id: perfId ? Number(perfId) : null }), 'Teatro iniciado');
    if (ok) {
      setStartOpen(false);
      nav('/en-vivo');
    }
  };

  const hour = now.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  const secs = String(now.getSeconds()).padStart(2, '0');

  return (
    <div className="page home">
      <section className="home-top">
        <div className="clock">
          <div className="clock-time" aria-label={`Hora del teatro ${hour}`}>
            {hour}<span className="clock-secs">{secs}</span>
          </div>
          <div className="clock-date">{cap(now.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</div>
          <div className="clock-play">{data.settings.play_title}{data.settings.company ? ` — ${data.settings.company}` : ''}</div>
        </div>

        <div className="go-zone">
          {data.live.active ? (
            <button className="go-btn running" onClick={() => nav('/en-vivo')}>
              <Radio size={28} aria-hidden />
              <span>Teatro en curso</span>
              <small>Ir a la vista en vivo</small>
            </button>
          ) : canControlLive(me) ? (
            <button className="go-btn" onClick={() => { setPerfId(next ? String(next.id) : ''); setStartOpen(true); }}>
              <Play size={30} aria-hidden fill="currentColor" />
              <span>Iniciar teatro</span>
              <small>Activa el modo en vivo para todos</small>
            </button>
          ) : (
            <div className="go-wait">
              <span className="go-wait-dot" />
              El teatro aún no ha empezado. Cuando el administrador lo inicie, la vista en vivo se abrirá aquí.
            </div>
          )}
        </div>
      </section>

      <div className="home-grid">
        <section className="panel next-show">
          <h2 className="panel-title"><CalendarClock size={18} /> Próxima presentación</h2>
          {next ? (
            <div className="show-info">
              <div className="show-when">
                <span className="show-rel">{relDay(next.date)}</span>
                <span className="show-title">{next.title}</span>
                <span className="show-date">{fmtDay(next.date)}</span>
              </div>
              <dl className="show-facts">
                <div><dt>Función</dt><dd>{next.time || '—'}</dd></div>
                <div><dt>Citación</dt><dd>{next.call_time || '—'}</dd></div>
                <div><dt>Tipo</dt><dd>{next.kind === 'funcion' ? 'Función' : 'Ensayo'}</dd></div>
              </dl>
              {next.venue && <p className="show-venue"><MapPin size={16} /> {next.venue}</p>}
              {next.notes && <p className="show-notes">{next.notes}</p>}
            </div>
          ) : (
            <Empty title="No hay presentaciones programadas">
              {isAdmin(me) ? 'Prográmalas en Administración, pestaña Funciones.' : 'El administrador aún no ha programado la próxima.'}
            </Empty>
          )}
        </section>

        <section className="panel readiness">
          <h2 className="panel-title">Preparación por lado</h2>
          <div className="ready-list">
            {data.sides.map((s) => {
              const sps = data.scene_props.filter((x) => x.side_id === s.id);
              const ready = sps.filter((x) => x.status !== 'pendiente').length;
              const tasks = data.tasks.filter((t) => t.side_id === s.id && (t.date == null || t.date === today));
              const tdone = tasks.filter((t) => t.done).length;
              const complete = sps.length + tasks.length > 0 && ready === sps.length && tdone === tasks.length;
              return (
                <div key={s.id} className="ready-row" style={sideStyle(s)}>
                  <div className="ready-head">
                    <SideTag side={s} />
                    <span className={cx('ready-state', complete ? 'ok' : 'wait')}>{complete ? 'Listo' : 'En preparación'}</span>
                  </div>
                  <div className="ready-metric"><span>Utilería preparada</span><b>{ready}/{sps.length}</b></div>
                  <Progress done={ready} total={sps.length} color={s.color} />
                  <div className="ready-metric"><span>Tareas de hoy</span><b>{tdone}/{tasks.length}</b></div>
                  <Progress done={tdone} total={tasks.length} color={s.color} />
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel duties">
          <div className="panel-title-row">
            <h2 className="panel-title">Encargados del día</h2>
            {next && next.date !== today && (
              <Seg label="Día" value={dayMode} onChange={setDayMode}
                options={[{ value: 'hoy', label: 'Hoy' }, { value: 'funcion', label: fmtShort(next.date) }]} />
            )}
          </div>
          <div className="side-columns">
            {data.sides.map((s) => {
              const list = dutiesOfDay.filter((d) => d.side_id === s.id);
              return (
                <div key={s.id} className="side-col" style={sideStyle(s)}>
                  <h3 className="side-col-head">{s.name}</h3>
                  {list.length === 0 ? (
                    <p className="muted small">Nadie asignado.</p>
                  ) : (
                    <ul className="people">
                      {list.map((d) => {
                        const u = ix.user.get(d.user_id);
                        const online = data.online.includes(d.user_id);
                        return (
                          <li key={d.id}>
                            <span className={cx('presence', online && 'on')} title={online ? 'Conectado' : 'Desconectado'} />
                            <span className="person">
                              <strong>{u?.name ?? 'Usuario eliminado'}</strong>
                              <small>{d.role_label || (u ? ROLE_NAME[u.role] : '')}</small>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel tasks">
          <div className="panel-title-row">
            <h2 className="panel-title">Tareas pendientes <span className="count">{myTasks.length}</span></h2>
            {doneToday > 0 && <span className="muted small">{doneToday} completadas hoy</span>}
          </div>
          {myTasks.length === 0 ? (
            <Empty title="Todo listo">No tienes tareas pendientes.</Empty>
          ) : (
            <ul className="task-list">
              {myTasks.map((t) => {
                const side = t.side_id ? ix.side.get(t.side_id) : null;
                const who = t.assigned_to ? ix.user.get(t.assigned_to)?.name : 'Todo el lado';
                const sc = t.scene_id ? ix.scene.get(t.scene_id) : null;
                const canToggle = isAdmin(me) || ownsSide(me, t.side_id) || t.assigned_to === me.id || (t.assigned_to == null && t.side_id === me.side_id);
                return (
                  <li key={t.id} className="task" style={sideStyle(side)}>
                    <button className="check" onClick={() => toggleTask(t)} disabled={!canToggle} aria-label={`Marcar "${t.title}" como hecha`}>
                      <Check size={18} />
                    </button>
                    <div className="task-text">
                      <span className="task-title">{t.title}</span>
                      <span className="task-meta">
                        {side && <SideTag side={side} short />}
                        <span>{who}</span>
                        {sc && <span>Escena {sc.number}</span>}
                        {t.date && <span className={cx(t.date < today && 'late')}>{t.date === today ? 'Hoy' : fmtShort(t.date)}</span>}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {myProps.length > 0 && (
          <section className="panel mine">
            <h2 className="panel-title">Mis elementos de utilería</h2>
            <ul className="mine-list">
              {myProps.map((sp) => {
                const sc = ix.scene.get(sp.scene_id);
                return (
                  <li key={sp.id} style={sideStyle(ix.side.get(sp.side_id ?? 0))}>
                    <span className="mine-scene">Esc. {sc?.number}</span>
                    <span className="mine-name">{ix.prop.get(sp.prop_id)?.name}{sp.quantity > 1 ? ` ×${sp.quantity}` : ''}</span>
                    <span className="mine-cue">Entra: {sp.enter_cue || '—'}</span>
                    {canPropStatus(me, sp) && <span className={cx('pill', `st-${sp.status}`)}>{propStatusLabel(sp.status)}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <Modal
        open={startOpen}
        title="Iniciar teatro"
        onClose={() => setStartOpen(false)}
        footer={<><button className="btn ghost" onClick={() => setStartOpen(false)}>Cancelar</button><button className="btn primary go" onClick={startTheatre}><Play size={18} fill="currentColor" /> Iniciar ahora</button></>}
      >
        <div className="form-grid one">
          <Field label="¿Qué presentación empieza?">
            <select value={perfId} onChange={(e) => setPerfId(e.target.value)}>
              <option value="">Sin vincular (prueba o ensayo libre)</option>
              {data.performances.filter((p) => p.status !== 'finalizada').map((p) => (
                <option key={p.id} value={p.id}>{p.title} — {fmtShort(p.date)} {p.time}</option>
              ))}
            </select>
          </Field>
          <p className="muted">Todas las pantallas conectadas pasarán a la escena {data.scenes[0]?.number ?? '1'}. Las escenas completadas de la función anterior se reinician.</p>
        </div>
      </Modal>
    </div>
  );
}
