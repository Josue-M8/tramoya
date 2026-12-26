import { useMemo, useState } from 'react';
import { Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useData } from '../../store';
import { del, patch, post } from '../../api';
import { Empty, PageHead, Seg, SideTag, sideStyle, useConfirm, useDeleter } from '../../ui';
import { canPropStatus, cx, indexes, isAdmin, ownsSide, PROP_STATUS } from '../../lib';
import type { Prop, PropStatus, SceneProp } from '../../types';
import { PropForm, ScenePropForm } from './forms';

export default function PropsAdmin() {
  const { data, run } = useData();
  const ix = useMemo(() => indexes(data), [data]);
  const me = data.me;
  const remove = useDeleter();
  const confirm = useConfirm();
  const [view, setView] = useState<'escenas' | 'catalogo'>('escenas');
  const [propForm, setPropForm] = useState<{ open: boolean; prop?: Prop | null }>({ open: false });
  const [spForm, setSpForm] = useState<{ open: boolean; item?: SceneProp | null }>({ open: false });
  const [fSide, setFSide] = useState<string>(isAdmin(me) ? '' : String(me.side_id ?? ''));
  const [fStatus, setFStatus] = useState<string>('');
  const [fScene, setFScene] = useState<string>('');

  const rows = data.scene_props
    .filter((sp) => (!fSide || sp.side_id === Number(fSide)) && (!fStatus || sp.status === fStatus) && (!fScene || sp.scene_id === Number(fScene)))
    .sort((a, b) => data.scenes.findIndex((s) => s.id === a.scene_id) - data.scenes.findIndex((s) => s.id === b.scene_id));

  const reset = async () => {
    const side = isAdmin(me) ? (fSide ? ix.side.get(Number(fSide)) : null) : ix.side.get(me.side_id ?? 0);
    const ok = await confirm({
      title: 'Reiniciar estados',
      message: <p>Todos los elementos {side ? <>del lado <strong>{side.name}</strong></> : 'de todos los lados'} volverán a “Pendiente” para preparar otra función.</p>,
      confirmText: 'Reiniciar',
    });
    if (ok) run(() => post('/scene-props/reset', { side_id: side?.id ?? null }), 'Estados reiniciados');
  };

  return (
    <>
      <PageHead
        title="Utilería"
        sub="Registra elementos, asígnalos a escenas y sigue su estado."
        actions={<>
          <Seg label="Vista" value={view} onChange={setView} options={[{ value: 'escenas', label: 'Por escena' }, { value: 'catalogo', label: 'Catálogo' }]} />
          {view === 'catalogo'
            ? <button className="btn primary" onClick={() => setPropForm({ open: true })}><Plus size={16} /> Registrar elemento</button>
            : <button className="btn primary" onClick={() => setSpForm({ open: true })} disabled={!data.scenes.length}><Plus size={16} /> Asignar a escena</button>}
        </>}
      />

      {view === 'catalogo' ? (
        data.props.length === 0 ? <Empty title="El catálogo está vacío" action={<button className="btn primary" onClick={() => setPropForm({ open: true })}>Registrar elemento</button>} /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Elemento</th><th>Cant.</th><th>Lado</th><th>Dónde se guarda</th><th>Usos</th><th /></tr></thead>
              <tbody>
                {data.props.map((p) => {
                  const uses = data.scene_props.filter((x) => x.prop_id === p.id);
                  const maxNeeded = Math.max(0, ...data.scenes.map((s) => uses.filter((u) => u.scene_id === s.id).reduce((n, u) => n + u.quantity, 0)));
                  const can = isAdmin(me) || ownsSide(me, p.side_id);
                  return (
                    <tr key={p.id} className="side-row" style={sideStyle(ix.side.get(p.side_id ?? 0))}>
                      <td><strong>{p.name}</strong>{p.description && <div className="muted small">{p.description}</div>}</td>
                      <td className={cx(maxNeeded > p.total_qty && 'warn-text')} title={maxNeeded > p.total_qty ? `Una escena necesita ${maxNeeded}` : undefined}>{p.total_qty}</td>
                      <td><SideTag side={ix.side.get(p.side_id ?? 0)} short /></td>
                      <td>{p.location || <span className="muted">—</span>}</td>
                      <td>{uses.length ? uses.map((u) => ix.scene.get(u.scene_id)?.number).join(', ') : <span className="muted">Sin usar</span>}</td>
                      <td className="row-actions">
                        {can && <>
                          <button className="icon-btn" onClick={() => setPropForm({ open: true, prop: p })} aria-label="Editar"><Pencil size={16} /></button>
                          <button className="icon-btn danger" onClick={() => remove(`"${p.name}"`, () => del(`/props/${p.id}`), uses.length ? `También se quitará de ${uses.length} escena(s).` : undefined)} aria-label="Eliminar"><Trash2 size={16} /></button>
                        </>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <>
          <div className="filters">
            <select value={fSide} onChange={(e) => setFSide(e.target.value)} aria-label="Lado">
              <option value="">Todos los lados</option>
              {data.sides.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select value={fScene} onChange={(e) => setFScene(e.target.value)} aria-label="Escena">
              <option value="">Todas las escenas</option>
              {data.scenes.map((s) => <option key={s.id} value={s.id}>{s.number}. {s.name}</option>)}
            </select>
            <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Estado">
              <option value="">Todos los estados</option>
              {PROP_STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
            <span className="grow" />
            {(isAdmin(me) || me.side_id) && <button className="btn ghost" onClick={reset}><RotateCcw size={16} /> Reiniciar estados</button>}
          </div>
          {rows.length === 0 ? <Empty title="Sin elementos con estos filtros" /> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Esc.</th><th>Elemento</th><th>Cant.</th><th>Lado</th><th>Responsable</th><th>Ingresa</th><th>Se retira</th><th>Estado</th><th /></tr></thead>
                <tbody>
                  {rows.map((sp) => {
                    const can = ownsSide(me, sp.side_id);
                    return (
                      <tr key={sp.id} className="side-row" style={sideStyle(ix.side.get(sp.side_id ?? 0))}>
                        <td className="num">{ix.scene.get(sp.scene_id)?.number}</td>
                        <td><strong>{ix.prop.get(sp.prop_id)?.name}</strong>{sp.instructions && <div className="muted small">{sp.instructions}</div>}</td>
                        <td>{sp.quantity}</td>
                        <td><SideTag side={ix.side.get(sp.side_id ?? 0)} short /></td>
                        <td>{sp.responsible_id ? ix.user.get(sp.responsible_id)?.name : <span className="muted">—</span>}</td>
                        <td>{sp.enter_cue || '—'}</td>
                        <td>{sp.exit_cue || '—'}</td>
                        <td>
                          <select className={cx('status-select', `st-${sp.status}`)} value={sp.status} disabled={!canPropStatus(me, sp)} aria-label="Estado"
                            onChange={(e) => run(() => patch(`/scene-props/${sp.id}/status`, { status: e.target.value as PropStatus }))}>
                            {PROP_STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                          </select>
                        </td>
                        <td className="row-actions">
                          {can && <>
                            <button className="icon-btn" onClick={() => setSpForm({ open: true, item: sp })} aria-label="Editar"><Pencil size={16} /></button>
                            <button className="icon-btn danger" onClick={() => remove(`"${ix.prop.get(sp.prop_id)?.name}" de la escena ${ix.scene.get(sp.scene_id)?.number}`, () => del(`/scene-props/${sp.id}`))} aria-label="Quitar"><Trash2 size={16} /></button>
                          </>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <PropForm open={propForm.open} prop={propForm.prop} onClose={() => setPropForm({ open: false })} />
      <ScenePropForm open={spForm.open} item={spForm.item} sceneId={fScene ? Number(fScene) : undefined} onClose={() => setSpForm({ open: false })} />
    </>
  );
}
