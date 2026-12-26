export type Role = 'admin' | 'jefe' | 'usuario';
export type PropStatus = 'pendiente' | 'preparado' | 'en_escena' | 'retirado';
export type MicStatus = 'pendiente' | 'entregado' | 'devuelto';

export interface Side { id: number; name: string; short: string; color: string; sort: number }
export interface User {
  id: number; username: string; name: string; role: Role; side_id: number | null;
  is_mic_manager: boolean; can_control_live: boolean; active: boolean; phone: string; created_at?: string;
}
export interface Performance {
  id: number; title: string; kind: 'ensayo' | 'funcion'; date: string; time: string; call_time: string;
  venue: string; notes: string; status: 'programada' | 'en_curso' | 'finalizada';
}
export interface Part { id: number; name: string; sort: number }
export interface Scene {
  id: number; part_id: number | null; number: string; name: string; sort: number;
  description: string; duration_min: number | null; special_notes: string;
}
export interface ScriptLine { id: number; scene_id: number; sort: number; kind: 'dialogo' | 'indicacion'; character: string; text: string }
export interface Prop { id: number; name: string; description: string; total_qty: number; side_id: number | null; location: string; notes: string }
export interface SceneProp {
  id: number; scene_id: number; prop_id: number; quantity: number; side_id: number | null; responsible_id: number | null;
  enter_cue: string; exit_cue: string; instructions: string; status: PropStatus; updated_at: string;
}
export interface Actor { id: number; name: string; character: string; user_id: number | null; notes: string }
export interface Mic { id: number; code: string; type: string; channel: string; notes: string; active: boolean }
export interface MicAssignment {
  id: number; scene_id: number; mic_id: number; actor_id: number; side_id: number | null;
  receive_from: string; deliver_to: string; deliver_moment: string; return_moment: string; notes: string; status: MicStatus;
}
export interface Duty { id: number; date: string; user_id: number; side_id: number | null; role_label: string; notes: string; created_at: string }
export interface Task {
  id: number; title: string; description: string; date: string | null; side_id: number | null; assigned_to: number | null;
  scene_id: number | null; done: boolean; done_by: number | null; done_at: string | null; created_at: string;
}
export interface LiveState {
  active: boolean; performance_id: number | null; current_scene_id: number | null; started_at: string | null; scene_started_at: string | null;
  started_by: string | null; ended_at: string | null; message: string; completed: number[];
}
export interface AuditEntry { id: number; ts: string; user_name: string; action: string; entity: string; entity_id: number | null; summary: string }

export interface AppState {
  me: User;
  serverTime: string;
  settings: { play_title: string; company: string; venue: string; jefe_can_edit_scenes: boolean };
  sides: Side[]; users: User[]; performances: Performance[]; parts: Part[]; scenes: Scene[]; script_lines: ScriptLine[];
  props: Prop[]; scene_props: SceneProp[]; actors: Actor[]; mics: Mic[]; mic_assignments: MicAssignment[];
  duties: Duty[]; tasks: Task[]; live: LiveState; audit: AuditEntry[]; online: number[];
}
