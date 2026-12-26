import { Fragment, useMemo, useState } from 'react';
import { AlertTriangle, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useData } from '../store';
import { del, patch, post, put } from '../api';
import { Empty, Field, Modal, PageHead, Seg, SideTag, sideStyle, useConfirm, useDeleter, useForm } from '../ui';
import { canManageMics, cx, indexes, isAdmin, MIC_DESK, MIC_STATUS, micChain, micWarnings, nextMicStatus, ownsSide } from '../lib';
import type { Actor, Mic, MicAssignment } from '../types';

type View = 'escena' | 'micro' | 'matriz' | 'inventario';

export default function Mics() {
  const { data, run } = useData();
  const ix = useMemo(() => indexes(data), [data]);
  const chain = useMemo(() => micChain(data), [data]);
  const warnings = useMemo(() => micWarnings(data), [data]);
  const me = data.me;
  const manage = canManageMics(me);
  const remove = useDeleter();
  const confirm = useConfirm();
  const [view, setView] = useState<View>('escena');
  const [form, setForm] = useState<{ open: boolean; item?: MicAssignment | null; sceneId?: number; micId?: number }>({ open: false });

  const canStatus = (a: MicAssignment) => isAdmin(me) || me.is_mic_manager || ownsSide(me, a.side_id);
  const cycle = (a: MicAssignment) => run(() => patch(`/mic-assignments/${a.id}/status`, { status: nextMicStatus(a.status) }));
  const reset = async () => {
    if (await confirm({ title: 'Reiniciar estados de micrófonos', message: <p>Todas las entregas volverán a “Pendiente”.</p>, confirmText: 'Reiniciar' }))
      run(() => post('/mic-assignments/reset'), 'Estados reiniciados');
  };

  return (
    <div className="page">
      <PageHead
        title="Micrófonos"
        sub={manage ? 'Planifica qué actor lleva cada micrófono, de quién lo recibe y a quién lo entrega.' : 'Consulta de micrófonos. Puedes marcar entregas de tu lado.'}
        actions={<>
          <Seg<View> label="Vista" value={view} onChange={setView} options={[
            { value: 'escena', label: 'Por escena' },
            { value: 'micro', label: 'Por micrófono' },
            { value: 'matriz', label: 'Matriz' },
            ...(manage ? [{ value: 'inventario' as View, label: 'Inventario y elenco' }] : []),
          ]} />
          {manage && view !== 'inventario' && <button className="btn primary" onClick={() => setForm({ open: true })} disabled={!data.scenes.length || !data.mics.length || !data.actors.length}><Plus size={16} /> Asignar micrófono</button>}
        </>}
      />
      {manage && (!data.mics.length || !data.actors.length) && view !== 'inventario' && (
        <p className="scope-note">Para asignar, primero registra micrófonos y actores en <button className="link" onClick={() => setView('inventario')}>Inventario y elenco</button>.</p>
      )}
      {warnings.length > 0 && (
        <div className="warn-box">
          <AlertTriangle size={18} />
          <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}

      {view === 'escena' && (
        <>
          {manage && data.mic_assignments.length > 0 && <div className="filters"><span className="grow" /><button className="btn ghost sm" onClick={reset}><RotateCcw size={14} /> Reiniciar estados</button></div>}
          {data.scenes.map((sc) => {
            const list = data.mic_assignments.filter((a) => a.scene_id === sc.id);
            return (
              <section key={sc.id} className="mic-scene">
                <header className="sub-head">
                  <h2><span className="sa-num">{sc.number}</span> {sc.name}</h2>
                  {manage && <button className="btn ghost sm" onClick={() => setForm({ open: true, sceneId: sc.id })}><Plus size={14} /> Asignar</button>}
                </header>
                {list.length === 0 ? <p className="muted small">Sin micrófonos en esta escena.</p> : (
                  <div className="table-wrap">
                    <table className="table mic-table">
                      <thead><tr><th>Micro</th><th>Actor</th><th>Lado</th><th>Recibe de</th><th>Entrega a</th><th>Entrega</th><th>Devolución</th><th>Estado</th><th /></tr></thead>
                      <tbody>
                        {list.map((a) => {
                          const c = chain.get(a.id)!;
                          return (
                            <tr key={a.id} className="side-row" style={sideStyle(ix.side.get(a.side_id ?? 0))}>
                              <td><span className="lm-code">{ix.mic.get(a.mic_id)?.code}</span></td>
                              <td><strong>{ix.actor.get(a.actor_id)?.name}</strong><div className="muted small">{ix.actor.get(a.actor_id)?.character}</div></td>
                              <td><SideTag side={ix.side.get(a.side_id ?? 0)} short /></td>
                              <td className={cx(c.autoFrom && 'auto')} title={c.autoFrom ? 'Calculado según la escena anterior' : undefined}>{c.from}</td>
                              <td className={cx(c.autoTo && 'auto')} title={c.autoTo ? 'Calculado según la escena siguiente' : undefined}>{c.to}</td>
                              <td>{a.deliver_moment || '—'}</td>
                              <td>{a.return_moment || '—'}</td>
                              <td><button className={cx('pill', `mic-${a.status}`)} disabled={!canStatus(a)} onClick={() => cycle(a)}>{MIC_STATUS[a.status]}</button></td>
                              <td className="row-actions">
                                {manage && <>
                                  <button className="icon-btn" onClick={() => setForm({ open: true, item: a })} aria-label="Editar"><Pencil size={16} /></button>
                                  <button className="icon-btn danger" onClick={() => remove(`la asignación de ${ix.mic.get(a.mic_id)?.code} a ${ix.actor.get(a.actor_id)?.name}`, () => del(`/mic-assignments/${a.id}`))} aria-label="Quitar"><Trash2 size={16} /></button>
                                </>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
          {data.scenes.length === 0 && <Empty title="No hay escenas todavía" />}
        </>
      )}

      {view === 'micro' && (
        <div className="mic-timelines">
          {data.mics.map((m) => {
            const list = data.mic_assignments
              .filter((a) => a.mic_id === m.id)
              .sort((a, b) => data.scenes.findIndex((s) => s.id === a.scene_id) - data.scenes.findIndex((s) => s.id === b.scene_id));
            return (
              <section key={m.id} className={cx('timeline', !m.active && 'inactive')}>
                <header><span className="lm-code big">{m.code}</span><span className="muted small">{m.type}{m.channel ? `, ${m.channel}` : ''}{!m.active ? ', fuera de servicio' : ''}</span></header>
                {list.length === 0 ? <p className="muted small">Sin uso en la obra.</p> : (
                  <ol className="tl">
                    <li className="tl-desk">{list[0] && chain.get(list[0].id)?.from === MIC_DESK ? MIC_DESK : chain.get(list[0].id)?.from}</li>
                    {list.map((a, i) => {
                      const c = chain.get(a.id)!;
                      const last = i === list.length - 1;
                      return (
                        <Fragment key={a.id}>
                          <li className="tl-step" style={sideStyle(ix.side.get(a.side_id ?? 0))}>
                            <span className="tl-scene">Escena {ix.scene.get(a.scene_id)?.number}</span>
                            <strong>{ix.actor.get(a.actor_id)?.name}</strong>
                            <span className={cx('pill', `mic-${a.status}`)}>{MIC_STATUS[a.status]}</span>
                            {a.deliver_moment && <span className="muted small">Entrega: {a.deliver_moment}</span>}
                          </li>
                          {last && <li className="tl-desk">{c.to}</li>}
                        </Fragment>
                      );
                    })}
                  </ol>
                )}
              </section>
            );
          })}
          {data.mics.length === 0 && <Empty title="No hay micrófonos registrados" />}
        </div>
      )}

      {view === 'matriz' && (
        data.mics.length === 0 || data.scenes.length === 0 ? <Empty title="Faltan micrófonos o escenas" /> : (
          <div className="table-wrap">
            <table className="matrix">
              <thead>
                <tr><th>Micro</th>{data.scenes.map((s) => <th key={s.id} title={s.name}>Esc. {s.number}</th>)}</tr>
              </thead>
              <tbody>
                {data.mics.map((m) => (
                  <tr key={m.id}>
                    <th><span className="lm-code">{m.code}</span></th>
                    {data.scenes.map((s) => {
                      const a = data.mic_assignments.find((x) => x.mic_id === m.id && x.scene_id === s.id);
                      return (
                        <td key={s.id}>
                          {a ? (
                            <button className="cell-btn filled" style={sideStyle(ix.side.get(a.side_id ?? 0))} onClick={() => manage && setForm({ open: true, item: a })} disabled={!manage}>
                              {ix.actor.get(a.actor_id)?.name}
                            </button>
                          ) : manage ? (
                            <button className="cell-btn" onClick={() => setForm({ open: true, sceneId: s.id, micId: m.id })} aria-label={`Asignar ${m.code} en escena ${s.number}`}>+</button>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {view === 'inventario' && manage && <Inventory />}

      <AssignForm open={form.open} item={form.item} sceneId={form.sceneId} micId={form.micId} onClose={() => setForm({ open: false })} />
    </div>
  );
}

function AssignForm({ open, item, sceneId, micId, onClose }: { open: boolean; item?: MicAssignment | null; sceneId?: number; micId?: number; onClose: () => void }) {
  const { data, run } = useData();
  const ix = indexes(data);
  const init = () => item
    ? { scene_id: String(item.scene_id), mic_id: String(item.mic_id), actor_id: String(item.actor_id), side_id: String(item.side_id ?? ''), receive_from: item.receive_from, deliver_to: item.deliver_to, deliver_moment: item.deliver_moment, return_moment: item.return_moment, notes: item.notes }
    : { scene_id: String(sceneId ?? data.scenes[0]?.id ?? ''), mic_id: String(micId ?? ''), actor_id: '', side_id: String(data.sides[0]?.id ?? ''), receive_from: '', deliver_to: '', deliver_moment: '', return_moment: '', notes: '' };
  const [v, set, setV] = useForm(init());
  const [k, setK] = useState('');
  const key = `${open}-${item?.id ?? 'new'}-${sceneId}-${micId}`;
  if (k !== key) { setK(key); if (open) setV(init()); }

  // Micrófonos ocupados en la escena elegida (por otro actor).
  const busy = new Map(data.mic_assignments.filter((a) => String(a.scene_id) === v.scene_id && a.id !== item?.id).map((a) => [a.mic_id, ix.actor.get(a.actor_id)?.name]));
  const conflict = v.mic_id && busy.has(Number(v.mic_id));

  // Sugerencia automática de "recibe de" / "entrega a".
  const order = data.scenes.map((s) => s.id);
  const sameMic = data.mic_assignments.filter((a) => String(a.mic_id) === v.mic_id && a.id !== item?.id)
    .sort((a, b) => order.indexOf(a.scene_id) - order.indexOf(b.scene_id));
  const pos = order.indexOf(Number(v.scene_id));
  const prev = [...sameMic].reverse().find((a) => order.indexOf(a.scene_id) < pos);
  const next = sameMic.find((a) => order.indexOf(a.scene_id) > pos);
  const sugFrom = prev ? (String(prev.actor_id) === v.actor_id ? 'Lo conserva' : ix.actor.get(prev.actor_id)?.name ?? MIC_DESK) : MIC_DESK;
  const sugTo = next ? (String(next.actor_id) === v.actor_id ? 'Lo conserva' : ix.actor.get(next.actor_id)?.name ?? MIC_DESK) : MIC_DESK;

  const save = async () => {
    const body = { ...v, scene_id: Number(v.scene_id) || null, mic_id: Number(v.mic_id) || null, actor_id: Number(v.actor_id) || null, side_id: Number(v.side_id) || null };
    if (await run(() => (item ? put(`/mic-assignments/${item.id}`, body) : post('/mic-assignments', body)), item ? 'Asignación guardada' : 'Micrófono asignado')) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={item ? 'Editar asignación' : 'Asignar micrófono'} wide
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save} disabled={!!conflict}>{item ? 'Guardar' : 'Asignar'}</button></>}>
      <div className="form-grid">
        <Field label="Escena">
          <select value={v.scene_id} onChange={set('scene_id')}>
            {data.scenes.map((s) => <option key={s.id} value={s.id}>{s.number}. {s.name}</option>)}
          </select>
        </Field>
        <Field label="Micrófono">
          <select value={v.mic_id} onChange={set('mic_id')}>
            <option value="">Elige un micrófono…</option>
            {data.mics.map((m) => (
              <option key={m.id} value={m.id} disabled={busy.has(m.id) || !m.active}>
                {m.code}{busy.has(m.id) ? ` (ocupado por ${busy.get(m.id)})` : !m.active ? ' (fuera de servicio)' : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Actor">
          <select value={v.actor_id} onChange={set('actor_id')}>
            <option value="">Elige un actor…</option>
            {data.actors.map((a) => <option key={a.id} value={a.id}>{a.name}{a.character ? `, ${a.character}` : ''}</option>)}
          </select>
        </Field>
        <Field label="Lado">
          <select value={v.side_id} onChange={set('side_id')}>
            <option value="">Sin lado</option>
            {data.sides.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Recibe de" hint={`Si lo dejas vacío: ${sugFrom}.`}>
          <input list="mic-people" value={v.receive_from} onChange={set('receive_from')} placeholder={sugFrom} />
        </Field>
        <Field label="Entrega a" hint={`Si lo dejas vacío: ${sugTo}.`}>
          <input list="mic-people" value={v.deliver_to} onChange={set('deliver_to')} placeholder={sugTo} />
        </Field>
        <Field label="Momento de entrega"><input value={v.deliver_moment} onChange={set('deliver_moment')} placeholder="Ej.: 15 min antes de abrir telón" /></Field>
        <Field label="Momento de devolución"><input value={v.return_moment} onChange={set('return_moment')} placeholder="Ej.: al salir de escena" /></Field>
        <Field label="Notas" full><input value={v.notes} onChange={set('notes')} /></Field>
        {conflict && <p className="form-error full">Ese micrófono ya lo tiene {busy.get(Number(v.mic_id))} en esta escena. Elige otro.</p>}
        <datalist id="mic-people">
          <option value={MIC_DESK} />
          {data.actors.map((a) => <option key={a.id} value={a.name} />)}
          {data.users.filter((u) => u.active).map((u) => <option key={`u${u.id}`} value={u.name} />)}
        </datalist>
      </div>
    </Modal>
  );
}

function Inventory() {
  const { data, run } = useData();
  const remove = useDeleter();
  const [micForm, setMicForm] = useState<{ open: boolean; mic?: Mic | null }>({ open: false });
  const [actorForm, setActorForm] = useState<{ open: boolean; actor?: Actor | null }>({ open: false });
  return (
    <div className="two-cols">
      <section className="panel">
        <div className="panel-title-row">
          <h2 className="panel-title">Micrófonos</h2>
          <button className="btn primary sm" onClick={() => setMicForm({ open: true })}><Plus size={14} /> Registrar</button>
        </div>
        {data.mics.length === 0 ? <p className="muted">Aún no hay micrófonos.</p> : (
          <ul className="inv-list">
            {data.mics.map((m) => (
              <li key={m.id} className={cx(!m.active && 'inactive')}>
                <span className="lm-code">{m.code}</span>
                <span className="grow">{m.type}{m.channel ? `, ${m.channel}` : ''}{!m.active ? ', fuera de servicio' : ''}{m.notes && <span className="muted small"> {m.notes}</span>}</span>
                <button className="icon-btn" onClick={() => setMicForm({ open: true, mic: m })} aria-label="Editar"><Pencil size={16} /></button>
                <button className="icon-btn danger" onClick={() => remove(`el micrófono ${m.code}`, () => del(`/mics/${m.id}`), 'También se quitan sus asignaciones.')} aria-label="Eliminar"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="panel">
        <div className="panel-title-row">
          <h2 className="panel-title">Elenco</h2>
          <button className="btn primary sm" onClick={() => setActorForm({ open: true })}><Plus size={14} /> Añadir actor</button>
        </div>
        {data.actors.length === 0 ? <p className="muted">Aún no hay actores.</p> : (
          <ul className="inv-list">
            {data.actors.map((a) => (
              <li key={a.id}>
                <span className="grow"><strong>{a.name}</strong>{a.character && <span className="muted">, {a.character}</span>}</span>
                <button className="icon-btn" onClick={() => setActorForm({ open: true, actor: a })} aria-label="Editar"><Pencil size={16} /></button>
                <button className="icon-btn danger" onClick={() => remove(`a ${a.name}`, () => del(`/actors/${a.id}`), 'También se quitan sus asignaciones de micrófono.')} aria-label="Eliminar"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <MicForm open={micForm.open} mic={micForm.mic} onClose={() => setMicForm({ open: false })} run={run} />
      <ActorForm open={actorForm.open} actor={actorForm.actor} onClose={() => setActorForm({ open: false })} />
    </div>
  );
}

function MicForm({ open, mic, onClose, run }: { open: boolean; mic?: Mic | null; onClose: () => void; run: ReturnType<typeof useData>['run'] }) {
  const init = () => mic ? { code: mic.code, type: mic.type, channel: mic.channel, notes: mic.notes, active: mic.active } : { code: '', type: 'diadema', channel: '', notes: '', active: true };
  const [v, set, setV] = useForm(init());
  const [k, setK] = useState('');
  const key = `${open}-${mic?.id ?? 'new'}`;
  if (k !== key) { setK(key); if (open) setV(init()); }
  const save = async () => {
    if (await run(() => (mic ? put(`/mics/${mic.id}`, v) : post('/mics', v)), mic ? 'Micrófono guardado' : 'Micrófono registrado')) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={mic ? `Editar ${mic.code}` : 'Registrar micrófono'}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Guardar</button></>}>
      <div className="form-grid">
        <Field label="Identificación"><input value={v.code} onChange={set('code')} placeholder="M1" maxLength={20} /></Field>
        <Field label="Tipo"><select value={v.type} onChange={set('type')}><option value="diadema">Diadema</option><option value="solapa">Solapa</option><option value="mano">De mano</option><option value="ambiente">Ambiente</option></select></Field>
        <Field label="Canal o frecuencia"><input value={v.channel} onChange={set('channel')} /></Field>
        <Field label="Notas"><input value={v.notes} onChange={set('notes')} /></Field>
        <label className="check-label full"><input type="checkbox" checked={v.active} onChange={set('active')} /> En servicio</label>
      </div>
    </Modal>
  );
}

function ActorForm({ open, actor, onClose }: { open: boolean; actor?: Actor | null; onClose: () => void }) {
  const { data, run } = useData();
  const init = () => actor ? { name: actor.name, character: actor.character, user_id: String(actor.user_id ?? ''), notes: actor.notes } : { name: '', character: '', user_id: '', notes: '' };
  const [v, set, setV] = useForm(init());
  const [k, setK] = useState('');
  const key = `${open}-${actor?.id ?? 'new'}`;
  if (k !== key) { setK(key); if (open) setV(init()); }
  const save = async () => {
    const body = { ...v, user_id: Number(v.user_id) || null };
    if (await run(() => (actor ? put(`/actors/${actor.id}`, body) : post('/actors', body)), actor ? 'Actor guardado' : 'Actor añadido')) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={actor ? `Editar a ${actor.name}` : 'Añadir actor'}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Guardar</button></>}>
      <div className="form-grid">
        <Field label="Nombre del actor"><input value={v.name} onChange={set('name')} /></Field>
        <Field label="Personaje"><input value={v.character} onChange={set('character')} /></Field>
        <Field label="Cuenta enlazada (opcional)" hint="Si el actor también usa el sistema.">
          <select value={v.user_id} onChange={set('user_id')}>
            <option value="">Ninguna</option>
            {data.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </Field>
        <Field label="Notas"><input value={v.notes} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  );
}
