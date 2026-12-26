import { describe, it, expect, vi } from 'vitest'
import { errorText } from './errorText'

describe('errorText', () => {
  it('quita los códigos técnicos y conserva el mensaje', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(errorText(new Error('Ese correo ya pertenece a un usuario de REVIX [409]'))).toBe('Ese correo ya pertenece a un usuario de REVIX')
    expect(errorText(new Error('Firebase Storage: User does not have permission to access x. (storage/unauthorized)'))).toBe('User does not have permission to access x.')
    expect(errorText('[code=permission-denied]: Missing or insufficient permissions.')).toBe('Missing or insufficient permissions.')
    for (const m of ['internal [500]', 'Firebase: Error (auth/network-request-failed).', '']) expect(errorText(new Error(m))).toBe('error desconocido')
  })
})
