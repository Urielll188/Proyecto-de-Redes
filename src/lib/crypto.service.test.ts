import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { decryptToken, encryptToken } from './crypto.service'

describe('crypto.service', () => {
  beforeEach(() => {
    process.env.TOKEN_ENCRYPTION_KEY = 'a'.repeat(64)
  })

  it('cifra y descifra un token', () => {
    const { encryptedText, tokenIv, tokenAuthTag } = encryptToken('token-secreto')
    expect(encryptedText).not.toContain('token-secreto')
    expect(decryptToken(encryptedText, tokenIv, tokenAuthTag)).toBe('token-secreto')
  })

  it('rechaza un texto cifrado alterado', () => {
    const { encryptedText, tokenIv, tokenAuthTag } = encryptToken('token-secreto')
    const alterado = (encryptedText[0] === '0' ? '1' : '0') + encryptedText.slice(1)
    expect(() => decryptToken(alterado, tokenIv, tokenAuthTag)).toThrow()
  })

  it('falla si la clave no está configurada', () => {
    delete process.env.TOKEN_ENCRYPTION_KEY
    expect(() => encryptToken('x')).toThrow(/TOKEN_ENCRYPTION_KEY/)
  })
})
