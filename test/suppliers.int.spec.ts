/**
 * Integración: catálogo de proveedores y tenancy.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/shared/database/prisma.service.js';

let container: StartedPostgreSqlContainer;
let app: INestApplication;
let prisma: PrismaService;

const DEMO = '11111111-1111-4111-8111-111111111111';
const NORTE = '22222222-2222-4222-8222-222222222222';

async function login(email: string) {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password: 'demo123' });
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`login ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res;
}

function auth(token: string, businessId: string) {
  return { Authorization: `Bearer ${token}`, 'X-Business-Id': businessId };
}

describe('Proveedores (Postgres)', () => {
  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine').start();
    process.env.DATABASE_URL = container.getConnectionUri();
    process.env.JWT_SECRET = 'vitest-jwt-secret-konti-h04-tests-32b';
    const backendRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
    execSync('npx prisma migrate deploy && npx tsx prisma/seed.ts', {
      cwd: backendRoot,
      env: process.env,
      stdio: 'inherit',
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await container?.stop();
  });

  it('CRUD + unicidad de nombre/NIT + aislamiento de tenant', async () => {
    const admin = await login('admin@fleet.local');

    const created = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/suppliers`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({
        name: '  Repuestos  Andinos  ',
        nit: '900555666',
        contactName: 'Laura',
        email: 'laura@andinos.test',
      })
      .expect(201);

    expect(created.body.name).toBe('Repuestos Andinos');
    expect(created.body.nit).toBe('900555666');
    expect(created.body.isActive).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/suppliers`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ name: 'repuestos andinos' })
      .expect(409);

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/suppliers`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ name: 'Otro', nit: '900555666' })
      .expect(409);

    const listed = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/suppliers?search=Andinos`)
      .set(auth(admin.body.accessToken, DEMO))
      .expect(200);
    expect(listed.body.data.some((s: { id: string }) => s.id === created.body.id)).toBe(true);

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/suppliers/${created.body.id}/status`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ isActive: false })
      .expect(201);

    const activeOnly = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/suppliers?activeOnly=true`)
      .set(auth(admin.body.accessToken, DEMO))
      .expect(200);
    expect(activeOnly.body.data.every((s: { isActive: boolean }) => s.isActive)).toBe(true);

    const norte = await login('admin@norte.local');
    const norteList = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${NORTE}/suppliers`)
      .set(auth(norte.body.accessToken, NORTE))
      .expect(200);
    expect(norteList.body.data.some((s: { id: string }) => s.id === created.body.id)).toBe(false);

    expect(await prisma.supplier.count({ where: { businessId: DEMO, id: created.body.id } })).toBe(
      1,
    );
  });
});
