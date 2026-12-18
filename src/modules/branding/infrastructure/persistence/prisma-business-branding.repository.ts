/**
 * Adaptador Prisma de la marca blanca.
 *
 * Upsert, archivos y borrado escriben `BUSINESS_BRANDING_UPDATED`,
 * `_ASSET_UPDATED` y `_RESET` en la misma transacción (contrato 07).
 */
import { Injectable } from '@nestjs/common';
import { AuditService } from '../../../audit/audit.service.js';
import { PrismaService } from '../../../../shared/database/prisma.service.js';
import type { BrandAssetKind } from '../../domain/brand-asset.js';
import { KONTI_ACCENT_COLOR, KONTI_PRIMARY_COLOR } from '../../domain/brand-colors.js';
import type { BrandingSource } from '../../domain/branding-view.js';
import type {
  BusinessBrandingRepositoryPort,
  BusinessBrandingWrite,
} from '../../application/ports/business-branding.repository.port.js';

const SELECT = {
  displayName: true,
  primaryColor: true,
  accentColor: true,
  sidebarColor: true,
  logoUrl: true,
  symbolUrl: true,
  updatedAt: true,
} as const;

@Injectable()
export class PrismaBusinessBrandingRepository implements BusinessBrandingRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  find(businessId: string): Promise<BrandingSource | null> {
    return this.prisma.businessBranding.findUnique({ where: { businessId }, select: SELECT });
  }

  upsert(
    businessId: string,
    data: BusinessBrandingWrite,
    actorId: string,
  ): Promise<BrandingSource> {
    return this.prisma.$transaction(async (tx) => {
      const saved = await tx.businessBranding.upsert({
        where: { businessId },
        create: { businessId, ...data, updatedBy: actorId },
        update: { ...data, updatedBy: actorId },
        select: SELECT,
      });
      await this.audit.record(
        {
          businessId,
          actorUserId: actorId,
          action: 'BUSINESS_BRANDING_UPDATED',
          entityType: 'business_branding',
          entityId: businessId,
          metadata: { ...data },
        },
        tx,
      );
      return saved;
    });
  }

  remove(businessId: string, actorId: string): Promise<BrandingSource | null> {
    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.businessBranding.findUnique({ where: { businessId }, select: SELECT });
      if (!previous) {
        return null;
      }
      await tx.businessBranding.delete({ where: { businessId } });
      await this.audit.record(
        {
          businessId,
          actorUserId: actorId,
          action: 'BUSINESS_BRANDING_RESET',
          entityType: 'business_branding',
          entityId: businessId,
        },
        tx,
      );
      return previous;
    });
  }

  setAsset(
    businessId: string,
    kind: BrandAssetKind,
    url: string | null,
    actorId: string,
  ): Promise<{ saved: BrandingSource | null; previousUrl: string | null }> {
    const field = kind === 'logo' ? 'logoUrl' : 'symbolUrl';
    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.businessBranding.findUnique({ where: { businessId }, select: SELECT });
      const previousUrl = previous?.[field] ?? null;
      if (!previous && url === null) {
        return { saved: null, previousUrl: null };
      }
      const saved = await tx.businessBranding.upsert({
        where: { businessId },
        create: {
          businessId,
          primaryColor: KONTI_PRIMARY_COLOR,
          accentColor: KONTI_ACCENT_COLOR,
          [field]: url,
          updatedBy: actorId,
        },
        update: { [field]: url, updatedBy: actorId },
        select: SELECT,
      });
      await this.audit.record(
        {
          businessId,
          actorUserId: actorId,
          action: 'BUSINESS_BRANDING_ASSET_UPDATED',
          entityType: 'business_branding',
          entityId: businessId,
          metadata: { kind, url },
        },
        tx,
      );
      return { saved, previousUrl };
    });
  }
}
