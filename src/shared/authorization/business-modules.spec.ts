import { describe, expect, it } from 'vitest';
import {
  computeEffectiveModules,
  filterPermissionsByModules,
} from './business-modules.js';

describe('business-modules', () => {
  it('combina módulos core, plan y overrides (add-on y bloqueo)', () => {
    const effective = computeEffectiveModules(
      ['customers', 'vehicles', 'service_catalog', 'orders', 'users_roles', 'maintenance'],
      [
        { moduleCode: 'loyalty', enabled: true },
        { moduleCode: 'maintenance', enabled: false },
      ],
    );

    expect(effective).toContain('loyalty');
    expect(effective).not.toContain('maintenance');
    expect(effective).toContain('customers');
    expect(effective).toContain('orders');
  });

  it('permite deshabilitar módulos core mediante override explícito', () => {
    const effective = computeEffectiveModules(
      ['customers', 'vehicles', 'orders'],
      [{ moduleCode: 'orders', enabled: false }],
    );

    expect(effective).not.toContain('orders');
    expect(effective).toContain('users_roles');
  });

  it('filtra permisos de negocio según los módulos habilitados conservando platform.*', () => {
    const filtered = filterPermissionsByModules(
      [
        'customers.read',
        'loyalty.read',
        'loyalty.write',
        'settings.branding',
        'platform.businesses.read',
      ],
      ['customers', 'vehicles', 'orders', 'service_catalog', 'users_roles'],
    );

    expect(filtered).toEqual(['customers.read', 'platform.businesses.read']);
  });
});
