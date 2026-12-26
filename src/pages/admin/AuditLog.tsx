import { useState } from 'react';
import { useData } from '../../store';
import { Empty, PageHead } from '../../ui';
import { fmtTs } from '../../lib';

const ENTITY: Record<string, string> = {
  usuario: 'Usuarios', escena: 'Escenas', parte: 'Partes', guion: 'Guion', utileria: 'Utilería', elemento_escena: 'Elementos en escena',
  microfono: 'Micrófonos', asignacion_mic: 'Asignación de micrófonos', actor: 'Elenco', encargado: 'Encargados', tarea: 'Tareas',
  funcion: 'Funciones', en_vivo: 'En vivo', configuracion: 'Configuración', lado: 'Lados', sesion: 'Sesiones',
};

export default function AuditLog() {
  const { data } = useData();
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');
  const list = data.audit.filter((a) => (!entity || a.entity === entity) && (!q || `${a.user_name} ${a.summary}`.toLowerCase().includes(q.toLowerCase())));
  const entities = [...new Set(data.audit.map((a) => a.entity))];
  return (
    <>
      <PageHead title="Historial de modificaciones" sub="Quién cambió qué y cuándo. Se muestran los últimos 500 cambios." />
      <div className="filters">
        <input type="search" placeholder="Buscar persona o cambio" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar" />
        <select value={entity} onChange={(e) => setEntity(e.target.value)} aria-label="Tipo">
          <option value="">Todo</option>
          {entities.map((e) => <option key={e} value={e}>{ENTITY[e] ?? e}</option>)}
        </select>
      </div>
      {list.length === 0 ? <Empty title="Sin cambios registrados" /> : (
        <ol className="audit">
          {list.map((a) => (
            <li key={a.id}>
              <time>{fmtTs(a.ts)}</time>
              <span className="audit-who">{a.user_name}</span>
              <span className="audit-what">{a.summary}</span>
              <span className="audit-kind muted small">{ENTITY[a.entity] ?? a.entity}</span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
