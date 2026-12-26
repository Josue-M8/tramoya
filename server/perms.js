// Control de acceso por roles. Toda regla de permisos vive aquí.
import { getSetting } from './db.js';
import { forbidden } from './util.js';

export const isAdmin = (u) => u?.role === 'admin';
export const isJefe = (u) => u?.role === 'jefe';

/** Admin: cualquier lado. Jefe: sólo su lado (y el lado debe estar definido). */
export function ownsSide(u, sideId) {
  if (isAdmin(u)) return true;
  return isJefe(u) && u.side_id != null && sideId != null && Number(sideId) === Number(u.side_id);
}

export const can = {
  manageSettings: (u) => isAdmin(u),
  editScenes: (u) => isAdmin(u) || (isJefe(u) && getSetting('jefe_can_edit_scenes', '1') === '1'),
  manageSide: (u, sideId) => ownsSide(u, sideId),
  manageMics: (u) => isAdmin(u) || !!u?.is_mic_manager,
  updateMicStatus: (u, sideId) => isAdmin(u) || !!u?.is_mic_manager || ownsSide(u, sideId),
  // Sólo administradores y jefes de lado inician, avanzan, retroceden o completan escenas.
  controlLive: (u) => isAdmin(u) || isJefe(u),
  viewAudit: (u) => isAdmin(u) || isJefe(u),
  // Estado de un elemento en escena: admin, jefe del lado, responsable o cualquier usuario de ese lado.
  updatePropStatus: (u, sp) =>
    isAdmin(u) ||
    ownsSide(u, sp.side_id) ||
    sp.responsible_id === u.id ||
    (u.side_id != null && sp.side_id === u.side_id),
  toggleTask: (u, t) =>
    isAdmin(u) || ownsSide(u, t.side_id) || t.assigned_to === u.id ||
    (t.assigned_to == null && u.side_id != null && t.side_id === u.side_id),
  // Usuarios: el jefe sólo gestiona ayudantes de su propio lado.
  manageUser: (u, target) =>
    isAdmin(u) || (isJefe(u) && target.role === 'usuario' && ownsSide(u, target.side_id)),
};

export function assert(ok, msg) {
  if (!ok) throw forbidden(msg);
}
