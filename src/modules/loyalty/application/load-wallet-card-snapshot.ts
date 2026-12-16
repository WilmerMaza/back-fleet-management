/**
 * Carga snapshot de tarjeta + programa + diseño para emisión/sync Wallet.
 */
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import type { WalletCardSnapshot } from './ports/wallet-pass-issuer.port.js';

export async function loadWalletCardSnapshot(
  prisma: PrismaService,
  businessId: string,
  cardId: string,
): Promise<WalletCardSnapshot> {
  const card = await prisma.loyaltyCard.findFirst({
    where: { businessId, id: cardId },
    include: {
      business: { select: { name: true } },
      enrollment: {
        include: {
          program: {
            include: {
              passDesign: true,
              rewardDefinitions: {
                orderBy: { createdAt: 'asc' },
                take: 1,
              },
            },
          },
          customer: {
            select: {
              type: true,
              firstName: true,
              lastName: true,
              legalName: true,
              tradeName: true,
              documentNumber: true,
              nit: true,
            },
          },
        },
      },
    },
  });
  if (!card) {
    throw Errors.loyaltyCardNotFound();
  }
  if (card.status !== 'ACTIVE') {
    throw Errors.loyaltyInvalid('La tarjeta no está activa.');
  }

  const program = card.enrollment.program;
  const customer = card.enrollment.customer;
  const customerLabel =
    customer.type === 'COMPANY'
      ? customer.tradeName || customer.legalName || customer.nit || 'Cliente'
      : [customer.firstName, customer.lastName].filter(Boolean).join(' ') ||
        customer.documentNumber ||
        'Cliente';
  const rewardTitle = program.rewardDefinitions[0]?.title ?? null;
  const design = program.passDesign
    ? {
        backgroundColor: program.passDesign.backgroundColor,
        foregroundColor: program.passDesign.foregroundColor,
        labelColor: program.passDesign.labelColor,
        stampIcon: program.passDesign.stampIcon,
        logoUrl: program.passDesign.logoUrl,
        headerText: program.passDesign.headerText,
        secondaryText: program.passDesign.secondaryText,
        organizationName: program.passDesign.organizationName,
      }
    : null;

  return {
    businessId: card.businessId,
    businessName: card.business.name,
    cardId: card.id,
    programId: card.programId,
    programName: program.name,
    customerLabel,
    visitsInCycle: card.visitsInCycle,
    visitsRequired: program.visitsRequired,
    visitsNeeded: Math.max(0, program.visitsRequired - card.visitsInCycle),
    currentCycle: card.currentCycle,
    totalVisits: card.totalVisits,
    rewardTitle,
    design,
  };
}
