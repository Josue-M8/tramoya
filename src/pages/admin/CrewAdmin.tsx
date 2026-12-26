import { useMemo, useState } from 'react';
import { Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useData } from '../../store';
import { del, patch, post, put } from '../../api';
import { Empty, Field, Modal, PageHead, Seg, SideTag, sideStyle, useDeleter, useForm } from '../../ui';
import { cx, fmtDay, fmtShort, indexes, isAdmin, ownsSide, relDay, todayISO } from '../../lib';
import type { Task } from '../../types';

export default function CrewAdmin() {
  const { data, run } = useData();
  const ix = useMemo(() => indexes(data), [data]);
  const me = data.me;
  const remove = useDeleter();
  const [view, setView] = useState<'dia' | 'historial'>('dia');
  const [day, setDay] = useState(todayISO());
  const [dutyOpen, setDutyOpen] = useState<number | null>(null); // lado del formulario
  const [duty, setDutyField, setDuty] = useForm({ user_id: '', role_label: '', notes: '' });
  const [taskForm, setTaskForm] = useState<{ open: boolean; task?: Task | null }>({ open: false });
  const [copyFrom, setCopyFrom] = useState('');
  const [histUser, setHistUser] = useState('');

  const mySides = data.sides.filter((s) => ownsSide(me, s.id));
  const perfDays = [...new Set(data.performances.filter((p) => p.date >= todayISO()).map((p) => p.date))].slice(0, 5);
  const dutyDays = [...new Set(data.duties.map((d) => d.date))].sort().reverse();

  const addDuty = async (sideId: number) => {
    const ok = await run(() => post('/duties', { ...duty, user_id: Number(duty.user_id) || null, side_id: sideId, date: day }), 'Encargado asignado');
    if (ok) { setDutyOpen(null); setDuty({ user_id: '', role_label: '', notes: '' }); }
  };
  const copy = async () => {
    if (!copyFrom) return;
    await run(() => post('/duties/copy', { from: copyFrom, to: day }), 'Encargados copiados');
    setCopyFrom('');
  };

  const tasksOfDay = data.tasks.filter((t) => t.date === day && (isAdmin(me) || t.side_id === me.side_id));
  const generalTasks = data.tasks.filter((t) => !t.date && (isAdmin(me) || t.side_id === me.side_id));

  return (
    <>
      <PageHead title="Encargados y tareas" sub="Asigna responsables por día y lado, y define sus tareas."
        actions={<Seg label="Vista" value={view} onChange={setView} options={[{ value: 'dia', label: 'Por día' }, { value: 'historial', label: 'Historial' }]} />} />

      {view === 'dia' ? (
        <>
          <div className="day-picker">
            <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Día" />
            <button className={cx('chip', day === todayISO() && 'on')} onClick={() => setDay(todayISO())}>Hoy</button>
            {perfDays.filter((d) => d !== todayISO()).map((d) => (
              <button key={d} className={cx('chip', day === d && 'on')} onClick={() => setDay(d)}>{fmtShort(d)}</button>
            ))}
            <span className="grow" />
            <span className="inline-add">
              <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} aria-label="Copiar desde">
                <option value="">Copiar encargados de…</option>
                {dutyDays.filter((d) => d !== day).map((d) => <option key={d} value={d}>{fmtShort(d)}</option>)}
              </select>
              <button className="btn ghost sm" onClick={copy} disabled={!copyFrom}><Copy size={14} /> Copiar</button>
            </span>
          </div>
          <h2 className="day-title">{fmtDay(day)} <span className="muted">{relDay(day)}</span></h2>

          <div className="side-columns big">
            {data.sides.map((s) => {
              const list = data.duties.filter((d) => d.date === day && d.side_id === s.id);
              const can = ownsSide(me, s.id);
              const candidates = data.users.filter((u) => u.active && (isAdmin(me) || u.side_id === s.id) && !list.some((d) => d.user_id === u.id));
              return (
                <section key={s.id} className="side-col panel" style={sideStyle(s)}>
                  <h3 className="side-col-head">{s.name} <span className="count">{list.length}</span></h3>
                  {list.length === 0 && <p className="muted small">Nadie asignado este día.</p>}
                  <ul className="people">
                    {list.map((d) => (
                      <li key={d.id}>
                        <span className="person">
                          <strong>{ix.user.get(d.user_id)?.name ?? 'Usuario eliminado'}</strong>
                          <small>{d.role_label || 'Sin función definida'}{d.notes ? `. ${d.notes}` : ''}</small>
                        </span>
                        {can && <button className="icon-btn danger" onClick={() => remove(`a ${ix.user.get(d.user_id)?.name} de este día`, () => del(`/duties/${d.id}`))} aria-label="Quitar"><Trash2 size={16} /></button>}
                      </li>
                    ))}
                  </ul>
                  {can && (dutyOpen === s.id ? (
                    <div className="mini-form">
                      <select value={duty.user_id} onChange={setDutyField('user_id')} aria-label="Persona">
                        <option value="">Elige a una persona…</option>
                        {candidates.map((u) => <option key={u.id} value={u.id}>{u.name}{u.side_id && u.side_id !== s.id ? ` (${ix.side.get(u.side_id)?.name})` : ''}</option>)}
                      </select>
                      <input placeholder="Función (ej.: utilería, telón)" value={duty.role_label} onChange={setDutyField('role_label')} />
                      <input placeholder="Nota opcional" value={duty.notes} onChange={setDutyField('notes')} />
                      <div className="row-actions">
                        <button className="btn ghost sm" onClick={() => setDutyOpen(null)}>Cancelar</button>
                        <button className="btn primary sm" onClick={() => addDuty(s.id)} disabled={!duty.user_id}>Asignar</button>
                      </div>
                    </div>
                  ) : (
                    <button className="btn ghost sm" onClick={() => setDutyOpen(s.id)}><Plus size={14} /> Asignar encargado</button>
                  ))}
                </section>
              );
            })}
          </div>

          <div className="sub-head spaced">
            <h2>Tareas del día</h2>
            {mySides.length > 0 && <button className="btn primary" onClick={() => setTaskForm({ open: true })}><Plus size={16} /> Nueva tarea</button>}
          </div>
          <TaskTable tasks={tasksOfDay} onEdit={(t) => setTaskForm({ open: true, task: t })} />
          {generalTasks.length > 0 && <>
            <h3 className="sub-title">Tareas sin fecha</h3>
            <TaskTable tasks={generalTasks} onEdit={(t) => setTaskForm({ open: true, task: t })} />
          </>}
        </>
      ) : (
        <>
          <div className="filters">
            <select value={histUser} onChange={(e) => setHistUser(e.target.value)} aria-label="Persona">
              <option value="">Todas las personas</option>
              {data.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          {dutyDays.length === 0 ? <Empty title="Aún no hay asignaciones" /> : (
            <div className="history">
              {dutyDays.map((d) => {
                const list = data.duties.filter((x) => x.date === d && (!histUser || x.user_id === Number(histUser)) && (isAdmin(me) || x.side_id === me.side_id));
                if (!list.length) return null;
                return (
                  <section key={d} className="history-day">
                    <h3><button className="link" onClick={() => { setDay(d); setView('dia'); }}>{fmtDay(d)}</button> <span className="muted small">{relDay(d)}</span></h3>
                    <ul>
                      {list.map((x) => (
                        <li key={x.id} style={sideStyle(ix.side.get(x.side_id ?? 0))}>
                          <SideTag side={ix.side.get(x.side_id ?? 0)} short />
                          <strong>{ix.user.get(x.user_id)?.name}</strong>
                          <span className="muted">{x.role_label}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      <TaskForm open={taskForm.open} task={taskForm.task} day={day} onClose={() => setTaskForm({ open: false })} />
    </>
  );
}

function TaskTable({ tasks, onEdit }: { tasks: Task[]; onEdit: (t: Task) => void }) {
  const { data, run } = useData();
  const ix = indexes(data);
  const remove = useDeleter();
  const me = data.me;
  if (!tasks.length) return <p className="muted small">No hay tareas.</p>;
  return (
    <ul className="task-list boxed">
      {tasks.map((t) => {
        const can = ownsSide(me, t.side_id);
        return (
          <li key={t.id} className={cx('task', t.done && 'is-done')} style={sideStyle(ix.side.get(t.side_id ?? 0))}>
            <button className={cx('check', t.done && 'on')} onClick={() => run(() => patch(`/tasks/${t.id}/done`, { done: !t.done }))} aria-label={t.done ? 'Reabrir tarea' : 'Completar tarea'} aria-pressed={t.done}>
              <Check size={18} />
            </button>
            <div className="task-text">
              <span className="task-title">{t.title}</span>
              <span className="task-meta">
                <SideTag side={ix.side.get(t.side_id ?? 0)} short />
                <span>{t.assigned_to ? ix.user.get(t.assigned_to)?.name : 'Todo el lado'}</span>
                {t.scene_id && <span>Escena {ix.scene.get(t.scene_id)?.number}</span>}
                {t.done && t.done_by && <span>Hecha por {ix.user.get(t.done_by)?.name}</span>}
              </span>
              {t.description && <span className="muted small">{t.description}</span>}
            </div>
            {can && <span className="row-actions">
              <button className="icon-btn" onClick={() => onEdit(t)} aria-label="Editar"><Pencil size={16} /></button>
              <button className="icon-btn danger" onClick={() => remove(`la tarea "${t.title}"`, () => del(`/tasks/${t.id}`))} aria-label="Eliminar"><Trash2 size={16} /></button>
            </span>}
          </li>
        );
      })}
    </ul>
  );
}

function TaskForm({ open, task, day, onClose }: { open: boolean; task?: Task | null; day: string; onClose: () => void }) {
  const { data, run } = useData();
  const me = data.me;
  const sides = data.sides.filter((s) => ownsSide(me, s.id));
  const init = () => task
    ? { title: task.title, description: task.description, date: task.date ?? '', side_id: String(task.side_id ?? ''), assigned_to: String(task.assigned_to ?? ''), scene_id: String(task.scene_id ?? '') }
    : { title: '', description: '', date: day, side_id: String(sides[0]?.id ?? ''), assigned_to: '', scene_id: '' };
  const [v, set, setV] = useForm(init());
  const [lastKey, setLastKey] = useState('');
  const key = `${open}-${task?.id ?? 'new'}-${day}`;
  if (key !== lastKey) { setLastKey(key); if (open) setV(init()); }
  const people = data.users.filter((u) => u.active && (!v.side_id || u.side_id === Number(v.side_id)));
  const save = async () => {
    const body = { ...v, date: v.date || null, side_id: Number(v.side_id) || null, assigned_to: Number(v.assigned_to) || null, scene_id: Number(v.scene_id) || null };
    if (await run(() => (task ? put(`/tasks/${task.id}`, body) : post('/tasks', body)), task ? 'Tarea guardada' : 'Tarea creada')) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={task ? 'Editar tarea' : 'Nueva tarea'}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>{task ? 'Guardar tarea' : 'Crear tarea'}</button></>}>
      <div className="form-grid">
        <Field label="Tarea" full><input value={v.title} onChange={set('title')} maxLength={160} placeholder="Ej.: revisar pilas del farol" /></Field>
        <Field label="Fecha" hint="Déjala vacía para una tarea general."><input type="date" value={v.date} onChange={set('date')} /></Field>
        <Field label="Lado">
          <select value={v.side_id} onChange={(e) => setV((o) => ({ ...o, side_id: e.target.value, assigned_to: '' }))} disabled={sides.length <= 1}>
            {isAdmin(me) && <option value="">General (sin lado)</option>}
            {sides.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Responsable">
          <select value={v.assigned_to} onChange={set('assigned_to')}>
            <option value="">Todo el lado</option>
            {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Field>
        <Field label="Escena relacionada">
          <select value={v.scene_id} onChange={set('scene_id')}>
            <option value="">Ninguna</option>
            {data.scenes.map((s) => <option key={s.id} value={s.id}>{s.number}. {s.name}</option>)}
          </select>
        </Field>
        <Field label="Detalle" full><textarea rows={2} value={v.description} onChange={set('description')} /></Field>
      </div>
    </Modal>
  );
}
