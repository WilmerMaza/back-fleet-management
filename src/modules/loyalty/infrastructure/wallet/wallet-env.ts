/**
 * Lectura de credenciales Wallet desde entorno (sin secretos hardcodeados).
 */

function trimEnv(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v || undefined;
}

/** PEM puede venir con `\n` literales desde Vercel. */
export function normalizePem(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  return value.replace(/\\n/g, '\n').trim();
}

export function isAppleWalletConfigured(): boolean {
  return Boolean(
    trimEnv('APPLE_PASS_TYPE_ID') &&
      trimEnv('APPLE_TEAM_ID') &&
      normalizePem(process.env.APPLE_PASS_CERT_PEM) &&
      normalizePem(process.env.APPLE_PASS_KEY_PEM) &&
      normalizePem(process.env.APPLE_WWDR_CERT_PEM),
  );
}

export function isGoogleWalletConfigured(): boolean {
  return Boolean(
    trimEnv('GOOGLE_WALLET_ISSUER_ID') &&
      trimEnv('GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL') &&
      normalizePem(process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY),
  );
}

export function applePassTypeId(): string {
  return trimEnv('APPLE_PASS_TYPE_ID') ?? '';
}

export function appleTeamId(): string {
  return trimEnv('APPLE_TEAM_ID') ?? '';
}

export function applePassCertPem(): string {
  return normalizePem(process.env.APPLE_PASS_CERT_PEM) ?? '';
}

export function applePassKeyPem(): string {
  return normalizePem(process.env.APPLE_PASS_KEY_PEM) ?? '';
}

export function appleWwdrCertPem(): string {
  return normalizePem(process.env.APPLE_WWDR_CERT_PEM) ?? '';
}

export function appleApnsKeyP8(): string | undefined {
  return normalizePem(process.env.APPLE_APNS_KEY_P8);
}

export function appleApnsKeyId(): string | undefined {
  return trimEnv('APPLE_APNS_KEY_ID');
}

export function appleApnsTeamId(): string | undefined {
  return trimEnv('APPLE_APNS_TEAM_ID') ?? trimEnv('APPLE_TEAM_ID');
}

export function googleWalletIssuerId(): string {
  return trimEnv('GOOGLE_WALLET_ISSUER_ID') ?? '';
}

export function googleWalletServiceAccountEmail(): string {
  return trimEnv('GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL') ?? '';
}

export function googleWalletServiceAccountPrivateKey(): string {
  return normalizePem(process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY) ?? '';
}

export function googleWalletLoyaltyClassSuffix(): string {
  return trimEnv('GOOGLE_WALLET_LOYALTY_CLASS_SUFFIX') ?? 'konti_loyalty';
}

/** Base pública del API (sin slash final), p. ej. https://back-fleet-management.vercel.app */
export function apiPublicBaseUrl(): string {
  const explicit =
    trimEnv('APP_API_PUBLIC_URL') ||
    trimEnv('API_PUBLIC_URL') ||
    (trimEnv('VERCEL_URL') ? `https://${trimEnv('VERCEL_URL')}` : undefined);
  if (explicit) {
    return explicit.replace(/\/$/, '');
  }
  const port = trimEnv('PORT') ?? '3000';
  return `http://localhost:${port}`;
}
