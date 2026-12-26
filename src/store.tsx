import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, get, post } from './api';
import type { AppState } from './types';

type Status = 'loading' | 'anon' | 'ready';
interface Toast { id: number; text: string; kind: 'ok' | 'error' | 'info' }

interface Ctx {
  status: Status;
  data: AppState;
  connected: boolean;
  refresh: () => Promise<void>;
  /** Ejecuta una acción del servidor: muestra el error si falla y devuelve true si salió bien. */
  run: (fn: () => Promise<unknown>, okText?: string) => Promise<boolean>;
  toast: (text: string, kind?: Toast['kind']) => void;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  toasts: Toast[];
  lastSync: { by: string; at: number } | null;
}

const DataCtx = createContext<Ctx | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [data, setData] = useState<AppState | null>(null);
  const [connected, setConnected] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [lastSync, setLastSync] = useState<Ctx['lastSync']>(null);
  const timer = useRef<number | undefined>(undefined);
  const inflight = useRef<Promise<void> | null>(null);

  const toast = useCallback((text: string, kind: Toast['kind'] = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 2600);
  }, []);

  const refresh = useCallback(async () => {
    if (inflight.current) return inflight.current;
    inflight.current = (async () => {
      try {
        const s = await get<AppState>('/state');
        setData(s);
        setStatus('ready');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          setStatus('anon');
          setData(null);
        } else if (status === 'loading') setStatus('anon');
      } finally {
        inflight.current = null;
      }
    })();
    return inflight.current;
  }, [status]);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Canal en tiempo real: cualquier cambio en el servidor dispara una recarga de datos.
  useEffect(() => {
    if (status !== 'ready') return;
    const es = new EventSource('/api/events');
    const schedule = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => refresh(), 60);
    };
    // Respaldo: si el canal en vivo no da señales (proxy que retiene datos, red inestable),
    // se consultan los cambios cada 2 s para que la sincronización nunca se detenga.
    let lastMsg = 0;
    const mark = () => { lastMsg = Date.now(); };
    const started = Date.now();
    const poll = window.setInterval(async () => {
      const silent = lastMsg ? Date.now() - lastMsg > 35_000 : Date.now() - started > 4_000;
      if (!silent || document.visibilityState === 'hidden') return;
      try {
        const s = await get<AppState>('/state');
        setData(s);
        setConnected(true);
      } catch (e) {
        setConnected(false);
        if (e instanceof ApiError && e.status === 401) {
          setStatus('anon');
          setData(null);
        }
      }
    }, 2000);
    es.addEventListener('ping', mark);
    es.addEventListener('hello', () => {
      mark();
      setConnected(true);
      schedule();
    });
    es.addEventListener('sync', (ev) => {
      mark();
      try {
        const p = JSON.parse((ev as MessageEvent).data);
        setLastSync({ by: p.by, at: Date.now() });
      } catch { /* ignorar */ }
      schedule();
    });
    es.addEventListener('presence', (ev) => {
      mark();
      try {
        const { online } = JSON.parse((ev as MessageEvent).data);
        setData((d) => (d ? { ...d, online } : d));
      } catch { /* ignorar */ }
    });
    es.addEventListener('logout', () => {
      es.close();
      setStatus('anon');
      setData(null);
    });
    es.onerror = () => { if (!lastMsg || Date.now() - lastMsg > 35_000) setConnected(false); };
    return () => {
      window.clearInterval(poll);
      es.close();
      setConnected(false);
    };
  }, [status, refresh]);

  const run = useCallback(
    async (fn: () => Promise<unknown>, okText?: string) => {
      try {
        await fn();
        if (okText) toast(okText);
        await refresh();
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          setStatus('anon');
          setData(null);
        }
        toast(e instanceof Error ? e.message : 'No se pudo completar la acción.', 'error');
        return false;
      }
    },
    [refresh, toast]
  );

  const login = useCallback(async (username: string, password: string) => {
    await post('/auth/login', { username, password });
    const s = await get<AppState>('/state');
    setData(s);
    setStatus('ready');
  }, []);

  const logout = useCallback(async () => {
    await post('/auth/logout').catch(() => {});
    setData(null);
    setStatus('anon');
  }, []);

  const value = useMemo(
    () => ({ status, data: data as AppState, connected, refresh, run, toast, login, logout, toasts, lastSync }),
    [status, data, connected, refresh, run, toast, login, logout, toasts, lastSync]
  );
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export function useData() {
  const c = useContext(DataCtx);
  if (!c) throw new Error('useData fuera de DataProvider');
  return c;
}
