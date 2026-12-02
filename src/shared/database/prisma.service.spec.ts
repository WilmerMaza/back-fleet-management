/**
 * Unit: parámetros de pool Prisma en Vercel Fluid.
 */
import { describe, expect, it } from 'vitest';
import { resolveDatabaseUrl } from './prisma.service.js';

describe('resolveDatabaseUrl', () => {
  it('prioriza DATABASE_URL_POOLED sobre DATABASE_URL', () => {
    const url = resolveDatabaseUrl({
      DATABASE_URL: 'postgresql://u:p@db.prisma.io:5432/konti',
      DATABASE_URL_POOLED: 'postgresql://u:p@pooled.db.prisma.io:5432/konti',
    });
    expect(url).toContain('pooled.db.prisma.io');
  });

  it('en Vercel usa connection_limit>1 y pool_timeout (Fluid)', () => {
    const url = resolveDatabaseUrl({
      VERCEL: '1',
      DATABASE_URL_POOLED: 'postgresql://u:p@pooled.db.prisma.io:5432/konti',
    });
    expect(url).toContain('connection_limit=5');
    expect(url).toContain('pool_timeout=20');
    expect(url).toContain('connect_timeout=40');
  });

  it('no sobrescribe connection_limit si ya viene en la URL', () => {
    const url = resolveDatabaseUrl({
      VERCEL: '1',
      DATABASE_URL: 'postgresql://u:p@h/db?connection_limit=3&pool_timeout=15',
    });
    expect(url).toContain('connection_limit=3');
    expect(url).not.toContain('connection_limit=5');
    expect(url).toContain('pool_timeout=15');
  });

  it('fuera de Vercel no fuerza connection_limit', () => {
    const url = resolveDatabaseUrl({
      DATABASE_URL: 'postgresql://u:p@localhost:5432/konti',
    });
    expect(url).toContain('connect_timeout=40');
    expect(url).not.toContain('connection_limit=');
  });
});
