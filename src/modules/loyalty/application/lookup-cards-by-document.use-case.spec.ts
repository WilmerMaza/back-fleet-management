import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../../shared/common/app-error.js';
import { LookupLoyaltyCardsByDocumentUseCase } from './lookup-cards-by-document.use-case.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

function useCaseWith(findCardsByCustomerDocument: LoyaltyRepositoryPort['findCardsByCustomerDocument']) {
  return new LookupLoyaltyCardsByDocumentUseCase({
    findCardsByCustomerDocument,
  } as unknown as LoyaltyRepositoryPort);
}

describe('LookupLoyaltyCardsByDocumentUseCase', () => {
  it('busca con el documento normalizado (igual que el QR del pase)', async () => {
    const find = vi.fn().mockResolvedValue([]);
    await useCaseWith(find).execute('biz-1', ' 1.234.567-890 ');
    expect(find).toHaveBeenCalledWith('biz-1', '1234567890');
  });

  it('rechaza un documento sin letras ni dígitos sin consultar la base', async () => {
    const find = vi.fn();
    await expect(useCaseWith(find).execute('biz-1', ' .- ')).rejects.toBeInstanceOf(AppError);
    expect(find).not.toHaveBeenCalled();
  });
});
