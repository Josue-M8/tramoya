# Tramoya — Estructura de la base de datos

Motor: **SQLite** (módulo `node:sqlite` integrado en Node 24, sin instalaciones nativas).
Archivo: `data/tramoya.db`. Claves foráneas activadas (`PRAGMA foreign_keys=ON`).

## Diagrama entidad–relación

```mermaid
erDiagram
    SIDES ||--o{ USERS : "pertenecen a"
    SIDES ||--o{ PROPS : "lado por defecto"
    SIDES ||--o{ SCENE_PROPS : "introduce"
    SIDES ||--o{ MIC_ASSIGNMENTS : "lado"
    SIDES ||--o{ DUTIES : "turno en"
    SIDES ||--o{ TASKS : "tarea de"
    USERS ||--o{ SESSIONS : "inicia"
    USERS ||--o{ SCENE_PROPS : "responsable"
    USERS ||--o{ DUTIES : "encargado"
    USERS ||--o{ TASKS : "asignada a"
    USERS ||--o| ACTORS : "puede ser"
    PARTS ||--o{ SCENES : "agrupa"
    SCENES ||--o{ SCRIPT_LINES : "guion"
    SCENES ||--o{ SCENE_PROPS : "necesita"
    SCENES ||--o{ MIC_ASSIGNMENTS : "usa"
    SCENES ||--o{ TASKS : "relacionada"
    PROPS ||--o{ SCENE_PROPS : "se usa en"
    MICS ||--o{ MIC_ASSIGNMENTS : "se asigna"
    ACTORS ||--o{ MIC_ASSIGNMENTS : "lleva"
    PERFORMANCES ||--o| LIVE_STATE : "en curso"
    SCENES ||--o| LIVE_STATE : "escena actual"
    SCENES ||--o{ LIVE_COMPLETED : "completada"
```

## Tablas

| Tabla | Para qué sirve | Campos clave |
|---|---|---|
| `sides` | Lados del escenario (Izquierdo, Derecho…) con su color | `name`, `short`, `color`, `sort` |
| `users` | Cuentas individuales | `username` (único), `name`, `password_hash` (scrypt), `role` (`admin` · `jefe` · `usuario`), `side_id`, `is_mic_manager`, `can_control_live`, `active` |
| `sessions` | Sesiones abiertas (se guarda el hash SHA‑256 del token, nunca el token) | `token_hash`, `user_id`, `expires_at` |
| `settings` | Configuración general: título de la obra, compañía, si los jefes pueden editar escenas | `key`, `value` |
| `performances` | Ensayos y funciones | `title`, `kind` (`ensayo`/`funcion`), `date`, `time`, `call_time`, `venue`, `status` |
| `parts` | Partes de la obra (actos, cuadros) | `name`, `sort` |
| `scenes` | Escenas en orden cronológico | `part_id`, `number`, `name`, `sort`, `description`, `duration_min`, `special_notes` |
| `script_lines` | Guion de cada escena (empieza vacío) | `scene_id`, `sort`, `kind` (`dialogo`/`indicacion`), `character`, `text` |
| `props` | Catálogo de utilería | `name`, `description`, `total_qty`, `side_id`, `location` |
| `scene_props` | Elemento que entra en una escena | `scene_id`, `prop_id`, `quantity`, `side_id`, `responsible_id`, `enter_cue`, `exit_cue`, `instructions`, `status` (`pendiente`/`preparado`/`en_escena`/`retirado`) |
| `actors` | Elenco (puede enlazarse con un usuario) | `name`, `character`, `user_id` |
| `mics` | Inventario de micrófonos | `code` (único, ej. M1), `type`, `channel`, `active` |
| `mic_assignments` | Qué actor lleva qué micrófono en cada escena | `scene_id`, `mic_id`, `actor_id`, `side_id`, `receive_from`, `deliver_to`, `deliver_moment`, `return_moment`, `status` — **`UNIQUE(scene_id, mic_id)`** impide dar el mismo micrófono a dos actores en la misma escena |
| `duties` | Encargados por día y lado (historial completo) | `date`, `user_id`, `side_id`, `role_label`, `notes` |
| `tasks` | Tareas específicas | `title`, `date`, `side_id`, `assigned_to`, `scene_id`, `done`, `done_by`, `done_at` |
| `live_state` | Estado del modo En Vivo (una sola fila) | `active`, `performance_id`, `current_scene_id`, `started_at` |
| `live_completed` | Escenas marcadas como completadas en la función actual | `scene_id` |
| `audit_log` | Historial de modificaciones | `ts`, `user_name`, `action`, `entity`, `summary` |

## Reglas de negocio en la base

- Borrar una escena borra sus elementos y asignaciones de micrófono (`ON DELETE CASCADE`).
- Borrar un usuario deja sus responsabilidades sin asignar (`ON DELETE SET NULL`), pero se recomienda **desactivarlo** para conservar el historial.
- Un micrófono no puede repetirse en la misma escena (restricción única + validación en el servidor con mensaje claro).
- Los jefes de lado sólo pueden crear o modificar filas cuyo `side_id` sea su propio lado; el servidor lo comprueba en cada petición.
