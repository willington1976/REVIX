// Gestión de usuarios: se hace en el servidor (Cloud Functions callable). Ver functions/users.js.
import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase'

const call = (name) => async (data) => (await httpsCallable(functions, name)(data)).data

export const createOrgUser = call('createOrgUser')
export const setOrgUserDisabled = call('setOrgUserDisabled')
export const deleteOrgUser = call('deleteOrgUser')
export const listOrgSigners = call('listOrgSigners')
export const normalizeOrgData = call('normalizeOrgData')
export const migrateCatalog = call('migrateCatalog')
export const setOrganizationActive = call('setOrganizationActive')
export const loginBlockReason = call('loginBlockReason')
// El servidor tiene 9 minutos para borrar; el cliente espera lo mismo (por defecto serían 70 s).
export const deleteOrganization = async (data) =>
  (await httpsCallable(functions, 'deleteOrganization', { timeout: 540_000 })(data)).data
