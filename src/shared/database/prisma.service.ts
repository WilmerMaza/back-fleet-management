/**
 * Cliente Prisma del monolito.
 *
 * En Vercel, `$connect` sin timeout deja `app.init` colgado → 503 genérico.
 * Aquí forzamos `connect_timeout` / pool size en Fluid Compute y
 * acotamos `$connect` para fallar con mensaje claro en /health.
 */
import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/** Local ~7s; en Vercel con la request viva puede necesitar más margen. */
const CONNECT_TIMEOUT_MS = 40_000;

/**
 * Fluid Compute reutiliza el mismo isolate entre requests concurrentes.
 * `connection_limit=1` provoca P2024 (pool timeout) en AuthGuard + mutaciones
 * largas (p. ej. POST /admin/businesses). Vercel recomienda evitar max=1.
 * Docs: https://vercel.com/kb/guide/connection-pooling-with-functions
 *
 * Preferir pooled (`DATABASE_URL_POOLED` → pooled.db.prisma.io).
 */
const VERCEL_CONNECTION_LIMIT = 5;
const VERCEL_POOL_TIMEOUT_S = 20;

/**
 * Resuelve la URL de Postgres con parámetros seguros para Vercel Fluid.
 * Exportada para tests unitarios del pool sizing.
 */
export function resolveDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const raw =
    env.DATABASE_URL_POOLED?.trim() || env.DATABASE_URL?.trim() || undefined;
  if (!raw) {
    return undefined;
  }

  const extras: string[] = [];
  if (!/[?&]connect_timeout=/.test(raw)) {
    extras.push('connect_timeout=40');
  }
  if (env.VERCEL) {
    if (!/[?&]connection_limit=/.test(raw)) {
      extras.push(`connection_limit=${VERCEL_CONNECTION_LIMIT}`);
    }
    if (!/[?&]pool_timeout=/.test(raw)) {
      extras.push(`pool_timeout=${VERCEL_POOL_TIMEOUT_S}`);
    }
  }
  if (extras.length === 0) {
    return raw;
  }
  const sep = raw.includes('?') ? '&' : '?';
  return `${raw}${sep}${extras.join('&')}`;
}

function databaseHost(url: string | undefined): string {
  if (!url) {
    return '(none)';
  }
  try {
    return new URL(url.replace(/^postgres(ql)?:/i, 'http:')).host;
  } catch {
    return '(url-inválida)';
  }
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      datasources: {
        db: {
          url: resolveDatabaseUrl(),
        },
      },
    });
  }

  async onModuleInit(): Promise<void> {
    const url = resolveDatabaseUrl();
    console.log(
      JSON.stringify({
        level: 'info',
        message: 'prisma:connecting',
        timestamp: new Date().toISOString(),
        context: 'PrismaService',
        databaseHost: databaseHost(url),
        pooledEnvSet: Boolean(process.env.DATABASE_URL_POOLED?.trim()),
        vercel: Boolean(process.env.VERCEL),
        connectionLimitHint: process.env.VERCEL ? VERCEL_CONNECTION_LIMIT : 'default',
      }),
    );
    try {
      await Promise.race([
        this.$connect(),
        new Promise<never>((_, reject) => {
          setTimeout(() => {
            reject(
              new Error(
                `Prisma $connect timeout after ${CONNECT_TIMEOUT_MS}ms (host=${databaseHost(url)})`,
              ),
            );
          }, CONNECT_TIMEOUT_MS);
        }),
      ]);
      console.log(
        JSON.stringify({
          level: 'info',
          message: 'prisma:connected',
          timestamp: new Date().toISOString(),
          context: 'PrismaService',
          databaseHost: databaseHost(url),
        }),
      );
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      console.error(
        JSON.stringify({
          level: 'error',
          message: 'prisma:connect_failed',
          timestamp: new Date().toISOString(),
          context: 'PrismaService',
          errorName: error.name,
          errorMessage: error.message,
          errorStack: error.stack,
          databaseHost: databaseHost(url),
        }),
      );
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
