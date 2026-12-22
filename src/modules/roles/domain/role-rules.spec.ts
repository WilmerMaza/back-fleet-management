import { describe, expect, it } from 'vitest';
import {
  ADMIN_LOCKED_PERMISSIONS,
  missingAdminLockedPermissions,
  normalizePermissionCodes,
  ROLE_CODE_PATTERN,
} from './role-rules.js';

describe('role-rules', () => {
  it('ADMIN sin permisos bloqueados reporta los faltantes', () => {
    expect(missingAdminLockedPermissions('ADMIN', ['users.read'])).toEqual(
      ADMIN_LOCKED_PERMISSIONS.filter((code) => code !== 'users.read'),
    );
  });

  it('ADMIN con todos los bloqueados no reporta nada', () => {
    expect(missingAdminLockedPermissions('ADMIN', [...ADMIN_LOCKED_PERMISSIONS, 'orders.read'])).toEqual([]);
  });

  it('otros roles no tienen permisos bloqueados', () => {
    expect(missingAdminLockedPermissions('TECHNICIAN', [])).toEqual([]);
  });

  it('normaliza duplicados y vacíos', () => {
    expect(normalizePermissionCodes([' orders.read', 'orders.read', '', 'orders.write'])).toEqual([
      'orders.read',
      'orders.write',
    ]);
  });

  it('el patrón de código exige letra inicial y al menos 2 caracteres', () => {
    expect(ROLE_CODE_PATTERN.test('SUPERVISOR')).toBe(true);
    expect(ROLE_CODE_PATTERN.test('JEFE_TALLER_2')).toBe(true);
    expect(ROLE_CODE_PATTERN.test('2DO_TURNO')).toBe(false);
    expect(ROLE_CODE_PATTERN.test('A')).toBe(false);
  });
});
