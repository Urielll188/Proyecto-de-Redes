import { describe, expect, it } from 'vitest'
import {
  checkCanModifyMember,
  createInviteInput,
  generateInviteToken,
  hashInviteToken,
  isInviteExpired,
} from './invites'

describe('invitaciones y roles de equipo', () => {
  it('genera tokens únicos y su hash SHA-256 es determinista y distinto al token plano', () => {
    const t1 = generateInviteToken()
    const t2 = generateInviteToken()
    expect(t1).not.toBe(t2)
    expect(t1.length).toBeGreaterThanOrEqual(32)
    const h1 = hashInviteToken(t1)
    expect(h1).toBe(hashInviteToken(`  ${t1}  `))
    expect(h1).toHaveLength(64)
    expect(h1).not.toBe(t1)
  })

  it('normaliza correo a minúsculas y valida formato', () => {
    const parsed = createInviteInput.parse({ email: '  Ana@Empresa.MX ', role: 'SELLER' })
    expect(parsed.email).toBe('ana@empresa.mx')
    expect(() => createInviteInput.parse({ email: 'no-es-correo', role: 'SELLER' })).toThrow()
  })

  it('detecta expiración correctamente', () => {
    const now = new Date('2026-12-03T12:00:00Z')
    expect(isInviteExpired(new Date('2026-12-03T11:59:59Z'), now)).toBe(true)
    expect(isInviteExpired(new Date('2026-12-03T12:00:00Z'), now)).toBe(true)
    expect(isInviteExpired(new Date('2026-12-04T12:00:00Z'), now)).toBe(false)
  })

  it('impide dejar el negocio sin dueño y bloquea escalamiento de privilegios', () => {
    const members = [
      { id: 'm1', userId: 'u1', role: 'OWNER' as const },
      { id: 'm2', userId: 'u2', role: 'ADMIN' as const },
      { id: 'm3', userId: 'u3', role: 'SELLER' as const },
    ]

    // Único dueño no puede degradarse ni eliminarse
    expect(
      checkCanModifyMember({
        members,
        actorRole: 'OWNER',
        actorUserId: 'u1',
        target: members[0],
        nextRole: 'ADMIN',
      }).ok
    ).toBe(false)

    // Admin no puede modificar a Owner ni ascender Seller a Owner
    expect(
      checkCanModifyMember({
        members,
        actorRole: 'ADMIN',
        actorUserId: 'u2',
        target: members[0],
        nextRole: 'SELLER',
      }).ok
    ).toBe(false)
    expect(
      checkCanModifyMember({
        members,
        actorRole: 'ADMIN',
        actorUserId: 'u2',
        target: members[2],
        nextRole: 'OWNER',
      }).ok
    ).toBe(false)

    // Admin sí puede cambiar Seller a Operator
    expect(
      checkCanModifyMember({
        members,
        actorRole: 'ADMIN',
        actorUserId: 'u2',
        target: members[2],
        nextRole: 'OPERATOR',
      }).ok
    ).toBe(true)

    // No puede eliminarse a sí mismo
    expect(
      checkCanModifyMember({
        members,
        actorRole: 'ADMIN',
        actorUserId: 'u2',
        target: members[1],
      }).ok
    ).toBe(false)
  })
})
