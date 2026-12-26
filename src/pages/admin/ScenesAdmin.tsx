import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, ListOrdered, Pencil, Plus, Trash2 } from 'lucide-react';
import { useData } from '../../store';
import { del, post, put } from '../../api';
import { Empty, Field, Modal, PageHead, SideTag, sideStyle, useDeleter } from '../../ui';
import { canEditScenes, cx, indexes, ownsSide, propStatusLabel } from '../../lib';
import type { Part, Scene, SceneProp, ScriptLine } from '../../types';
import { SceneForm, ScenePropForm } from './forms';

export default function ScenesAdmin() {
  const { data, run } = useData();
  const ix = useMemo(() => indexes(data), [data]);
  const editable = canEditScenes(data);
  const remove = useDeleter();

  const [open, setOpen] = useState<Set<number>>(new Set());
  const [sceneForm, setSceneForm] = useState<{ open: boolean; scene?: Scene | null; part?: number | null }>({ open: false });
  const [spForm, setSpForm] = useState<{ open: boolean; item?: SceneProp | null; sceneId?: number }>({ open: false });
  const [partForm, setPartForm] = useState<{ open: boolean; part?: Part | null; name: string }>({ open: false, name: '' });

  const toggle = (id: number) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const order = data.scenes.map((s) => s.id);
  const move = (id: number, dir: -1 | 1) => {
    const i = order.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const ids = [...order];
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(() => put('/scenes-order', { ids }));
  };
  const moveToPart = (sc: Scene, partId: number | null) => run(() => put(`/scenes/${sc.id}`, { ...sc, part_id: partId }), 'Escena movida');
  const movePart = (id: number, dir: -1 | 1) => {
    const ids = data.parts.map((p) => p.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(() => put('/parts-order', { ids }));
  };
  const savePart = async () => {
    const ok = await run(() => (partForm.part ? put(`/parts/${partForm.part.id}`, { name: partForm.name }) : post('/parts', { name: partForm.name })),
      partForm.part ? 'Parte renombrada' : 'Parte creada');
    if (ok) setPartForm({ open: false, name: '' });
  };

  const groups = [
    ...data.parts.map((p) => ({ part: p as Part | null, scenes: data.scenes.filter((s) => s.part_id === p.id) })),
    { part: null, scenes: data.scenes.filter((s) => !s.part_id || !ix.part.get(s.part_id)) },
  ];

  return (
    <>
      <PageHead
        title="Escenas y guion"
        sub={editable ? 'Crea, ordena y divide la obra en partes. Cada escena tiene su guion y sus elementos.' : 'El administrador no ha habilitado la edición de escenas para jefes. Puedes añadir elementos de tu lado.'}
        actions={editable && <>
          <button className="btn ghost" onClick={() => setPartForm({ open: true, name: '' })}><Plus size={16} /> Nueva parte</button>
          <button className="btn ghost" onClick={() => run(() => put('/scenes-order', { ids: order, renumber: true }), 'Escenas renumeradas')} title="Numera 1, 2, 3… según el orden actual">
            <ListOrdered size={16} /> Renumerar
          </button>
          <button className="btn primary" onClick={() => setSceneForm({ open: true, scene: null })}><Plus size={16} /> Nueva escena</button>
        </>}
      />

      {data.scenes.length === 0 && <Empty title="La obra aún no tiene escenas" action={editable && <button className="btn primary" onClick={() => setSceneForm({ open: true })}>Crear la primera escena</button>}>Empieza creando las partes (actos) y luego las escenas en orden.</Empty>}

      {groups.map(({ part, scenes }) => (part || scenes.length > 0) && (
        <section key={part?.id ?? 'none'} className="part-block">
          <header className="part-head">
            <h2>{part?.name ?? 'Sin parte'}</h2>
            <span className="muted small">{scenes.length} escenas</span>
            {part && editable && (
              <div className="row-actions">
                <button className="icon-btn" onClick={() => movePart(part.id, -1)} aria-label="Subir parte"><ArrowUp size={18} /></button>
                <button className="icon-btn" onClick={() => movePart(part.id, 1)} aria-label="Bajar parte"><ArrowDown size={18} /></button>
                <button className="icon-btn" onClick={() => setPartForm({ open: true, part, name: part.name })} aria-label="Renombrar parte"><Pencil size={18} /></button>
                <button className="icon-btn danger" onClick={() => remove(`la parte "${part.name}"`, () => del(`/parts/${part.id}`), 'Sus escenas no se borran: quedan en "Sin parte".')} aria-label="Eliminar parte"><Trash2 size={18} /></button>
                <button className="btn ghost sm" onClick={() => setSceneForm({ open: true, scene: null, part: part.id })}><Plus size={14} /> Escena aquí</button>
              </div>
            )}
          </header>
          {scenes.length === 0 && <p className="muted small pad">Sin escenas en esta parte.</p>}
          <ul className="scene-admin-list">
            {scenes.map((sc) => {
              const isOpen = open.has(sc.id);
              const sps = data.scene_props.filter((x) => x.scene_id === sc.id);
              const lines = data.script_lines.filter((l) => l.scene_id === sc.id);
              return (
                <li key={sc.id} className={cx('sa-item', isOpen && 'open')}>
                  <div className="sa-row">
                    <button className="sa-toggle" onClick={() => toggle(sc.id)} aria-expanded={isOpen}>
                      {isOpen ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                      <span className="sa-num">{sc.number}</span>
                      <span className="sa-name">{sc.name}</span>
                    </button>
                    <span className="sa-counts muted small">{sps.length} elem. · {lines.length ? `${lines.length} líneas` : 'guion vacío'}</span>
                    {editable && (
                      <div className="row-actions">
                        <button className="icon-btn" onClick={() => move(sc.id, -1)} aria-label="Subir escena"><ArrowUp size={18} /></button>
                        <button className="icon-btn" onClick={() => move(sc.id, 1)} aria-label="Bajar escena"><ArrowDown size={18} /></button>
                        <button className="icon-btn" onClick={() => setSceneForm({ open: true, scene: sc })} aria-label="Editar escena"><Pencil size={18} /></button>
                        <button className="icon-btn danger" onClick={() => remove(`la escena ${sc.number}: ${sc.name}`, () => del(`/scenes/${sc.id}`), 'También se quitan sus elementos, su guion y sus asignaciones de micrófono.')} aria-label="Eliminar escena"><Trash2 size={18} /></button>
                      </div>
                    )}
                  </div>
                  {isOpen && (
                    <div className="sa-detail">
                      {editable && data.parts.length > 1 && (
                        <label className="inline-field">Parte:
                          <select value={sc.part_id ?? ''} onChange={(e) => moveToPart(sc, e.target.value ? Number(e.target.value) : null)}>
                            <option value="">Sin parte</option>
                            {data.parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                          </select>
                        </label>
                      )}
                      {sc.special_notes && <div className="special small"><span className="special-label">Indicaciones especiales</span><p>{sc.special_notes}</p></div>}

                      <div className="sub-head">
                        <h3>Elementos necesarios</h3>
                        {data.sides.some((s) => ownsSide(data.me, s.id)) && (
                          <button className="btn ghost sm" onClick={() => setSpForm({ open: true, item: null, sceneId: sc.id })}><Plus size={14} /> Añadir elemento</button>
                        )}
                      </div>
                      {sps.length === 0 ? <p className="muted small">Sin elementos.</p> : (
                        <div className="table-wrap">
                          <table className="table">
                            <thead><tr><th>Elemento</th><th>Cant.</th><th>Lado</th><th>Responsable</th><th>Entra</th><th>Sale</th><th>Estado</th><th /></tr></thead>
                            <tbody>
                              {sps.map((sp) => {
                                const mine = ownsSide(data.me, sp.side_id);
                                return (
                                  <tr key={sp.id} style={sideStyle(ix.side.get(sp.side_id ?? 0))} className="side-row">
                                    <td><strong>{ix.prop.get(sp.prop_id)?.name}</strong>{sp.instructions && <div className="muted small">{sp.instructions}</div>}</td>
                                    <td>{sp.quantity}</td>
                                    <td><SideTag side={ix.side.get(sp.side_id ?? 0)} short /></td>
                                    <td>{sp.responsible_id ? ix.user.get(sp.responsible_id)?.name : <span className="muted">—</span>}</td>
                                    <td>{sp.enter_cue || '—'}</td>
                                    <td>{sp.exit_cue || '—'}</td>
                                    <td><span className={cx('pill', `st-${sp.status}`)}>{propStatusLabel(sp.status)}</span></td>
                                    <td className="row-actions">
                                      {mine && <>
                                        <button className="icon-btn" onClick={() => setSpForm({ open: true, item: sp })} aria-label="Editar"><Pencil size={16} /></button>
                                        <button className="icon-btn danger" onClick={() => remove(`"${ix.prop.get(sp.prop_id)?.name}" de esta escena`, () => del(`/scene-props/${sp.id}`))} aria-label="Quitar"><Trash2 size={16} /></button>
                                      </>}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <ScriptEditor scene={sc} lines={lines} editable={editable} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <SceneForm open={sceneForm.open} scene={sceneForm.scene} defaultPart={sceneForm.part} onClose={() => setSceneForm({ open: false })} />
      <ScenePropForm open={spForm.open} item={spForm.item} sceneId={spForm.sceneId} onClose={() => setSpForm({ open: false })} />
      <Modal open={partForm.open} title={partForm.part ? 'Renombrar parte' : 'Nueva parte'} onClose={() => setPartForm({ open: false, name: '' })}
        footer={<><button className="btn ghost" onClick={() => setPartForm({ open: false, name: '' })}>Cancelar</button><button className="btn primary" onClick={savePart}>{partForm.part ? 'Guardar' : 'Crear parte'}</button></>}>
        <div className="form-grid one">
          <Field label="Nombre" hint="Ej.: Primer acto, Prólogo, Cuadro 2.">
            <input value={partForm.name} onChange={(e) => setPartForm({ ...partForm, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && savePart()} maxLength={80} />
          </Field>
        </div>
      </Modal>
    </>
  );
}

function ScriptEditor({ scene, lines, editable }: { scene: Scene; lines: ScriptLine[]; editable: boolean }) {
  const { run } = useData();
  const remove = useDeleter();
  const [draft, setDraft] = useState({ kind: 'dialogo' as ScriptLine['kind'], character: '', text: '' });
  const [editing, setEditing] = useState<ScriptLine | null>(null);

  const add = async () => {
    if (!draft.text.trim()) return;
    if (await run(() => post(`/scenes/${scene.id}/lines`, draft))) setDraft({ ...draft, text: '' });
  };
  const saveEdit = async () => {
    if (editing && (await run(() => put(`/lines/${editing.id}`, editing), 'Línea guardada'))) setEditing(null);
  };
  const move = (id: number, dir: -1 | 1) => {
    const ids = lines.map((l) => l.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(() => put(`/scenes/${scene.id}/lines-order`, { ids }));
  };

  return (
    <div className="script-editor">
      <div className="sub-head"><h3>Guion</h3><span className="muted small">{lines.length ? `${lines.length} líneas` : 'Vacío'}</span></div>
      {lines.length === 0 && <p className="muted small">Esta escena todavía no tiene guion.{editable ? ' Añade diálogos o indicaciones abajo.' : ''}</p>}
      {lines.length > 0 && (
        <ol className="script-lines editable">
          {lines.map((l) => (
            <li key={l.id} className={cx('sl', l.kind)}>
              {editing?.id === l.id ? (
                <div className="line-edit">
                  <select value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as ScriptLine['kind'] })}>
                    <option value="dialogo">Diálogo</option><option value="indicacion">Indicación</option>
                  </select>
                  {editing.kind === 'dialogo' && <input placeholder="Personaje" value={editing.character} onChange={(e) => setEditing({ ...editing, character: e.target.value })} />}
                  <textarea rows={2} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
                  <div className="row-actions">
                    <button className="btn ghost sm" onClick={() => setEditing(null)}>Cancelar</button>
                    <button className="btn primary sm" onClick={saveEdit}>Guardar</button>
                  </div>
                </div>
              ) : (
                <>
                  {l.kind === 'dialogo' && l.character && <span className="sl-char">{l.character}</span>}
                  <span className="sl-text">{l.text}</span>
                  {editable && (
                    <span className="row-actions">
                      <button className="icon-btn" onClick={() => move(l.id, -1)} aria-label="Subir"><ArrowUp size={16} /></button>
                      <button className="icon-btn" onClick={() => move(l.id, 1)} aria-label="Bajar"><ArrowDown size={16} /></button>
                      <button className="icon-btn" onClick={() => setEditing(l)} aria-label="Editar"><Pencil size={16} /></button>
                      <button className="icon-btn danger" onClick={() => remove('esta línea del guion', () => del(`/lines/${l.id}`))} aria-label="Eliminar"><Trash2 size={16} /></button>
                    </span>
                  )}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {editable && (
        <div className="line-add">
          <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as ScriptLine['kind'] })} aria-label="Tipo">
            <option value="dialogo">Diálogo</option><option value="indicacion">Indicación</option>
          </select>
          {draft.kind === 'dialogo' && <input placeholder="Personaje" value={draft.character} onChange={(e) => setDraft({ ...draft, character: e.target.value })} aria-label="Personaje" />}
          <input className="grow" placeholder={draft.kind === 'dialogo' ? 'Texto del diálogo' : 'Acotación o indicación'} value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add()} aria-label="Texto" />
          <button className="btn ghost sm" onClick={add} disabled={!draft.text.trim()}><Plus size={14} /> Añadir</button>
        </div>
      )}
    </div>
  );
}
