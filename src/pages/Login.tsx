import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useData } from '../store';

export default function Login() {
  const { login } = useData();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo iniciar sesión.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-curtain" aria-hidden>
        <span /><span />
      </div>
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <span className="brand-mark big" aria-hidden />
          <h1>Tramoya</h1>
          <p>Coordinación de escena, utilería y micrófonos.</p>
        </div>
        <label className="field">
          <span className="field-label">Usuario</span>
          <input autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">Contraseña</span>
          <span className="pw-wrap">
            <input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
              {show ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </span>
        </label>
        {err && <p className="form-error" role="alert">{err}</p>}
        <button className="btn primary block lg" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        <p className="login-foot">Cada persona entra con su propia cuenta. Si la olvidaste, pídela al administrador.</p>
      </form>
    </div>
  );
}
