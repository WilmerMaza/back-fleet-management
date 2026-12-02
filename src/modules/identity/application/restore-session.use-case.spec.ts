/**
 * Unitarios A3 restore: sin rotación; rechaza sesión inválida.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../../../shared/common/app-error.js';
import { RestoreSessionUseCase } from './restore-session.use-case.js';

const FAMILY = 'fam-1';
const USER = 'user-1';
const BIZ = 'biz-1';
const SID = 'sid-1';
const TOKEN = 'refresh.jwt.token';

describe('RestoreSessionUseCase', () => {
  const prisma = {
    authRefreshSession: { findUnique: vi.fn() },
    businessRegistrationRequest: { findFirst: vi.fn() },
    userBusinessMembership: { findUnique: vi.fn() },
  };
  const jwt = { verify: vi.fn() };
  const sessions = {
    issueAccessOnly: vi.fn(),
    composeOnboardingResponse: vi.fn(),
  };

  let useCase: RestoreSessionUseCase;

  beforeEach(() => {
    vi.clearAllMocks();
    useCase = new RestoreSessionUseCase(prisma as never, jwt as never, sessions as never);
    jwt.verify.mockReturnValue({
      sub: USER,
      type: 'refresh',
      familyId: FAMILY,
      activeBusinessId: BIZ,
      sid: SID,
    });
  });

  it('emite access con el mismo refresh (sin rotar)', async () => {
    prisma.authRefreshSession.findUnique.mockResolvedValue({
      id: SID,
      userId: USER,
      familyId: FAMILY,
      activeBusinessId: BIZ,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    sessions.issueAccessOnly.mockResolvedValue({
      accessToken: 'access',
      refreshToken: TOKEN,
    });

    const result = await useCase.execute(TOKEN);

    expect(result.refreshToken).toBe(TOKEN);
    expect(sessions.issueAccessOnly).toHaveBeenCalledWith(USER, BIZ, TOKEN, FAMILY, SID);
    expect(prisma.authRefreshSession.findUnique).toHaveBeenCalledTimes(1);
  });

  it('rechaza refresh revocado sin emitir access', async () => {
    prisma.authRefreshSession.findUnique.mockResolvedValue({
      id: SID,
      userId: USER,
      familyId: FAMILY,
      activeBusinessId: BIZ,
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(useCase.execute(TOKEN)).rejects.toBeInstanceOf(AppError);
    expect(sessions.issueAccessOnly).not.toHaveBeenCalled();
  });

  it('rechaza refresh ausente o expirado', async () => {
    prisma.authRefreshSession.findUnique.mockResolvedValue(null);
    await expect(useCase.execute(TOKEN)).rejects.toBeInstanceOf(AppError);

    prisma.authRefreshSession.findUnique.mockResolvedValue({
      id: SID,
      userId: USER,
      familyId: FAMILY,
      activeBusinessId: BIZ,
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1_000),
    });
    await expect(useCase.execute(TOKEN)).rejects.toBeInstanceOf(AppError);
    expect(sessions.issueAccessOnly).not.toHaveBeenCalled();
  });
});
