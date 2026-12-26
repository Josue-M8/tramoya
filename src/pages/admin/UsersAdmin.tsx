import { useMemo, useState } from 'react';
import { Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { useData } from '../../store';
import { del, patch, post, put } from '../../api';
import { Field, Modal, PageHead, SideTag, useConfirm, useDeleter, useForm } from '../../ui';
import { cx, indexes, isAdmin, ROLE_NAME } from '../../lib';
import type { Role, User } from '../../types';

export default function UsersAdmin() {
  const { data, run } = useData();
  const ix = useMemo(() => indexes(data), [data]);
  const me = data.me;
  const admin = isAdmin(me);
  const remove = useDeleter();
  const confirm = useConfirm();
  const [form, setForm] = useState<{ open: boolean; user?: User | null }>({ open: false });
  const [q, setQ] = useState('');
  const [showInactive, setShowInactive] = useState(true);

  const canManage = (u: User) => admin || (u.role === 'usuario' && u.side_id === me.side_id);
  const list = data.users.filter((u) =>
    (showInactive || u.active) && (!q || `${u.name} ${u.username}`.toLowerCase().includes(q.toLowerCase())) && (admin || u.side_id === me.side_id || u.id === me.id));

  const toggleActive = async (u: User) => {
    if (u.active) {
      const ok = await confirm({ title: 'Desactivar cuenta', message: <p><strong>{u.name}</strong> no podrá entrar hasta que la reactives. Su historial se conserva.</p>, confirmText: 'Desactivar' });
      if (!ok) return;
    }
    run(() => patch(`/users/${u.id}/active`, { active: !u.active }), u.active ? 'Cuenta desactivada' : 'Cuenta reactivada');
  };

  return (
    <>
      <PageHead title="Usuarios" sub={admin ? 'Cuentas individuales con rol, lado y permisos.' : 'Ayudantes de tu lado.'}
        actions={<button className="btn primary" onClick={() => setForm({ open: true })}><Plus size={16} /> Añadir usuario</button>} />
      <div className="filters">
        <input type="search" placeholder="Buscar por nombre o usuario" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
        <label className="check-label"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Mostrar desactivados</label>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Lado</th><th>Permisos extra</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.id} className={cx(!u.active && 'inactive')}>
                <td><strong>{u.name}</strong>{u.id === me.id && <span className="muted small"> (tú)</span>}{u.phone && <div className="muted small">{u.phone}</div>}</td>
                <td>@{u.username}</td>
                <td>{ROLE_NAME[u.role]}</td>
                <td>{u.side_id ? <SideTag side={ix.side.get(u.side_id)} /> : <span className="muted">—</span>}</td>
                <td className="perm-cell">
                  {u.is_mic_manager && <span className="pill">Micrófonos</span>}
                  {!u.is_mic_manager && <span className="muted">—</span>}
                </td>
                <td>
                  <span className={cx('pill', u.active ? 'ok' : 'off')}>{u.active ? 'Activa' : 'Desactivada'}</span>
                  {data.online.includes(u.id) && <span className="pill live-pill">En línea</span>}
                </td>
                <td className="row-actions">
                  {canManage(u) && <>
                    <button className="icon-btn" onClick={() => setForm({ open: true, user: u })} aria-label={`Editar a ${u.name}`}><Pencil size={16} /></button>
                    {u.id !== me.id && <button className="icon-btn" onClick={() => toggleActive(u)} aria-label={u.active ? 'Desactivar' : 'Reactivar'} title={u.active ? 'Desactivar' : 'Reactivar'}><Power size={16} /></button>}
                    {admin && u.id !== me.id && <button className="icon-btn danger" onClick={() => remove(`la cuenta de ${u.name}`, () => del(`/users/${u.id}`), 'Si sólo quieres impedir el acceso, desactívala: así conservas su historial.')} aria-label="Eliminar"><Trash2 size={16} /></button>}
                  </>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <UserForm open={form.open} user={form.user} onClose={() => setForm({ open: false })} />
    </>
  );
}

function UserForm({ open, user, onClose }: { open: boolean; user?: User | null; onClose: () => void }) {
  const { data, run } = useData();
  const me = data.me;
  const admin = isAdmin(me);
  const init = () => user
    ? { name: user.name, username: user.username, password: '', role: user.role as Role, side_id: String(user.side_id ?? ''), is_mic_manager: user.is_mic_manager, can_control_live: user.can_control_live, active: user.active, phone: user.phone }
    : { name: '', username: '', password: '', role: 'usuario' as Role, side_id: String(admin ? data.sides[0]?.id ?? '' : me.side_id ?? ''), is_mic_manager: false, can_control_live: false, active: true, phone: '' };
  const [v, set, setV] = useForm(init());
  const [k, setK] = useState('');
  const key = `${open}-${user?.id ?? 'new'}`;
  if (key !== k) { setK(key); if (open) setV(init()); }

  const save = async () => {
    const body = { ...v, side_id: Number(v.side_id) || null };
    if (await run(() => (user ? put(`/users/${user.id}`, body) : post('/users', body)), user ? 'Usuario guardado' : 'Usuario creado')) onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={user ? `Editar a ${user.name}` : 'Añadir usuario'}
      footer={<><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>{user ? 'Guardar usuario' : 'Crear usuario'}</button></>}>
      <div className="form-grid">
        <Field label="Nombre completo"><input value={v.name} onChange={set('name')} maxLength={80} /></Field>
        <Field label="Usuario para entrar" hint="Minúsculas, sin espacios."><input value={v.username} onChange={set('username')} autoCapitalize="none" spellCheck={false} maxLength={40} /></Field>
        <Field label={user ? 'Nueva contraseña' : 'Contraseña'} hint={user ? 'Déjala vacía para no cambiarla.' : 'Mínimo 6 caracteres.'}>
          <input type="password" autoComplete="new-password" value={v.password} onChange={set('password')} />
        </Field>
        <Field label="Teléfono (opcional)"><input value={v.phone} onChange={set('phone')} inputMode="tel" /></Field>
        <Field label="Rol">
          <select value={v.role} onChange={set('role')} disabled={!admin}>
            <option value="admin">Administrador: acceso completo</option>
            <option value="jefe">Jefe de lado: gestiona su lado</option>
            <option value="usuario">Usuario / Ayudante: ve sus tareas</option>
          </select>
        </Field>
        <Field label="Lado asignado">
          <select value={v.side_id} onChange={set('side_id')} disabled={!admin}>
            <option value="">Sin lado</option>
            {data.sides.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        {admin && (
          <fieldset className="field full checks">
            <legend className="field-label">Permisos adicionales</legend>
            <label className="check-label"><input type="checkbox" checked={v.is_mic_manager} onChange={set('is_mic_manager')} /> Encargado de micrófonos: planifica y sigue los micrófonos</label>
            <label className="check-label"><input type="checkbox" checked={v.active} onChange={set('active')} /> Cuenta activa</label>
          </fieldset>
        )}
      </div>
    </Modal>
  );
}
