import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useData } from '../store';
import { cx, isAdmin } from '../lib';
import ScenesAdmin from './admin/ScenesAdmin';
import PropsAdmin from './admin/PropsAdmin';
import CrewAdmin from './admin/CrewAdmin';
import UsersAdmin from './admin/UsersAdmin';
import ShowsAdmin from './admin/ShowsAdmin';
import AuditLog from './admin/AuditLog';

export default function Admin() {
  const { data } = useData();
  const admin = isAdmin(data.me);
  const tabs = [
    { to: 'escenas', label: 'Escenas y guion' },
    { to: 'utileria', label: 'Utilería' },
    { to: 'encargados', label: 'Encargados y tareas' },
    { to: 'usuarios', label: 'Usuarios' },
    ...(admin ? [{ to: 'funciones', label: 'Funciones y obra' }] : []),
    { to: 'historial', label: 'Historial' },
  ];
  return (
    <div className="page admin">
      <nav className="tabs" aria-label="Administración">
        {tabs.map((t) => (
          <NavLink key={t.to} to={`/admin/${t.to}`} className={({ isActive }) => cx('tab', isActive && 'active')}>{t.label}</NavLink>
        ))}
      </nav>
      {!admin && (
        <p className="scope-note">Como jefe de lado gestionas sólo lo que pertenece al lado <strong>{data.sides.find((s) => s.id === data.me.side_id)?.name ?? 'sin asignar'}</strong>.</p>
      )}
      <Routes>
        <Route index element={<Navigate to="/admin/escenas" replace />} />
        <Route path="escenas" element={<ScenesAdmin />} />
        <Route path="utileria" element={<PropsAdmin />} />
        <Route path="encargados" element={<CrewAdmin />} />
        <Route path="usuarios" element={<UsersAdmin />} />
        {admin && <Route path="funciones" element={<ShowsAdmin />} />}
        <Route path="historial" element={<AuditLog />} />
        <Route path="*" element={<Navigate to="/admin/escenas" replace />} />
      </Routes>
    </div>
  );
}
