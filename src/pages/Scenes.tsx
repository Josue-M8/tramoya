import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { useData } from '../store';
import { patch } from '../api';
import { Empty, PageHead, Seg, SideTag, sideStyle } from '../ui';
import { canPropStatus, cx, indexes, isStaff, micChain, PROP_STATUS } from '../lib';
import type { PropStatus } from '../types';

/** Libro de escenas: consulta de escenas, guion, elementos y micrófonos, para todos los usuarios. */
export default function Scenes() {
  const { data, run } = useData();
  const ix = useMemo(() => indexes(data), [data]);
  const chain = useMemo(() => micChain(data), [data]);
  const me = data.me;
  const [filter, setFilter] = useState<'todo' | 'lado' | 'mio'>(me.role === 'usuario' ? 'mio' : 'todo');

  const visible = (sp: { side_id: number | null; responsible_id: number | null }) =>
    filter === 'todo' || (filter === 'lado' ? sp.side_id === me.side_id : sp.responsible_id === me.id);

  const groups = [
    ...data.parts.map((p) => ({ key: `p${p.id}`, name: p.name, scenes: data.scenes.filter((s) => s.part_id === p.id) })),
    { key: 'none', name: 'Sin parte', scenes: data.scenes.filter((s) => !s.part_id || !ix.part.get(s.part_id)) },
  ].filter((g) => g.scenes.length);

  return (
    <div className="page">
      <PageHead
        title="Escenas"
        sub={`${data.scenes.length} escenas en orden cronológico`}
        actions={<>
          <Seg label="Mostrar elementos" value={filter} onChange={setFilter} options={[
            { value: 'todo', label: 'Todo' },
            ...(me.side_id ? [{ value: 'lado' as const, label: 'Mi lado' }] : []),
            { value: 'mio', label: 'Míos' },
          ]} />
          {isStaff(me) && <Link className="btn ghost" to="/admin/escenas"><Pencil size={16} /> Editar</Link>}
        </>}
      />
      {data.scenes.length === 0 && <Empty title="Aún no hay escenas">{isStaff(me) ? 'Créalas en Administración, pestaña Escenas.' : 'El administrador todavía no las ha cargado.'}</Empty>}

      {groups.map((g) => (
        <section key={g.key} className="book-part">
          <h2 className="book-part-title">{g.name}</h2>
          {g.scenes.map((sc) => {
            const props = data.scene_props.filter((sp) => sp.scene_id === sc.id && visible(sp));
            const mics = data.mic_assignments.filter((m) => m.scene_id === sc.id);
            const lines = data.script_lines.filter((l) => l.scene_id === sc.id);
            const isCurrent = data.live.active && data.live.current_scene_id === sc.id;
            return (
              <article key={sc.id} className={cx('book-scene', isCurrent && 'current')}>
                <header className="book-head">
                  <span className="book-num">{sc.number}</span>
                  <div>
                    <h3>{sc.name}</h3>
                    <p className="muted pre-line">{[sc.description, sc.duration_min ? `${sc.duration_min} min` : ''].filter(Boolean).join('. ')}</p>
                  </div>
                  {isCurrent && <span className="pill live-pill">En escena ahora</span>}
                </header>
                {sc.special_notes && <div className="special small"><span className="special-label">Indicaciones especiales</span><p>{sc.special_notes}</p></div>}

                <div className="book-cols">
                  <div>
                    <h4>Elementos</h4>
                    {props.length === 0 ? <p className="muted small">Ninguno{filter !== 'todo' ? ' con este filtro' : ''}.</p> : (
                      <ul className="book-props">
                        {props.map((sp) => {
                          const side = sp.side_id ? ix.side.get(sp.side_id) : null;
                          return (
                            <li key={sp.id} style={sideStyle(side)}>
                              <div className="bp-top">
                                <strong>{ix.prop.get(sp.prop_id)?.name} ×{sp.quantity}</strong>
                                <SideTag side={side} short />
                                {canPropStatus(me, sp) ? (
                                  <select className={cx('status-select', `st-${sp.status}`)} value={sp.status} aria-label="Estado"
                                    onChange={(e) => run(() => patch(`/scene-props/${sp.id}/status`, { status: e.target.value as PropStatus }))}>
                                    {PROP_STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                                  </select>
                                ) : <span className={cx('pill', `st-${sp.status}`)}>{PROP_STATUS.find((s) => s.key === sp.status)?.label}</span>}
                              </div>
                              <p className="bp-who">{sp.responsible_id ? ix.user.get(sp.responsible_id)?.name : 'Sin responsable'}</p>
                              <p className="bp-cue"><b>Entra:</b> {sp.enter_cue || '—'} <b>Sale:</b> {sp.exit_cue || '—'}</p>
                              {sp.instructions && <p className="muted small">{sp.instructions}</p>}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h4>Micrófonos</h4>
                    {mics.length === 0 ? <p className="muted small">Ninguno.</p> : (
                      <ul className="book-mics">
                        {mics.map((m) => (
                          <li key={m.id}>
                            <span className="lm-code">{ix.mic.get(m.mic_id)?.code}</span>
                            <span>{ix.actor.get(m.actor_id)?.name}</span>
                            <span className="muted small">de {chain.get(m.id)?.from} a {chain.get(m.id)?.to}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <h4>Guion</h4>
                    {lines.length === 0 ? <p className="muted small">Vacío.</p> : (
                      <ol className="script-lines compact">
                        {lines.map((l) => (
                          <li key={l.id} className={cx('sl', l.kind)}>
                            {l.kind === 'dialogo' && l.character && <span className="sl-char">{l.character}</span>}
                            <span className="sl-text">{l.text}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}
