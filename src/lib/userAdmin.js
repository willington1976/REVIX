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
