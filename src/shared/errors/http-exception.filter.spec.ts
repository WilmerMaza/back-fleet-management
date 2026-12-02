/**
 * Unitarios del mapeo de errores de infraestructura DB → 503.
 */
import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../common/app-error.js';
import { AppLogger } from '../logging/app-logger.js';
import {
  HttpExceptionFilter,
  isPrismaTransactionStartTimeout,
} from './http-exception.filter.js';

function mockHost() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('isPrismaTransactionStartTimeout', () => {
  it('detecta el mensaje canónico de timeout de TX', () => {
    expect(
      isPrismaTransactionStartTimeout(
        new Error('Transaction API error: Unable to start a transaction in the given time.'),
      ),
    ).toBe(true);
  });

  it('no marca errores Prisma genéricos ni mensajes ajenos', () => {
    expect(isPrismaTransactionStartTimeout(new Error('P2024 timed out fetching'))).toBe(false);
    expect(
      isPrismaTransactionStartTimeout(
        new Prisma.PrismaClientKnownRequestError('Unique constraint', {
          code: 'P2002',
          clientVersion: '6.0.0',
        }),
      ),
    ).toBe(false);
    expect(isPrismaTransactionStartTimeout('string')).toBe(false);
  });
});

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let logger: { error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    logger = { error: vi.fn() };
    filter = new HttpExceptionFilter(logger as unknown as AppLogger);
  });

  it('mapea P2024 a 503 DB_POOL_EXHAUSTED sin details internos', () => {
    const { host, status, json } = mockHost();
    const err = new Prisma.PrismaClientKnownRequestError('Timed out fetching a new connection', {
      code: 'P2024',
      clientVersion: '6.0.0',
    });
    filter.catch(err, host);
    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        code: 'DB_POOL_EXHAUSTED',
        details: {},
      }),
    );
  });

  it('mapea timeout de inicio de TX a 503 DB_UNAVAILABLE', () => {
    const { host, status, json } = mockHost();
    filter.catch(
      new Error('Transaction API error: Unable to start a transaction in the given time.'),
      host,
    );
    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 503,
        code: 'DB_UNAVAILABLE',
        details: {},
      }),
    );
  });

  it('no convierte P2002 u otros Prisma conocidos en 503', () => {
    const { host, status, json } = mockHost();
    filter.catch(
      new Prisma.PrismaClientKnownRequestError('Unique', {
        code: 'P2002',
        clientVersion: '6.0.0',
      }),
      host,
    );
    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'INTERNAL_ERROR', message: 'Error interno.' }),
    );
  });

  it('preserva AppError y HttpException', () => {
    const { host, status, json } = mockHost();
    filter.catch(new AppError('UNAUTHORIZED', 'No', 401), host);
    expect(status).toHaveBeenCalledWith(401);

    const h2 = mockHost();
    filter.catch(new HttpException('Nope', 403), h2.host);
    expect(h2.status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalled();
  });
});
