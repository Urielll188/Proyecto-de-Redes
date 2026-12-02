import { describe, expect, it } from 'vitest'
import { isValidBridgeToken } from './bridge-token'

describe('isValidBridgeToken', () => {
  it('acepta el token correcto', () => {
    expect(isValidBridgeToken('abc', 'abc')).toBe(true)
  })
  it('rechaza un token distinto', () => {
    expect(isValidBridgeToken('abd', 'abc')).toBe(false)
  })
  it('rechaza si falta el token', () => {
    expect(isValidBridgeToken(null, 'abc')).toBe(false)
  })
  it('rechaza todo si no hay secreto configurado', () => {
    expect(isValidBridgeToken('blitzr_marketing_secure_key_2026', undefined)).toBe(false)
    expect(isValidBridgeToken('', '')).toBe(false)
  })
})
