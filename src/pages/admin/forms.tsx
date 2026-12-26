// Formularios compartidos entre Administración, Escenas y Micrófonos.
import { useEffect, useState } from 'react';
import { useData } from '../../store';
import { post, put } from '../../api';
import { Field, Modal, useForm } from '../../ui';
import { canEditScenes, isAdmin, ownsSide } from '../../lib';
import type { Prop, Scene, SceneProp } from '../../types';

const toStr = (v: number | null | undefined) => (v == null ? '' : String(v));
const toNum = (v: string) => (v === '' ? null : Number(v));

// ---------- Escena ----------
export function SceneForm({ open, onClose, scene, defaultPart }: { open: boolean; onClose: () => void; scene?: Scene | null; defaultPart?: number | null }) {
  const { data, run } = useData();
  const blank = { number: '', name: '', part_id: toStr(defaultPart ?? data.parts[0]?.id), duration_min: '', description: '', special_notes: '' };
  const [v, set, setV] = useForm(blank);
  useEffect(() => {
    if (!open) return;
    setV(scene
      ? { number: scene.number, name: scene.name, part_id: toStr(scene.part_id), duration_min: toStr(scene.duration_min), description: scene.description, special_notes: scene.special_notes }
      : { ...blank, number: String(data.scenes.length + 1) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scene]);
  const save = async () => {
    const body = { ...v, part_id: toNum(v.part_id), duration_min: v.duration_min === '' ? null : Number(v.duration_min) };
    const ok = await run(() => (scene ? put(`/scenes/${scene.id}`, body) : post('/scenes', body)), scene ? 'Escena guardada' : 'Escena creada');
    if (ok) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={scene ? `Editar escena ${scene.number}` : 'Nueva escena'}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>{scene ? 'Guardar escena' : 'Crear escena'}</button></>}>
      <div className="form-grid">
        <Field label="Número"><input value={v.number} onChange={set('number')} maxLength={20} /></Field>
        <Field label="Nombre de la escena"><input value={v.name} onChange={set('name')} maxLength={120} /></Field>
        <Field label="Parte">
          <select value={v.part_id} onChange={set('part_id')}>
            <option value="">Sin parte</option>
            {data.parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Duración aproximada (min)"><input type="number" min={0} max={600} inputMode="numeric" value={v.duration_min} onChange={set('duration_min')} /></Field>
        <Field label="Descripción" full><textarea rows={2} value={v.description} onChange={set('description')} placeholder="Lugar, ambiente, qué ocurre." /></Field>
        <Field label="Indicaciones especiales" full hint="Se resaltan en la vista en vivo."><textarea rows={3} value={v.special_notes} onChange={set('special_notes')} /></Field>
      </div>
    </Modal>
  );
}

// ---------- Elemento de utilería (catálogo) ----------
export function PropForm({ open, onClose, prop, onCreated }: { open: boolean; onClose: () => void; prop?: Prop | null; onCreated?: (id: number) => void }) {
  const { data, run } = useData();
  const me = data.me;
  const blank = { name: '', total_qty: '1', side_id: toStr(me.side_id ?? data.sides[0]?.id), location: '', description: '', notes: '' };
  const [v, set, setV] = useForm(blank);
  useEffect(() => {
    if (!open) return;
    setV(prop ? { name: prop.name, total_qty: String(prop.total_qty), side_id: toStr(prop.side_id), location: prop.location, description: prop.description, notes: prop.notes } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prop]);
  const save = async () => {
    const body = { ...v, total_qty: Number(v.total_qty || 0), side_id: toNum(v.side_id) };
    let newId = 0;
    const ok = await run(async () => {
      if (prop) await put(`/props/${prop.id}`, body);
      else newId = (await post<{ id: number }>('/props', body)).id;
    }, prop ? 'Elemento guardado' : 'Elemento registrado');
    if (ok) {
      if (newId) onCreated?.(newId);
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={prop ? 'Editar elemento' : 'Registrar elemento'}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>{prop ? 'Guardar elemento' : 'Registrar elemento'}</button></>}>
      <div className="form-grid">
        <Field label="Nombre"><input value={v.name} onChange={set('name')} maxLength={120} /></Field>
        <Field label="Cantidad disponible"><input type="number" min={0} inputMode="numeric" value={v.total_qty} onChange={set('total_qty')} /></Field>
        <Field label="Lado responsable">
          <select value={v.side_id} onChange={set('side_id')} disabled={!isAdmin(me)}>
            {isAdmin(me) && <option value="">Sin lado</option>}
            {data.sides.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Dónde se guarda"><input value={v.location} onChange={set('location')} placeholder="Ej.: mesa de utilería izquierda" /></Field>
        <Field label="Descripción" full><textarea rows={2} value={v.description} onChange={set('description')} /></Field>
        <Field label="Notas" full><textarea rows={2} value={v.notes} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  );
}

// ---------- Elemento en una escena ----------
export function ScenePropForm({ open, onClose, item, sceneId }: { open: boolean; onClose: () => void; item?: SceneProp | null; sceneId?: number }) {
  const { data, run } = useData();
  const me = data.me;
  const [newProp, setNewProp] = useState(false);
  const blank = {
    scene_id: toStr(sceneId ?? data.scenes[0]?.id), prop_id: '', quantity: '1',
    side_id: toStr(isAdmin(me) ? data.sides[0]?.id : me.side_id), responsible_id: '', enter_cue: '', exit_cue: '', instructions: '',
  };
  const [v, set, setV] = useForm(blank);
  useEffect(() => {
    if (!open) return;
    setV(item ? {
      scene_id: String(item.scene_id), prop_id: String(item.prop_id), quantity: String(item.quantity), side_id: toStr(item.side_id),
      responsible_id: toStr(item.responsible_id), enter_cue: item.enter_cue, exit_cue: item.exit_cue, instructions: item.instructions,
    } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item, sceneId]);

  // Al elegir un elemento del catálogo, propone su lado por defecto.
  const pickProp = (id: string) => {
    const p = data.props.find((x) => String(x.id) === id);
    setV((o) => ({ ...o, prop_id: id, side_id: isAdmin(me) && p?.side_id ? String(p.side_id) : o.side_id }));
  };
  const sides = data.sides.filter((s) => ownsSide(me, s.id));
  const people = data.users.filter((u) => u.active && (!v.side_id || u.side_id === Number(v.side_id) || u.role === 'admin'));
  const save = async () => {
    const body = {
      ...v, scene_id: toNum(v.scene_id), prop_id: toNum(v.prop_id), quantity: Number(v.quantity || 1),
      side_id: toNum(v.side_id), responsible_id: toNum(v.responsible_id),
    };
    const ok = await run(() => (item ? put(`/scene-props/${item.id}`, body) : post('/scene-props', body)), item ? 'Elemento actualizado' : 'Elemento añadido a la escena');
    if (ok) onClose();
  };
  return (
    <>
      <Modal open={open && !newProp} onClose={onClose} title={item ? 'Editar elemento de la escena' : 'Añadir elemento a la escena'} wide
        footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>{item ? 'Guardar cambios' : 'Añadir a la escena'}</button></>}>
        <div className="form-grid">
          <Field label="Escena">
            <select value={v.scene_id} onChange={set('scene_id')}>
              {data.scenes.map((s) => <option key={s.id} value={s.id}>{s.number}. {s.name}</option>)}
            </select>
          </Field>
          <Field label="Elemento" hint={data.props.length ? undefined : 'Primero registra elementos en el catálogo.'}>
            <span className="inline-add">
              <select value={v.prop_id} onChange={(e) => pickProp(e.target.value)}>
                <option value="">Elige un elemento…</option>
                {data.props.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <button type="button" className="btn ghost sm" onClick={() => setNewProp(true)}>Nuevo</button>
            </span>
          </Field>
          <Field label="Cantidad necesaria"><input type="number" min={1} inputMode="numeric" value={v.quantity} onChange={set('quantity')} /></Field>
          <Field label="Lado que lo introduce">
            <select value={v.side_id} onChange={(e) => setV((o) => ({ ...o, side_id: e.target.value, responsible_id: '' }))} disabled={sides.length <= 1}>
              {sides.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Persona responsable">
            <select value={v.responsible_id} onChange={set('responsible_id')}>
              <option value="">Sin asignar</option>
              {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </Field>
          <span />
          <Field label="Cuándo ingresa" hint="Momento exacto. Ej.: al apagón, con la entrada del capitán."><input value={v.enter_cue} onChange={set('enter_cue')} maxLength={300} /></Field>
          <Field label="Cuándo se retira"><input value={v.exit_cue} onChange={set('exit_cue')} maxLength={300} /></Field>
          <Field label="Indicaciones" full><textarea rows={3} value={v.instructions} onChange={set('instructions')} placeholder="Dónde colocarlo, cómo entregarlo, cuidados." /></Field>
        </div>
      </Modal>
      <PropForm open={open && newProp} onClose={() => setNewProp(false)} onCreated={(id) => pickProp(String(id))} />
    </>
  );
}

export const canEditSceneStructure = canEditScenes;
