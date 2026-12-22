/**
 * Busca, por cédula o NIT, al cliente y sus tarjetas activas para la cabina.
 *
 * Es la misma entrada si el operador escanea el QR del pase o escribe el
 * documento: ambos se normalizan igual antes de consultar. Un documento vacío
 * tras normalizar es un error de entrada, no "sin resultados".
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { normalizeCustomerDocument } from '../domain/card-scan-code.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type {
  LoyaltyCardLookupRecord,
  LoyaltyRepositoryPort,
} from './ports/loyalty.repository.port.js';

@Injectable()
export class LookupLoyaltyCardsByDocumentUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  async execute(businessId: string, rawDocument: string): Promise<LoyaltyCardLookupRecord[]> {
    const document = normalizeCustomerDocument(rawDocument);
    if (!document) {
      throw Errors.loyaltyInvalid('Escribe una cédula o NIT válido.');
    }
    return this.repo.findCardsByCustomerDocument(businessId, document);
  }
}
