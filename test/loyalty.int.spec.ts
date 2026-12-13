/**
 * Integración: fidelización (programas, afiliación, visitas, recompensas, tenancy).
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import express from 'express';
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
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
const JUAN = '33333333-3333-4333-8333-000000000001';

async function login(email: string, businessId?: string) {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password: 'demo123', businessId });
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`login ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res;
}

function auth(token: string, businessId: string) {
  return { Authorization: `Bearer ${token}`, 'X-Business-Id': businessId };
}

async function createActiveProgram(
  token: string,
  businessId: string,
  overrides?: Partial<{
    name: string;
    visitsRequired: number;
    rewardTitle: string;
    repeatable: boolean;
  }>,
) {
  const created = await request(app.getHttpServer())
    .post(`/api/v1/businesses/${businessId}/loyalty/programs`)
    .set(auth(token, businessId))
    .send({
      name: overrides?.name ?? `Prog ${randomUUID().slice(0, 8)}`,
      visitsRequired: overrides?.visitsRequired ?? 3,
      rewardTitle: overrides?.rewardTitle ?? 'Servicio gratis',
      repeatable: overrides?.repeatable ?? true,
      description: 'Campaña test',
    })
    .expect(201);

  await request(app.getHttpServer())
    .post(`/api/v1/businesses/${businessId}/loyalty/programs/${created.body.id}/status`)
    .set(auth(token, businessId))
    .send({ status: 'ACTIVE' })
    .expect(201);

  return created.body as { id: string; visitsRequired: number; name: string };
}

describe('Fidelización (Postgres)', () => {
  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine').start();
    process.env.DATABASE_URL = container.getConnectionUri();
    process.env.JWT_SECRET = 'vitest-jwt-secret-konti-h04-tests-32b';
    process.env.EMAIL_PROVIDER = 'dev';
    const backendRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
    execSync('npx prisma migrate deploy && npx tsx prisma/seed.ts', {
      cwd: backendRoot,
      env: process.env,
      stdio: 'inherit',
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    // Express 4.22+ lanza al leer `app.router`; Nest Testing usa el 1.er arg como options si no es adapter.
    app = moduleRef.createNestApplication({ bodyParser: false });
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    const { HttpExceptionFilter } = await import('../src/shared/errors/http-exception.filter.js');
    const { AppLogger } = await import('../src/shared/logging/app-logger.js');
    app.useGlobalFilters(new HttpExceptionFilter(app.get(AppLogger)));
    await app.init();
    prisma = app.get(PrismaService);
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    await container?.stop();
  });

  it('crea programa, diseño, activa y lista solo en su tenant', async () => {
    const admin = await login('admin@fleet.local');
    const program = await createActiveProgram(admin.body.accessToken, DEMO, {
      name: 'Aceite x5',
      visitsRequired: 5,
    });

    const design = await request(app.getHttpServer())
      .put(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}/pass-design`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({
        backgroundColor: '#0F5B5B',
        foregroundColor: '#FFFFFF',
        labelColor: '#19C3B1',
        headerText: 'KONTI Club',
      })
      .expect(200);
    expect(design.body.headerText).toBe('KONTI Club');

    const listed = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/loyalty/programs?status=ACTIVE`)
      .set(auth(admin.body.accessToken, DEMO))
      .expect(200);
    expect(listed.body.data.some((p: { id: string }) => p.id === program.id)).toBe(true);

    const norte = await login('admin@norte.local');
    const norteList = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${NORTE}/loyalty/programs`)
      .set(auth(norte.body.accessToken, NORTE))
      .expect(200);
    expect(norteList.body.data.some((p: { id: string }) => p.id === program.id)).toBe(false);

    await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}`)
      .set(auth(norte.body.accessToken, NORTE))
      .expect(403);
  });

  it('afilia cliente existente sin sumar visita; evita duplicado; bloquea cliente de otro tenant', async () => {
    const admin = await login('admin@fleet.local');
    const program = await createActiveProgram(admin.body.accessToken, DEMO, {
      name: 'Afiliación',
      visitsRequired: 3,
    });

    const enrolled = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: JUAN, source: 'CABIN' })
      .expect(201);

    expect(enrolled.body.cardId).toBeTruthy();
    expect(enrolled.body.customerId).toBe(JUAN);

    const card = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/loyalty/cards/${enrolled.body.cardId}`)
      .set(auth(admin.body.accessToken, DEMO))
      .expect(200);
    expect(card.body.totalVisits).toBe(0);
    expect(card.body.visitsInCycle).toBe(0);

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: JUAN })
      .expect(409);

    const foreignCustomer = await prisma.customer.create({
      data: {
        id: randomUUID(),
        businessId: NORTE,
        type: 'PERSON',
        status: 'ACTIVE',
        documentType: 'CC',
        documentNumber: `N${Date.now()}`,
        firstName: 'Otro',
        lastName: 'Tenant',
      },
    });

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: foreignCustomer.id })
      .expect(404);
  });

  it('registra visitas, completa ciclo, emite recompensa una sola vez e idempotencia', async () => {
    const admin = await login('admin@fleet.local');
    const program = await createActiveProgram(admin.body.accessToken, DEMO, {
      name: 'Ciclo 3',
      visitsRequired: 3,
    });
    const enrolled = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: JUAN })
      .expect(201);
    const cardId = enrolled.body.cardId as string;

    const v1 = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/visits`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ idempotencyKey: `k-${cardId}-1` })
      .expect(201);
    expect(v1.body.card.visitsInCycle).toBe(1);
    expect(v1.body.reward).toBeNull();
    expect(v1.body.replayed).toBe(false);

    const replay = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/visits`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ idempotencyKey: `k-${cardId}-1` })
      .expect(201);
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.visit.id).toBe(v1.body.visit.id);

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/visits`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ idempotencyKey: `k-${cardId}-2` })
      .expect(201);

    const v3 = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/visits`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ idempotencyKey: `k-${cardId}-3` })
      .expect(201);
    expect(v3.body.reward).toBeTruthy();
    expect(v3.body.reward.status).toBe('AVAILABLE');
    expect(v3.body.card.currentCycle).toBe(2);
    expect(v3.body.card.visitsInCycle).toBe(0);
    expect(v3.body.card.totalVisits).toBe(3);

    const rewards = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/rewards`)
      .set(auth(admin.body.accessToken, DEMO))
      .expect(200);
    expect(rewards.body.data).toHaveLength(1);

    const rewardCount = await prisma.loyaltyReward.count({
      where: { businessId: DEMO, cardId, cycle: 1 },
    });
    expect(rewardCount).toBe(1);
  });

  it('soporta visitas concurrentes sin duplicar visitNumber ni recompensa', async () => {
    const admin = await login('admin@fleet.local');
    const program = await createActiveProgram(admin.body.accessToken, DEMO, {
      name: 'Concurrente',
      visitsRequired: 5,
    });
    // Cliente distinto para no chocar con afiliaciones previas del mismo programa
    const customer = await prisma.customer.create({
      data: {
        id: randomUUID(),
        businessId: DEMO,
        type: 'PERSON',
        status: 'ACTIVE',
        documentType: 'CC',
        documentNumber: `C${Date.now()}`,
        firstName: 'Concu',
        lastName: 'Test',
      },
    });
    const enrolled = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: customer.id })
      .expect(201);
    const cardId = enrolled.body.cardId as string;

    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        request(app.getHttpServer())
          .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/visits`)
          .set(auth(admin.body.accessToken, DEMO))
          .send({ idempotencyKey: `conc-${cardId}-${n}` }),
      ),
    );

    expect(results.every((r) => r.status === 201)).toBe(true);
    const visitNumbers = results
      .map((r) => r.body.visit.visitNumber as number)
      .sort((a, b) => a - b);
    // Con FOR UPDATE, los números de visita del ciclo deben ser 1..5 sin choque unique
    const activeVisits = await prisma.loyaltyVisit.findMany({
      where: { businessId: DEMO, cardId, status: 'ACTIVE' },
      orderBy: [{ cycle: 'asc' }, { visitNumber: 'asc' }],
    });
    expect(activeVisits).toHaveLength(5);
    const pairs = activeVisits.map((v) => `${v.cycle}:${v.visitNumber}`);
    expect(new Set(pairs).size).toBe(5);

    const rewards = await prisma.loyaltyReward.findMany({
      where: { businessId: DEMO, cardId },
    });
    expect(rewards).toHaveLength(1);
    expect(rewards[0].status).toBe('AVAILABLE');

    void visitNumbers;
  });

  it('anula visita, recalcula progreso y bloquea anulación si la recompensa ya fue redimida', async () => {
    const admin = await login('admin@fleet.local');
    const program = await createActiveProgram(admin.body.accessToken, DEMO, {
      name: 'Anulación',
      visitsRequired: 2,
    });
    const customer = await prisma.customer.create({
      data: {
        id: randomUUID(),
        businessId: DEMO,
        type: 'PERSON',
        status: 'ACTIVE',
        documentType: 'CC',
        documentNumber: `V${Date.now()}`,
        firstName: 'Void',
        lastName: 'Case',
      },
    });
    const enrolled = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: customer.id })
      .expect(201);
    const cardId = enrolled.body.cardId as string;

    const first = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/visits`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ idempotencyKey: `void-${cardId}-1` })
      .expect(201);

    const completed = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/visits`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ idempotencyKey: `void-${cardId}-2` })
      .expect(201);
    expect(completed.body.reward).toBeTruthy();

    const voidedBeforeRedeem = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/visits/${first.body.visit.id}/void`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ reason: 'Error de captura' })
      .expect(201);
    expect(voidedBeforeRedeem.body.visit.status).toBe('VOIDED');
    expect(voidedBeforeRedeem.body.card.totalVisits).toBe(1);

    // Nuevo ciclo limpio: completar de nuevo y redimir
    const cardAfter = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}`)
      .set(auth(admin.body.accessToken, DEMO))
      .expect(200);

    // Tras anular la visita 1 del ciclo 1 con reward cancelado, queda 1 visita ACTIVE (la #2 del ciclo 1)
    expect(cardAfter.body.totalVisits).toBe(1);

    const vAgain = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${cardId}/visits`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ idempotencyKey: `void-${cardId}-3` })
      .expect(201);
    expect(vAgain.body.reward).toBeTruthy();

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/rewards/${vAgain.body.reward.id}/redeem`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ notes: 'Canjeado en taller' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/visits/${vAgain.body.visit.id}/void`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ reason: 'Intentar revertir redimida' })
      .expect(409);
  });

  it('permite varios programas ACTIVE y afiliar el mismo cliente a ambos', async () => {
    const admin = await login('admin@fleet.local');
    const a = await createActiveProgram(admin.body.accessToken, DEMO, {
      name: 'Prog A',
      visitsRequired: 4,
    });
    const b = await createActiveProgram(admin.body.accessToken, DEMO, {
      name: 'Prog B',
      visitsRequired: 6,
    });
    const customer = await prisma.customer.create({
      data: {
        id: randomUUID(),
        businessId: DEMO,
        type: 'PERSON',
        status: 'ACTIVE',
        documentType: 'CC',
        documentNumber: `M${Date.now()}`,
        firstName: 'Multi',
        lastName: 'Prog',
      },
    });

    const e1 = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${a.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: customer.id })
      .expect(201);
    const e2 = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${b.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: customer.id })
      .expect(201);
    expect(e1.body.cardId).not.toBe(e2.body.cardId);

    const list = await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/loyalty/customers/${customer.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .expect(200);
    expect(list.body.data).toHaveLength(2);
  });

  it('QR Add-to-Wallet genera PNG desde installUrl; emisión Wallet sin credenciales → 503', async () => {
    const admin = await login('admin@fleet.local');
    const program = await createActiveProgram(admin.body.accessToken, DEMO, {
      name: 'Wallet QR',
      visitsRequired: 5,
    });
    const customer = await prisma.customer.create({
      data: {
        id: randomUUID(),
        businessId: DEMO,
        type: 'PERSON',
        status: 'ACTIVE',
        documentType: 'CC',
        documentNumber: `W${Date.now()}`,
        firstName: 'Wallet',
        lastName: 'User',
      },
    });
    const enrolled = await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs/${program.id}/enrollments`)
      .set(auth(admin.body.accessToken, DEMO))
      .send({ customerId: customer.id })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/cards/${enrolled.body.cardId}/wallet/apple`)
      .set(auth(admin.body.accessToken, DEMO))
      .expect(503);

    const passId = randomUUID();
    await prisma.walletPass.create({
      data: {
        id: passId,
        businessId: DEMO,
        cardId: enrolled.body.cardId,
        provider: 'APPLE',
        serialNumber: `apple-${passId}`,
        authenticationTokenHash: 'hash-test',
        installUrl: 'https://example.com/passes/install/demo',
        syncStatus: 'SYNCED',
      },
    });

    const qr = await request(app.getHttpServer())
      .get(
        `/api/v1/businesses/${DEMO}/loyalty/wallet-passes/${passId}/add-to-wallet-qr?format=png`,
      )
      .set(auth(admin.body.accessToken, DEMO))
      .expect(200);
    expect(qr.headers['content-type']).toContain('image/png');
    expect(qr.body.length).toBeGreaterThan(100);

    const norte = await login('admin@norte.local');
    await request(app.getHttpServer())
      .get(`/api/v1/businesses/${DEMO}/loyalty/wallet-passes/${passId}`)
      .set(auth(norte.body.accessToken, NORTE))
      .expect(403);
  });

  it('inventario no tiene permiso loyalty.write', async () => {
    const inventory = await login('inventario@fleet.local', DEMO);
    await request(app.getHttpServer())
      .post(`/api/v1/businesses/${DEMO}/loyalty/programs`)
      .set(auth(inventory.body.accessToken, DEMO))
      .send({
        name: 'No debe',
        visitsRequired: 3,
        rewardTitle: 'X',
      })
      .expect(403);
  });
});
