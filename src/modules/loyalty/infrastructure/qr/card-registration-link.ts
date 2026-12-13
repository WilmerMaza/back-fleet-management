/**
 * Link firmado de ficha digital de tarjeta (QR de registro / Add-to-Wallet web).
 *
 * No autentica visitas ni afiliación en cabina: solo abre la ficha del cliente.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const DEFAULT_TTL_SEC = 60 * 60 * 24 * 365; // 1 año

export interface CardRegistrationLinkParts {
  businessId: string;
  cardId: string;
  exp: number;
  sig: string;
}

function signingSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET requerido para firmar links de tarjeta.');
  }
  return secret;
}

function payload(businessId: string, cardId: string, exp: number): string {
  return `${businessId}.${cardId}.${exp}`;
}

export function signCardRegistrationLink(
  businessId: string,
  cardId: string,
  ttlSec = DEFAULT_TTL_SEC,
): CardRegistrationLinkParts {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = createHmac('sha256', signingSecret())
    .update(payload(businessId, cardId, exp))
    .digest('base64url');
  return { businessId, cardId, exp, sig };
}

export function verifyCardRegistrationLink(parts: CardRegistrationLinkParts): boolean {
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(parts.exp) || parts.exp < now) {
    return false;
  }
  const expected = createHmac('sha256', signingSecret())
    .update(payload(parts.businessId, parts.cardId, parts.exp))
    .digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.sig);
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export function buildCardRegistrationUrl(parts: CardRegistrationLinkParts): string {
  const base = (process.env.APP_FRONTEND_URL ?? 'http://localhost:4200').replace(/\/$/, '');
  const qs = new URLSearchParams({
    b: parts.businessId,
    c: parts.cardId,
    e: String(parts.exp),
    s: parts.sig,
  });
  return `${base}/portal/loyalty/card?${qs.toString()}`;
}
