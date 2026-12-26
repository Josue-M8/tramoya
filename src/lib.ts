import type { AppState, MicAssignment, Performance, PropStatus, Scene, User } from './types';

// ---------- Fechas ----------
export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const parseDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const fmtDay = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  cap(parseDay(iso).toLocaleDateString('es', opts));
export const fmtShort = (iso: string) => parseDay(iso).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtTs = (ts: string) => {
  const d = new Date(ts.includes('T') ? ts : ts.replace(' ', 'T') + 'Z');
  return d.toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};
export const dayDiff = (iso: string) => Math.round((parseDay(iso).getTime() - parseDay(todayISO()).getTime()) / 864e5);
export const relDay = (iso: string) => {
  const n = dayDiff(iso);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n === -1) return 'Ayer';
  return n > 0 ? `En ${n} días` : `Hace ${-n} días`;
};
export const elapsed = (fromIso: string, now = Date.now()) => {
  const s = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h > 0 ? `${h}:` : ''}${String(m).padStart(h > 0 ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`;
};

export function nextPerformance(perfs: Performance[]): Performance | undefined {
  const t = todayISO();
  return perfs
    .filter((p) => p.status !== 'finalizada' && p.date >= t)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
}

// ---------- Permisos (espejo de server/perms.js; el servidor siempre decide) ----------
export const isAdmin = (u: User) => u.role === 'admin';
export const isJefe = (u: User) => u.role === 'jefe';
export const isStaff = (u: User) => isAdmin(u) || isJefe(u);
export const ownsSide = (u: User, sideId: number | null | undefined) =>
  isAdmin(u) || (isJefe(u) && u.side_id != null && sideId != null && sideId === u.side_id);
export const canEditScenes = (s: AppState) => isAdmin(s.me) || (isJefe(s.me) && s.settings.jefe_can_edit_scenes);
export const canControlLive = (u: User) => isAdmin(u) || isJefe(u);
export const canManageMics = (u: User) => isAdmin(u) || u.is_mic_manager;
export const canSeeMics = (u: User) => canManageMics(u) || isJefe(u);
export const canPropStatus = (u: User, sp: { side_id: number | null; responsible_id: number | null }) =>
  isAdmin(u) || ownsSide(u, sp.side_id) || sp.responsible_id === u.id || (u.side_id != null && sp.side_id === u.side_id);

export const ROLE_NAME: Record<User['role'], string> = { admin: 'Administrador', jefe: 'Jefe de lado', usuario: 'Usuario / Ayudante' };

// ---------- Estados ----------
export const PROP_STATUS: { key: PropStatus; label: string }[] = [
  { key: 'pendiente', label: 'Pendiente' },
  { key: 'preparado', label: 'Preparado' },
  { key: 'en_escena', label: 'En escena' },
  { key: 'retirado', label: 'Retirado' },
];
export const propStatusLabel = (s: PropStatus) => PROP_STATUS.find((x) => x.key === s)?.label ?? s;
export const nextPropStatus = (s: PropStatus): PropStatus => {
  const i = PROP_STATUS.findIndex((x) => x.key === s);
  return PROP_STATUS[(i + 1) % PROP_STATUS.length].key;
};
export const MIC_STATUS = { pendiente: 'Pendiente', entregado: 'Entregado', devuelto: 'Devuelto' } as const;
export const nextMicStatus = (s: MicAssignment['status']): MicAssignment['status'] =>
  s === 'pendiente' ? 'entregado' : s === 'entregado' ? 'devuelto' : 'pendiente';

// ---------- Búsquedas ----------
export function indexes(s: AppState) {
  const by = <T extends { id: number }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
  return {
    side: by(s.sides), user: by(s.users), scene: by(s.scenes), part: by(s.parts), prop: by(s.props),
    actor: by(s.actors), mic: by(s.mics), perf: by(s.performances),
  };
}
export type Idx = ReturnType<typeof indexes>;

export const sceneTitle = (sc?: Scene) => (sc ? `Escena ${sc.number} · ${sc.name}` : 'Sin escena');

// ---------- Micrófonos ----------
export const MIC_DESK = 'Encargado de micrófonos';

/** Cadena de movimientos: de quién recibe y a quién entrega cada asignación (si no se escribió a mano). */
export function micChain(s: AppState) {
  const order = new Map(s.scenes.map((sc, i) => [sc.id, i]));
  const actorName = new Map(s.actors.map((a) => [a.id, a.name]));
  const result = new Map<number, { from: string; to: string; autoFrom: boolean; autoTo: boolean; prev?: MicAssignment; next?: MicAssignment }>();
  const byMic = new Map<number, MicAssignment[]>();
  for (const a of s.mic_assignments) {
    if (!byMic.has(a.mic_id)) byMic.set(a.mic_id, []);
    byMic.get(a.mic_id)!.push(a);
  }
  for (const list of byMic.values()) {
    list.sort((a, b) => (order.get(a.scene_id) ?? 0) - (order.get(b.scene_id) ?? 0));
    list.forEach((a, i) => {
      const prev = list[i - 1];
      const next = list[i + 1];
      const autoFromValue = prev && prev.actor_id !== a.actor_id ? actorName.get(prev.actor_id) ?? MIC_DESK : prev ? 'Lo conserva' : MIC_DESK;
      const autoToValue = next && next.actor_id !== a.actor_id ? actorName.get(next.actor_id) ?? MIC_DESK : next ? 'Lo conserva' : MIC_DESK;
      result.set(a.id, {
        from: a.receive_from || autoFromValue,
        to: a.deliver_to || autoToValue,
        autoFrom: !a.receive_from,
        autoTo: !a.deliver_to,
        prev,
        next,
      });
    });
  }
  return result;
}

/** Advertencias: un actor con dos micrófonos en la misma escena. */
export function micWarnings(s: AppState) {
  const seen = new Map<string, number>();
  const warn: string[] = [];
  const ix = indexes(s);
  for (const a of s.mic_assignments) {
    const k = `${a.scene_id}-${a.actor_id}`;
    seen.set(k, (seen.get(k) ?? 0) + 1);
    if (seen.get(k) === 2)
      warn.push(`${ix.actor.get(a.actor_id)?.name} tiene más de un micrófono en la escena ${ix.scene.get(a.scene_id)?.number}.`);
  }
  return warn;
}

export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(' ');
