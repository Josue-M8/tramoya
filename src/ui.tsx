import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { useData } from './store';
import { cx } from './lib';
import type { Side } from './types';

// ---------- Modal ----------
export function Modal({ open, title, onClose, children, footer, wide }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // onClose suele ser una función nueva en cada render; guardarla en una ref evita que el efecto
  // se repita con cada sincronización y robe el foco del campo que se está escribiendo.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => {
      const el = ref.current?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button.primary');
      el?.focus();
    }, 20);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('modal', wide && 'modal-wide')} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

// ---------- Confirmación antes de eliminar ----------
interface ConfirmOpts { title: string; message: ReactNode; confirmText?: string; danger?: boolean }
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        title={state?.title ?? ''}
        onClose={() => close(false)}
        footer={
          <>
            <button className="btn ghost" onClick={() => close(false)}>Cancelar</button>
            <button className={cx('btn primary', state?.danger && 'danger')} onClick={() => close(true)}>
              {state?.confirmText ?? 'Confirmar'}
            </button>
          </>
        }
      >
        <div className="confirm-body">
          {state?.danger && <AlertTriangle className="confirm-icon" size={28} />}
          <div>{state?.message}</div>
        </div>
      </Modal>
    </ConfirmCtx.Provider>
  );
}
export const useConfirm = () => useContext(ConfirmCtx);

/** Pide confirmación y, si se acepta, ejecuta la eliminación. */
export function useDeleter() {
  const confirm = useConfirm();
  const { run } = useData();
  return async (what: string, fn: () => Promise<unknown>, extra?: string) => {
    const ok = await confirm({
      title: `Eliminar ${what}`,
      message: (
        <>
          <p>¿Seguro que quieres eliminar <strong>{what}</strong>? Esta acción no se puede deshacer.</p>
          {extra && <p className="muted">{extra}</p>}
        </>
      ),
      confirmText: 'Eliminar',
      danger: true,
    });
    if (ok) await run(fn, 'Eliminado');
  };
}

// ---------- Avisos ----------
export function Toasts() {
  const { toasts } = useData();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx('toast', `toast-${t.kind}`)}>
          {t.kind === 'error' ? <AlertTriangle size={18} /> : <Check size={18} />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- Piezas pequeñas ----------
export const sideStyle = (side?: Side | null) => ({ '--side': side?.color ?? '#8E9AB5' }) as CSSProperties;

export function SideTag({ side, short }: { side?: Side | null; short?: boolean }) {
  if (!side) return <span className="side-tag none">Sin lado</span>;
  return (
    <span className="side-tag" style={sideStyle(side)}>
      <i aria-hidden />
      {short ? side.short || side.name : side.name}
    </span>
  );
}

export function Field({ label, hint, children, full }: { label: string; hint?: string; children: ReactNode; full?: boolean }) {
  return (
    <label className={cx('field', full && 'full')}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {children && <div className="muted">{children}</div>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

export function Progress({ done, total, color, label }: { done: number; total: number; color?: string; label?: string }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="progress" style={{ '--bar': color ?? 'var(--go)' } as CSSProperties} aria-label={label} title={`${done} de ${total}`}>
      <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
      <span className="progress-num">{total ? `${pct}%` : '—'}</span>
    </div>
  );
}

export function Seg<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} className={cx(value === o.value && 'on')} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

/** Estado editable en formularios: devuelve [valores, setCampo, reemplazar]. */
export function useForm<T extends object>(initial: T) {
  const [v, setV] = useState<T>(initial);
  const set = <K extends keyof T>(k: K) => (e: { target: { value: string; type?: string; checked?: boolean } } | T[K]) => {
    const val = e && typeof e === 'object' && 'target' in (e as object)
      ? ((e as { target: { type?: string; checked?: boolean; value: string } }).target.type === 'checkbox'
        ? (e as { target: { checked?: boolean } }).target.checked
        : (e as { target: { value: string } }).target.value)
      : e;
    setV((p) => ({ ...p, [k]: val }));
  };
  return [v, set, setV] as const;
}
