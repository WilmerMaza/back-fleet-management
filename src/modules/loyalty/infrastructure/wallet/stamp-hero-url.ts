/**
 * URL HTTPS estable del hero de sellos.
 *
 * El query `v` cambia con el progreso, los colores y la foto de fondo para que Wallet no reutilice
 * una imagen cacheada del ciclo anterior.
 */
import { createHash } from 'node:crypto';
import type { WalletCardSnapshot } from '../../application/ports/wallet-pass-issuer.port.js';
import { apiPublicBaseUrl } from './wallet-env.js';

export function stampHeroVersion(
  snapshot: Pick<WalletCardSnapshot, 'visitsInCycle' | 'visitsRequired' | 'design'>,
): string {
  const design = snapshot.design;
  const raw = [
    'v2',
    snapshot.visitsInCycle,
    snapshot.visitsRequired,
    design.backgroundColor,
    design.stampColor ?? '',
    design.stampPendingColor ?? '',
    design.stampIcon,
    design.stripUrl ?? '',
  ].join('|');
  return createHash('sha256').update(raw).digest('hex').slice(0, 12);
}

export function stampHeroUrl(cardId: string, version: string): string {
  return `${apiPublicBaseUrl()}/api/v1/public/loyalty/stamp-hero/${cardId}?v=${version}`;
}

/** Logo cuadrado del programa para Google (`programLogo`), versionado por revisión publicada. */
export function programLogoUrl(snapshot: Pick<WalletCardSnapshot, 'programId' | 'design'>): string {
  const raw = [
    snapshot.design.revision,
    snapshot.design.brandSymbolUrl ?? '',
    snapshot.design.backgroundColor,
    snapshot.design.stampColor ?? '',
    snapshot.design.stampIcon,
  ].join('|');
  const v = createHash('sha256').update(raw).digest('hex').slice(0, 12);
  return `${apiPublicBaseUrl()}/api/v1/public/loyalty/program-logo/${snapshot.programId}?v=${v}`;
}
