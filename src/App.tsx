import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Clapperboard, Home as HomeIcon, KeyRound, LogOut, Mic, Radio, SlidersHorizontal } from 'lucide-react';
import { useData } from './store';
import { ConfirmProvider, Field, Modal, SideTag, Toasts } from './ui';
import { canSeeMics, cx, indexes, isStaff, ROLE_NAME } from './lib';
import { post } from './api';
import Login from './pages/Login';
import Home from './pages/Home';
import Live from './pages/Live';
import Scenes from './pages/Scenes';
import Mics from './pages/Mics';
import Admin from './pages/Admin';

export default function App() {
  return (
    <BrowserRouter>
      <ConfirmProvider>
        <Gate />
        <Toasts />
      </ConfirmProvider>
    </BrowserRouter>
  );
}

function Gate() {
  const { status } = useData();
  if (status === 'loading') return <div className="boot" aria-busy="true"><span className="boot-mark">Tramoya</span></div>;
  if (status === 'anon') return <Login />;
  return <Shell />;
}

function Shell() {
  const { data } = useData();
  const loc = useLocation();
  const me = data.me;
  const liveRoute = loc.pathname.startsWith('/en-vivo');
  const navigate = useNavigate();
  const wasLive = useRef(data.live.active);

  // Cuando alguien inicia el teatro, todas las pantallas pasan al modo en vivo.
  useEffect(() => {
    if (data.live.active && !wasLive.current && !liveRoute) navigate('/en-vivo');
    wasLive.current = data.live.active;
  }, [data.live.active, liveRoute, navigate]);

  const nav = [
    { to: '/', label: 'Inicio', icon: HomeIcon, show: true },
    { to: '/en-vivo', label: 'En vivo', icon: Radio, show: true, live: data.live.active },
    { to: '/escenas', label: 'Escenas', icon: Clapperboard, show: true },
    { to: '/microfonos', label: 'Micrófonos', icon: Mic, show: canSeeMics(me) },
    { to: '/admin', label: 'Administración', short: 'Admin', icon: SlidersHorizontal, show: isStaff(me) },
  ].filter((n) => n.show);

  const routes = (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/en-vivo" element={<Live />} />
      <Route path="/escenas" element={<Scenes />} />
      {canSeeMics(me) && <Route path="/microfonos" element={<Mics />} />}
      {isStaff(me) && <Route path="/admin/*" element={<Admin />} />}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );

  if (liveRoute) return routes;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          <div>
            <strong>Tramoya</strong>
            <small>{data.settings.play_title}</small>
          </div>
        </div>
        <nav className="side-nav" aria-label="Secciones">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cx('nav-item', isActive && 'active')}>
              <n.icon size={20} aria-hidden />
              <span>{n.label}</span>
              {n.live && <span className="live-dot" title="Teatro en curso" />}
            </NavLink>
          ))}
        </nav>
        <AccountBox />
      </aside>

      <header className="mobile-top">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          <strong>Tramoya</strong>
        </div>
        <AccountBox compact />
      </header>

      <main className="main" id="main">{routes}</main>

      <nav className="bottom-nav" aria-label="Secciones">
        {nav.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cx('bn-item', isActive && 'active')}>
            <n.icon size={22} aria-hidden />
            <span>{n.short ?? n.label}</span>
            {n.live && <span className="live-dot" />}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function AccountBox({ compact }: { compact?: boolean }) {
  const { data, connected, logout, run } = useData();
  const [menu, setMenu] = useState(false);
  const [pw, setPw] = useState(false);
  const [form, setForm] = useState({ current: '', next: '', again: '' });
  const [err, setErr] = useState('');
  const me = data.me;
  const side = me.side_id ? indexes(data).side.get(me.side_id) : null;
  const initials = me.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  const save = async () => {
    setErr('');
    if (form.next.length < 6) return setErr('La nueva contraseña debe tener al menos 6 caracteres.');
    if (form.next !== form.again) return setErr('Las contraseñas nuevas no coinciden.');
    const ok = await run(() => post('/auth/password', { current: form.current, next: form.next }), 'Contraseña actualizada');
    if (ok) {
      setPw(false);
      setForm({ current: '', next: '', again: '' });
    }
  };

  return (
    <div className={cx('account', compact && 'compact')}>
      <button className="account-btn" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
        <span className="avatar" aria-hidden>{initials}</span>
        {!compact && (
          <span className="account-text">
            <strong>{me.name}</strong>
            <small>{ROLE_NAME[me.role]}{me.is_mic_manager ? ' + micrófonos' : ''}</small>
          </span>
        )}
        <span className={cx('conn', connected ? 'on' : 'off')} title={connected ? 'Sincronizado en tiempo real' : 'Reconectando…'} />
      </button>
      {menu && (
        <div className="account-menu" onMouseLeave={() => setMenu(false)}>
          <div className="account-menu-head">
            <strong>{me.name}</strong>
            <span className="muted">@{me.username}</span>
            {side && <SideTag side={side} />}
            <span className="muted small">{connected ? 'Conectado: cambios en tiempo real' : 'Sin conexión: reintentando'}</span>
          </div>
          <button onClick={() => { setPw(true); setMenu(false); }}><KeyRound size={18} /> Cambiar contraseña</button>
          <button onClick={logout}><LogOut size={18} /> Cerrar sesión</button>
        </div>
      )}
      <Modal
        open={pw}
        title="Cambiar contraseña"
        onClose={() => setPw(false)}
        footer={<><button className="btn ghost" onClick={() => setPw(false)}>Cancelar</button><button className="btn primary" onClick={save}>Guardar contraseña</button></>}
      >
        <div className="form-grid one">
          <Field label="Contraseña actual"><input type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} /></Field>
          <Field label="Nueva contraseña" hint="Mínimo 6 caracteres."><input type="password" autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} /></Field>
          <Field label="Repite la nueva contraseña"><input type="password" autoComplete="new-password" value={form.again} onChange={(e) => setForm({ ...form, again: e.target.value })} /></Field>
          {err && <p className="form-error">{err}</p>}
        </div>
      </Modal>
    </div>
  );
}
