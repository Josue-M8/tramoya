import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useData } from '../../store';
import { del, post, put } from '../../api';
import { Field, Modal, PageHead, SideTag, useDeleter, useForm } from '../../ui';
import { cx, fmtDay, relDay } from '../../lib';
import type { Performance, Side } from '../../types';

const STATUS = { programada: 'Programada', en_curso: 'En curso', finalizada: 'Finalizada' };

export default function ShowsAdmin() {
  const { data, run } = useData();
  const remove = useDeleter();
  const [perfForm, setPerfForm] = useState<{ open: boolean; perf?: Performance | null }>({ open: false });
  const [sideForm, setSideForm] = useState<{ open: boolean; side?: Side | null }>({ open: false });
  const [s, setS] = useForm({ ...data.settings });
  const dirty = JSON.stringify(s) !== JSON.stringify(data.settings);

  return (
    <>
      <PageHead title="Funciones y obra" sub="Datos de la obra, calendario de presentaciones y lados del escenario." />

      <section className="panel">
        <h2 className="panel-title">Datos de la obra</h2>
        <div className="form-grid">
          <Field label="Título de la obra"><input value={s.play_title} onChange={setS('play_title')} maxLength={120} /></Field>
          <Field label="Compañía"><input value={s.company} onChange={setS('company')} maxLength={120} /></Field>
          <Field label="Teatro o sala"><input value={s.venue} onChange={setS('venue')} maxLength={160} /></Field>
          <fieldset className="field checks">
            <legend className="field-label">Permisos de jefes de lado</legend>
            <label className="check-label"><input type="checkbox" checked={s.jefe_can_edit_scenes} onChange={setS('jefe_can_edit_scenes')} /> Pueden crear, editar y ordenar escenas y guion</label>
          </fieldset>
        </div>
        <div className="panel-foot">
          <button className="btn primary" disabled={!dirty} onClick={() => run(() => put('/settings', s), 'Datos guardados')}>Guardar datos</button>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title-row">
          <h2 className="panel-title">Presentaciones y ensayos</h2>
          <button className="btn primary sm" onClick={() => setPerfForm({ open: true })}><Plus size={14} /> Programar</button>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Fecha</th><th>Título</th><th>Tipo</th><th>Hora</th><th>Citación</th><th>Lugar</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {data.performances.map((p) => (
                <tr key={p.id}>
                  <td>{fmtDay(p.date, { day: 'numeric', month: 'short', year: 'numeric' })}<div className="muted small">{relDay(p.date)}</div></td>
                  <td><strong>{p.title}</strong></td>
                  <td>{p.kind === 'funcion' ? 'Función' : 'Ensayo'}</td>
                  <td>{p.time || '—'}</td>
                  <td>{p.call_time || '—'}</td>
                  <td>{p.venue || '—'}</td>
                  <td><span className={cx('pill', p.status === 'en_curso' && 'live-pill', p.status === 'finalizada' && 'off')}>{STATUS[p.status]}</span></td>
                  <td className="row-actions">
                    <button className="icon-btn" onClick={() => setPerfForm({ open: true, perf: p })} aria-label="Editar"><Pencil size={16} /></button>
                    <button className="icon-btn danger" onClick={() => remove(`"${p.title}"`, () => del(`/performances/${p.id}`))} aria-label="Eliminar"><Trash2 size={16} /></button>
                  </td>
                </tr>
              ))}
              {data.performances.length === 0 && <tr><td colSpan={8} className="muted">Sin presentaciones programadas.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title-row">
          <h2 className="panel-title">Lados del escenario</h2>
          <button className="btn ghost sm" onClick={() => setSideForm({ open: true })}><Plus size={14} /> Nuevo lado</button>
        </div>
        <ul className="sides-list">
          {data.sides.map((sd) => (
            <li key={sd.id}>
              <SideTag side={sd} />
              <span className="muted small">{data.users.filter((u) => u.side_id === sd.id).length} personas</span>
              <span className="row-actions">
                <button className="icon-btn" onClick={() => setSideForm({ open: true, side: sd })} aria-label="Editar"><Pencil size={16} /></button>
                <button className="icon-btn danger" onClick={() => remove(`el lado ${sd.name}`, () => del(`/sides/${sd.id}`), 'Las personas y elementos de este lado quedarán sin lado.')} aria-label="Eliminar"><Trash2 size={16} /></button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <PerfForm open={perfForm.open} perf={perfForm.perf} onClose={() => setPerfForm({ open: false })} />
      <SideForm open={sideForm.open} side={sideForm.side} onClose={() => setSideForm({ open: false })} />
    </>
  );
}

function PerfForm({ open, perf, onClose }: { open: boolean; perf?: Performance | null; onClose: () => void }) {
  const { data, run } = useData();
  const init = () => perf ? { ...perf } : { title: '', kind: 'funcion' as const, date: '', time: '19:30', call_time: '', venue: data.settings.venue, notes: '', status: 'programada' as const };
  const [v, set, setV] = useForm<Omit<Performance, 'id'> & { id?: number }>(init());
  const [k, setK] = useState('');
  const key = `${open}-${perf?.id ?? 'new'}`;
  if (k !== key) { setK(key); if (open) setV(init()); }
  const save = async () => {
    if (await run(() => (perf ? put(`/performances/${perf.id}`, v) : post('/performances', v)), perf ? 'Presentación guardada' : 'Presentación programada')) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={perf ? 'Editar presentación' : 'Programar presentación'}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>{perf ? 'Guardar' : 'Programar'}</button></>}>
      <div className="form-grid">
        <Field label="Título"><input value={v.title} onChange={set('title')} placeholder="Ej.: Función de estreno" /></Field>
        <Field label="Tipo"><select value={v.kind} onChange={set('kind')}><option value="funcion">Función</option><option value="ensayo">Ensayo</option></select></Field>
        <Field label="Fecha"><input type="date" value={v.date} onChange={set('date')} /></Field>
        <Field label="Hora de inicio"><input type="time" value={v.time} onChange={set('time')} /></Field>
        <Field label="Hora de citación"><input type="time" value={v.call_time} onChange={set('call_time')} /></Field>
        <Field label="Estado"><select value={v.status} onChange={set('status')}><option value="programada">Programada</option><option value="en_curso">En curso</option><option value="finalizada">Finalizada</option></select></Field>
        <Field label="Lugar" full><input value={v.venue} onChange={set('venue')} /></Field>
        <Field label="Notas" full><textarea rows={2} value={v.notes} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  );
}

function SideForm({ open, side, onClose }: { open: boolean; side?: Side | null; onClose: () => void }) {
  const { run } = useData();
  const init = () => side ? { name: side.name, short: side.short, color: side.color } : { name: '', short: '', color: '#B58CFF' };
  const [v, set, setV] = useForm(init());
  const [k, setK] = useState('');
  const key = `${open}-${side?.id ?? 'new'}`;
  if (k !== key) { setK(key); if (open) setV(init()); }
  const save = async () => {
    if (await run(() => (side ? put(`/sides/${side.id}`, v) : post('/sides', v)), side ? 'Lado guardado' : 'Lado creado')) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={side ? `Editar lado ${side.name}` : 'Nuevo lado'}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Guardar lado</button></>}>
      <div className="form-grid">
        <Field label="Nombre"><input value={v.name} onChange={set('name')} placeholder="Ej.: Fondo, Foso" /></Field>
        <Field label="Abreviatura"><input value={v.short} onChange={set('short')} maxLength={4} /></Field>
        <Field label="Color" hint="Elige colores bien distintos entre lados."><input type="color" value={v.color} onChange={set('color')} /></Field>
      </div>
    </Modal>
  );
}
