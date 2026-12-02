/**
 * Integración A3 restore (Postgres, sin HTTP Nest).
 *
 * Valida: restore OK, no rotación, concurrente, rechazo de revocado.
 * CSRF HTTP se cubre en unitarios de auth-cookies / contrato del controller.
 */
import { JwtService } from '@nestjs/jwt';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RefreshSessionUseCase } from '../src/modules/identity/application/refresh-session.use-case.js';
import { RestoreSessionUseCase } from '../src/modules/identity/application/restore-session.use-case.js';
import { SessionIssuer } from '../src/modules/identity/application/session.issuer.js';
import { hashRefreshToken } from '../src/modules/identity/domain/token-hash.js';
import { AccessSessionCache } from '../src/shared/authorization/access-session.cache.js';
import { AccessSessionService } from '../src/shared/authorization/access-session.service.js';
import { PermissionResolverService } from '../src/shared/authorization/permission-resolver.service.js';
import { AppError } from '../src/shared/common/app-error.js';
import { PrismaService } from '../src/shared/database/prisma.service.js';

const DEMO = '11111111-1111-4111-8111-111111111111';

let container: StartedPostgreSqlContainer;
let prisma: PrismaService;
let issuer: SessionIssuer;
let restoreUseCase: RestoreSessionUseCase;
let refreshUseCase: RefreshSessionUseCase;
let adminUserId: string;

describe('RestoreSessionUseCase A3 (Postgres, sin HTTP)', () => {
  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine').start();
    process.env.DATABASE_URL = container.getConnectionUri();
    process.env.JWT_SECRET = 'vitest-jwt-secret-konti-h04-tests-32b';
    process.env.JWT_EXPIRES_IN = '15m';
    process.env.JWT_REFRESH_EXPIRES_IN = '7d';
    process.env.AUTH_SESSION_CACHE_TTL_MS = '0';

    const backendRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
    execSync('npx prisma migrate deploy && npx tsx prisma/seed.ts', {
      cwd: backendRoot,
      env: process.env,
      stdio: 'inherit',
    });

    prisma = new PrismaService();
    await prisma.$connect();

    const jwt = new JwtService({ secret: process.env.JWT_SECRET });
    const permissions = new PermissionResolverService(prisma);
    const cache = new AccessSessionCache();
    cache.setTtlMs(0);
    const accessSessions = new AccessSessionService(prisma, cache, permissions);
    issuer = new SessionIssuer(prisma, jwt, permissions);
    restoreUseCase = new RestoreSessionUseCase(prisma, jwt, issuer);
    refreshUseCase = new RefreshSessionUseCase(prisma, jwt, issuer, accessSessions);

    adminUserId = (
      await prisma.user.findUniqueOrThrow({ where: { email: 'admin@fleet.local' } })
    ).id;
  }, 180_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await container?.stop();
  });

  it('restore válido emite access y no rota el refresh en BD', async () => {
    const issued = await issuer.issue(adminUserId, DEMO);
    const hashBefore = hashRefreshToken(issued.refreshToken);

    const restored = await restoreUseCase.execute(issued.refreshToken);
    expect(restored.accessToken).toBeTruthy();
    expect(restored.refreshToken).toBe(issued.refreshToken);
    // Access puede coincidir byte-a-byte si se firma en el mismo segundo con el mismo payload.

    const row = await prisma.authRefreshSession.findUniqueOrThrow({
      where: { tokenHash: hashBefore },
    });
    expect(row.revokedAt).toBeNull();
    expect(row.replacedById).toBeNull();

    const active = await prisma.authRefreshSession.count({
      where: { familyId: row.familyId, revokedAt: null },
    });
    expect(active).toBe(1);
  });

  it('dos restore concurrentes: ambos OK; sin revokeFamily', async () => {
    const issued = await issuer.issue(adminUserId, DEMO);
    const results = await Promise.all([
      restoreUseCase.execute(issued.refreshToken),
      restoreUseCase.execute(issued.refreshToken),
    ]);
    expect(results[0].accessToken).toBeTruthy();
    expect(results[1].accessToken).toBeTruthy();
    expect(results[0].refreshToken).toBe(issued.refreshToken);
    expect(results[1].refreshToken).toBe(issued.refreshToken);

    const familyId = (
      await prisma.authRefreshSession.findUniqueOrThrow({
        where: { tokenHash: hashRefreshToken(issued.refreshToken) },
      })
    ).familyId;
    const active = await prisma.authRefreshSession.count({
      where: { familyId, revokedAt: null },
    });
    expect(active).toBe(1);
  });

  it('refresh revocado: restore no emite access', async () => {
    const issued = await issuer.issue(adminUserId, DEMO);
    await refreshUseCase.execute(issued.refreshToken);

    await expect(restoreUseCase.execute(issued.refreshToken)).rejects.toBeInstanceOf(AppError);
  });

  it('refresh rotatorio sigue funcionando tras restore', async () => {
    const issued = await issuer.issue(adminUserId, DEMO);
    await restoreUseCase.execute(issued.refreshToken);
    const rotated = await refreshUseCase.execute(issued.refreshToken);
    expect(rotated.refreshToken).not.toBe(issued.refreshToken);
    expect(rotated.accessToken).toBeTruthy();
  });
});
