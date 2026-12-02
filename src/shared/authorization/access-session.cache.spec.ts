/**
 * Unitarios del cache in-memory de AccessSession (TTL, aislamiento, invalidación).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestContext } from '../tenant/request-context.js';
import { AccessSessionCache } from './access-session.cache.js';

function ctx(overrides: Partial<RequestContext> = {}): RequestContext {
  return {
    userId: 'user-a',
    email: 'a@fleet.local',
    businessId: 'biz-1',
    businessIds: ['biz-1'],
    roles: ['ADMIN'],
    permissions: ['vehicles:read'],
    platformRole: null,
    ...overrides,
  };
}

describe('AccessSessionCache', () => {
  let cache: AccessSessionCache;

  beforeEach(() => {
    cache = new AccessSessionCache();
    cache.setTtlMs(15_000);
    vi.useFakeTimers();
  });

  afterEach(() => {
    cache.clear();
    vi.useRealTimers();
  });

  it('miss cuando no hay entrada', () => {
    expect(cache.get('fam-1', 'biz-1')).toBeNull();
  });

  it('hit tras set dentro del TTL', () => {
    cache.set('fam-1', 'biz-1', ctx());
    const hit = cache.get('fam-1', 'biz-1');
    expect(hit?.userId).toBe('user-a');
    expect(hit?.permissions).toEqual(['vehicles:read']);
  });

  it('expira tras el TTL', () => {
    cache.set('fam-1', 'biz-1', ctx());
    vi.advanceTimersByTime(15_001);
    expect(cache.get('fam-1', 'biz-1')).toBeNull();
  });

  it('aísla por familyId (sesión)', () => {
    cache.set('fam-1', 'biz-1', ctx({ userId: 'user-a' }));
    cache.set('fam-2', 'biz-1', ctx({ userId: 'user-b' }));
    expect(cache.get('fam-1', 'biz-1')?.userId).toBe('user-a');
    expect(cache.get('fam-2', 'biz-1')?.userId).toBe('user-b');
  });

  it('aísla por businessId (tenant)', () => {
    cache.set('fam-1', 'biz-1', ctx({ businessId: 'biz-1', permissions: ['a'] }));
    cache.set('fam-1', 'biz-2', ctx({ businessId: 'biz-2', permissions: ['b'] }));
    expect(cache.get('fam-1', 'biz-1')?.permissions).toEqual(['a']);
    expect(cache.get('fam-1', 'biz-2')?.permissions).toEqual(['b']);
  });

  it('invalidateFamily elimina todas las claves de la familia', () => {
    cache.set('fam-1', 'biz-1', ctx());
    cache.set('fam-1', 'biz-2', ctx({ businessId: 'biz-2' }));
    cache.set('fam-2', 'biz-1', ctx({ userId: 'other' }));
    cache.invalidateFamily('fam-1');
    expect(cache.get('fam-1', 'biz-1')).toBeNull();
    expect(cache.get('fam-1', 'biz-2')).toBeNull();
    expect(cache.get('fam-2', 'biz-1')?.userId).toBe('other');
  });

  it('TTL cero desactiva get/set', () => {
    cache.setTtlMs(0);
    cache.set('fam-1', 'biz-1', ctx());
    expect(cache.get('fam-1', 'biz-1')).toBeNull();
  });

  it('copia defensiva: mutar el ctx cacheado no altera la entrada', () => {
    const original = ctx({ permissions: ['x'], roles: ['ADMIN'], businessIds: ['biz-1'] });
    cache.set('fam-1', 'biz-1', original);
    original.permissions.push('y');
    original.roles.push('HACK');
    original.businessIds.push('biz-x');
    const hit = cache.get('fam-1', 'biz-1');
    expect(hit?.permissions).toEqual(['x']);
    expect(hit?.roles).toEqual(['ADMIN']);
    expect(hit?.businessIds).toEqual(['biz-1']);
  });
});
