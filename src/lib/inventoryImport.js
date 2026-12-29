// Llamadas de la importación de inventario y su historial (solo lectura desde el cliente).
import { collection, getDocs, query, orderBy, limit } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase'
import { orgDoc } from './paths'

const call = (name) => async (data) => (await httpsCallable(functions, name)(data)).data

export const importExtinguishers = call('importExtinguishers')
export const undoImport = call('undoImport')

export const recentImports = async (orgId) =>
  (await getDocs(query(collection(orgDoc(orgId), 'imports'), orderBy('createdAt', 'desc'), limit(10))))
    .docs.map(d => ({ id: d.id, ...d.data() }))
