/**
 * Carga la instantánea de tarjeta + programa + diseño para emisión/sync Wallet.
 *
 * El diseño sale de la versión **publicada**: guardar un borrador nunca
 * cambia lo que ven las tarjetas emitidas. Solo si el programa nunca se
 * publicó se usa el borrador (la emisión publica antes de llegar aquí).
 * Logo e isotipo vienen siempre de la marca del negocio; sin marca no hay
 * logo (nunca el de KONTI en otro tenant). El QR del pase lleva la cédula /
 * NIT del cliente para que la cabina lo escanee.
 */
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { KONTI_ACCENT_COLOR, KONTI_PRIMARY_COLOR } from '../../branding/domain/brand-colors.js';
import { customerScanCode } from '../domain/card-scan-code.js';
import {
  normalizeStampIcon,
  parsePassDesignSnapshot,
  type PassDesignSnapshot,
} from '../domain/pass-design.js';
import type { WalletCardDesign, WalletCardSnapshot } from './ports/wallet-pass-issuer.port.js';

type DesignRow = {
  backgroundColor: string;
  foregroundColor: string;
  labelColor: string;
  stampColor: string | null;
  stampPendingColor: string | null;
  stampIcon: string;
  logoUrl: string | null;
  stripUrl: string | null;
  headerText: string | null;
  secondaryText: string | null;
  organizationName: string | null;
  revision: number;
  publishedRevision: number | null;
  publishedSnapshot: unknown;
};

type BrandingRow = {
  displayName: string | null;
  primaryColor: string;
  accentColor: string;
  logoUrl: string | null;
  symbolUrl: string | null;
} | null;

export function resolveWalletCardDesign(input: {
  design: DesignRow | null;
  branding: BrandingRow;
  businessName: string;
}): WalletCardDesign {
  const { design, branding } = input;
  const published = design ? parsePassDesignSnapshot(design.publishedSnapshot) : null;
  const source: PassDesignSnapshot | null =
    published ??
    (design
      ? {
          backgroundColor: design.backgroundColor,
          foregroundColor: design.foregroundColor,
          labelColor: design.labelColor,
          stampColor: design.stampColor,
          stampPendingColor: design.stampPendingColor,
          stampIcon: normalizeStampIcon(design.stampIcon),
          logoUrl: design.logoUrl,
          stripUrl: design.stripUrl,
          headerText: design.headerText,
          secondaryText: design.secondaryText,
          organizationName: design.organizationName,
        }
      : null);
  const foregroundColor = source?.foregroundColor ?? '#FFFFFF';
  return {
    backgroundColor: source?.backgroundColor ?? branding?.primaryColor ?? KONTI_PRIMARY_COLOR,
    foregroundColor,
    labelColor: source?.labelColor ?? foregroundColor,
    stampColor: source?.stampColor ?? branding?.accentColor ?? KONTI_ACCENT_COLOR,
    stampPendingColor: source?.stampPendingColor ?? null,
    stampIcon: source?.stampIcon ?? 'circle',
    brandLogoUrl: branding?.logoUrl ?? null,
    brandSymbolUrl: branding?.symbolUrl ?? null,
    stripUrl: source?.stripUrl ?? null,
    headerText: source?.headerText ?? null,
    secondaryText: source?.secondaryText ?? null,
    organizationName: source?.organizationName || input.businessName,
    revision: (published ? design?.publishedRevision : design?.revision) ?? 0,
  };
}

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
  const branding = card.business.branding;
  const businessName = branding?.displayName || card.business.name;

  return {
    businessId: card.businessId,
    businessName,
    cardId: card.id,
    programId: card.programId,
    programName: program.name,
    customerLabel,
    customerScanCode: customerScanCode(customer),
    visitsInCycle: card.visitsInCycle,
    visitsRequired: program.visitsRequired,
    visitsNeeded: Math.max(0, program.visitsRequired - card.visitsInCycle),
    currentCycle: card.currentCycle,
    totalVisits: card.totalVisits,
    rewardTitle: program.rewardDefinitions[0]?.title ?? null,
    design: resolveWalletCardDesign({ design: program.passDesign, branding, businessName }),
  };
}
