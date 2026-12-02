/**
 * Filtro global: AppError / HttpException → JSON de contrato; resto → 500.
 *
 * Errores de infraestructura DB identificados de forma fiable → 503
 * (P2024 pool; timeout al abrir TX interactiva). Sin filtrar detalles Prisma.
 */
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import { AppError } from '../common/app-error.js';
import { AppLogger } from '../logging/app-logger.js';

const TX_START_TIMEOUT_SNIPPET = 'Unable to start a transaction in the given time';

function isPrismaPoolTimeout(exception: unknown): boolean {
  return (
    exception instanceof Prisma.PrismaClientKnownRequestError && exception.code === 'P2024'
  );
}

/** Timeout al adquirir/abrir TX interactiva (visto en logs de refresh/logout). */
export function isPrismaTransactionStartTimeout(exception: unknown): boolean {
  if (!(exception instanceof Error)) {
    return false;
  }
  return exception.message.includes(TX_START_TIMEOUT_SNIPPET);
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof AppError) {
      res.status(exception.statusCode).json({
        statusCode: exception.statusCode,
        code: exception.code,
        message: exception.message,
        details: exception.details ?? {},
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const message =
        typeof body === 'string' ? body : (body as { message?: string | string[] }).message;
      res.status(status).json({
        statusCode: status,
        code: status === 400 ? 'VALIDATION_ERROR' : 'HTTP_ERROR',
        message: Array.isArray(message) ? message.join(', ') : (message ?? exception.message),
        details: typeof body === 'object' ? body : {},
      });
      return;
    }

    if (isPrismaPoolTimeout(exception)) {
      this.logger.error('Pool Prisma agotado (P2024)', exception as Error);
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: 503,
        code: 'DB_POOL_EXHAUSTED',
        message: 'Servicio temporalmente saturado. Reintenta en unos segundos.',
        details: {},
      });
      return;
    }

    if (isPrismaTransactionStartTimeout(exception)) {
      this.logger.error('Timeout al iniciar transacción Prisma', exception as Error);
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: 503,
        code: 'DB_UNAVAILABLE',
        message: 'Servicio temporalmente saturado. Reintenta en unos segundos.',
        details: {},
      });
      return;
    }

    this.logger.error('Error no controlado', exception instanceof Error ? exception : undefined);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Error interno.',
      details: {},
    });
  }
}
