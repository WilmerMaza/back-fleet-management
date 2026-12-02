/**
 * Unitarios de rotación: jwt.signAsync fuera de la TX; claim+create atómicos.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../../../shared/common/app-error.js';
import { RefreshSessionUseCase } from './refresh-session.use-case.js';

vi.mock('./revoke-session-family.js', () => ({
  revokeFamily: vi.fn().mockResolvedValue(undefined),
}));

const FAMILY = 'fam-1';
const USER = 'user-1';
const BIZ = 'biz-1';
const OLD_SID = 'sid-old';
const TOKEN = 'refresh.jwt.token';

describe('RefreshSessionUseCase (JWT fuera de TX)', () => {
  const prisma = {
    authRefreshSession: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
    businessRegistrationRequest: { findFirst: vi.fn() },
    userBusinessMembership: { findUnique: vi.fn() },
  };
  const jwt = {
    verify: vi.fn(),
    signAsync: vi.fn(),
  };
  const sessions = {
    issueAccessOnly: vi.fn(),
    composeOnboardingResponse: vi.fn(),
  };
  const accessSessions = {
    invalidateFamily: vi.fn(),
  };

  let useCase: RefreshSessionUseCase;
  const callOrder: string[] = [];

  beforeEach(() => {
    callOrder.length = 0;
    vi.clearAllMocks();
    useCase = new RefreshSessionUseCase(
      prisma as never,
      jwt as never,
      sessions as never,
      accessSessions as never,
    );

    jwt.verify.mockReturnValue({
      sub: USER,
      type: 'refresh',
      familyId: FAMILY,
      activeBusinessId: BIZ,
      sid: OLD_SID,
    });

    const preview = {
      id: OLD_SID,
      userId: USER,
      familyId: FAMILY,
      activeBusinessId: BIZ,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      tokenHash: 'hash-old',
    };
    prisma.authRefreshSession.findUnique.mockResolvedValue(preview);

    jwt.signAsync.mockImplementation(async () => {
      callOrder.push('signAsync');
      return 'next.refresh.jwt';
    });

    prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      callOrder.push('transaction:start');
      const tx = {
        authRefreshSession: {
          findUnique: vi.fn().mockResolvedValue(preview),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          create: vi.fn().mockResolvedValue({}),
          update: vi.fn(),
        },
      };
      const result = await fn(tx);
      callOrder.push('transaction:end');
      return result;
    });

    sessions.issueAccessOnly.mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'next.refresh.jwt',
    });
  });

  it('firma el nuevo refresh antes de abrir la transacción', async () => {
    await useCase.execute(TOKEN);

    expect(callOrder.indexOf('signAsync')).toBeGreaterThanOrEqual(0);
    expect(callOrder.indexOf('transaction:start')).toBeGreaterThan(callOrder.indexOf('signAsync'));
    expect(jwt.signAsync).toHaveBeenCalledTimes(1);
    expect(sessions.issueAccessOnly).toHaveBeenCalled();
  });

  it('si el claim pierde la carrera, no emite sesión y invalida familia', async () => {
    const preview = {
      id: OLD_SID,
      userId: USER,
      familyId: FAMILY,
      activeBusinessId: BIZ,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    };
    prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        authRefreshSession: {
          findUnique: vi.fn().mockResolvedValue(preview),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          create: vi.fn(),
        },
      };
      return fn(tx);
    });

    await expect(useCase.execute(TOKEN)).rejects.toBeInstanceOf(AppError);
    expect(sessions.issueAccessOnly).not.toHaveBeenCalled();
    expect(accessSessions.invalidateFamily).toHaveBeenCalledWith(FAMILY);
  });

  it('refresh ausente en BD → unauthorized sin firmar ni rotar', async () => {
    prisma.authRefreshSession.findUnique.mockResolvedValue(null);
    await expect(useCase.execute(TOKEN)).rejects.toBeInstanceOf(AppError);
    expect(jwt.signAsync).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
