/**
 * Integración aislada de rotación de refresh (sin HTTP Nest).
 *
 * Evita `app.init()` / Express 4.22 `app.router` usando Testcontainers +
 * Prisma + JwtService + RefreshSessionUseCase construidos a mano.
 *
 * Cubre concurrencia, reuso y rollback de create tras claim (harness Proxy).
 */
import { JwtService } from '@nestjs/jwt';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RefreshSessionUseCase } from '../src/modules/identity/application/refresh-session.use-case.js';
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
let jwt: JwtService;
let issuer: SessionIssuer;
let refreshUseCase: RefreshSessionUseCase;
let adminUserId: string;

function buildStack(client: PrismaService): void {
  jwt = new JwtService({ secret: process.env.JWT_SECRET });
  const permissions = new PermissionResolverService(client);
  const cache = new AccessSessionCache();
  cache.setTtlMs(0);
  const accessSessions = new AccessSessionService(client, cache, permissions);
  issuer = new SessionIssuer(client, jwt, permissions);
  refreshUseCase = new RefreshSessionUseCase(client, jwt, issuer, accessSessions);
}

describe('RefreshSessionUseCase concurrency (Postgres, sin HTTP)', () => {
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
    buildStack(prisma);

    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: 'admin@fleet.local' },
    });
    adminUserId = admin.id;
  }, 180_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await container?.stop();
  });

  async function issueFreshRefresh(): Promise<string> {
    const session = await issuer.issue(adminUserId, DEMO);
    expect(session.refreshToken).toBeTruthy();
    return session.refreshToken;
  }

  it('dos refresh concurrentes del mismo token: a lo sumo un ganador; familia coherente', async () => {
    const token = await issueFreshRefresh();
    const oldHash = hashRefreshToken(token);

    const results = await Promise.allSettled([
      refreshUseCase.execute(token),
      refreshUseCase.execute(token),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled.length + rejected.length).toBe(2);
    expect(fulfilled.length).toBeLessThanOrEqual(1);
    expect(rejected.length).toBeGreaterThanOrEqual(1);

    for (const r of rejected) {
      expect(r.status).toBe('rejected');
      if (r.status === 'rejected') {
        expect(r.reason).toBeInstanceOf(AppError);
        expect((r.reason as AppError).statusCode).toBe(401);
      }
    }

    const old = await prisma.authRefreshSession.findUniqueOrThrow({
      where: { tokenHash: oldHash },
    });
    expect(old.revokedAt).not.toBeNull();

    const active = await prisma.authRefreshSession.count({
      where: { familyId: old.familyId, revokedAt: null },
    });

    if (fulfilled.length === 1) {
      // El perdedor disparó reuse → revokeFamily; familia sin filas activas.
      expect(active).toBe(0);
      const winner = (fulfilled[0] as PromiseFulfilledResult<{ refreshToken: string }>).value;
      await expect(refreshUseCase.execute(winner.refreshToken)).rejects.toBeInstanceOf(AppError);
    } else {
      // Ambos fallaron (p. ej. ambos vieron carrera); no debe quedar sesión usable del token viejo.
      expect(active).toBe(0);
    }
  });

  it('reutilizar un refresh ya rotado revoca la familia y no emite access', async () => {
    const token = await issueFreshRefresh();
    const first = await refreshUseCase.execute(token);
    expect(first.accessToken).toBeTruthy();

    await expect(refreshUseCase.execute(token)).rejects.toBeInstanceOf(AppError);

    const old = await prisma.authRefreshSession.findUniqueOrThrow({
      where: { tokenHash: hashRefreshToken(token) },
    });
    expect(old.revokedAt).not.toBeNull();
    const active = await prisma.authRefreshSession.count({
      where: { familyId: old.familyId, revokedAt: null },
    });
    expect(active).toBe(0);
  });

  it('si create falla tras claim, la TX hace rollback y no queda rotación parcial', async () => {
    const token = await issueFreshRefresh();
    const oldHash = hashRefreshToken(token);
    const before = await prisma.authRefreshSession.findUniqueOrThrow({
      where: { tokenHash: oldHash },
    });

    const originalTx = prisma.$transaction.bind(prisma);
    let failCreate = true;
    // Harness de prueba: no altera el algoritmo productivo; solo fuerza fallo de create.
    (prisma as { $transaction: typeof prisma.$transaction }).$transaction = ((
      arg: unknown,
      ...rest: unknown[]
    ) => {
      if (typeof arg !== 'function') {
        return (originalTx as (...a: unknown[]) => unknown)(arg, ...rest);
      }
      const fn = arg as (tx: unknown) => Promise<unknown>;
      return originalTx(async (tx) => {
        const proxied = new Proxy(tx as object, {
          get(target, prop, receiver) {
            if (prop === 'authRefreshSession') {
              const model = Reflect.get(target, prop, receiver) as Record<string, unknown>;
              return new Proxy(model, {
                get(modelTarget, modelProp, modelReceiver) {
                  if (modelProp === 'create' && failCreate) {
                    failCreate = false;
                    return async () => {
                      throw new Error('forced create failure (test harness)');
                    };
                  }
                  return Reflect.get(modelTarget, modelProp, modelReceiver);
                },
              });
            }
            return Reflect.get(target, prop, receiver);
          },
        });
        return fn(proxied);
      }) as ReturnType<typeof originalTx>;
    }) as typeof prisma.$transaction;

    try {
      await expect(refreshUseCase.execute(token)).rejects.toThrow(/forced create failure/);
    } finally {
      (prisma as { $transaction: typeof prisma.$transaction }).$transaction = originalTx;
    }

    const after = await prisma.authRefreshSession.findUniqueOrThrow({
      where: { tokenHash: oldHash },
    });
    expect(after.revokedAt).toBeNull();
    expect(after.replacedById).toBeNull();
    expect(after.id).toBe(before.id);

    const active = await prisma.authRefreshSession.count({
      where: { familyId: before.familyId, revokedAt: null },
    });
    expect(active).toBe(1);

    // El token original sigue siendo el vigente → refresh posterior OK.
    const recovered = await refreshUseCase.execute(token);
    expect(recovered.accessToken).toBeTruthy();
    expect(recovered.refreshToken).not.toBe(token);
  });

  it('cuando la rotación falla no se emite access utilizable', async () => {
    const token = await issueFreshRefresh();
    await refreshUseCase.execute(token);

    let thrown: unknown;
    try {
      await refreshUseCase.execute(token);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).code).toBe('UNAUTHORIZED');
  });
});
