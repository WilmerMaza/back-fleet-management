/**
 * Carga snapshot de tarjeta + programa + diseño para emisión/sync Wallet.
 */
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { KONTI_ACCENT_COLOR, KONTI_PRIMARY_COLOR } from '../../branding/domain/brand-colors.js';
import type { WalletCardSnapshot } from './ports/wallet-pass-issuer.port.js';

export async function loadWalletCardSnapshot(
  prisma: PrismaService,
  businessId: string,
  cardId: string,
): Promise<WalletCardSnapshot> {
  const card = await prisma.loyaltyCard.findFirst({
    where: { businessId, id: cardId },
    include: {
      business: { select: { name: true, branding: true } },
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
  const branding = card.business.branding;
  const businessName = branding?.displayName || card.business.name;
  const brandLogo = branding?.symbolUrl || branding?.logoUrl || null;
  const design =
    program.passDesign || branding
      ? {
          backgroundColor: program.passDesign?.backgroundColor ?? branding?.primaryColor ?? KONTI_PRIMARY_COLOR,
          foregroundColor: program.passDesign?.foregroundColor ?? '#FFFFFF',
          labelColor: program.passDesign?.labelColor ?? branding?.accentColor ?? KONTI_ACCENT_COLOR,
          stampIcon: program.passDesign?.stampIcon ?? 'check',
          logoUrl: program.passDesign?.logoUrl ?? brandLogo,
          stripUrl: program.passDesign?.stripUrl ?? null,
          headerText: program.passDesign?.headerText ?? null,
          secondaryText: program.passDesign?.secondaryText ?? null,
          organizationName: program.passDesign?.organizationName ?? businessName,
        }
      : null;

  return {
    businessId: card.businessId,
    businessName,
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
