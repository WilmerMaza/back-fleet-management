/**
 * Configuración de Cloudflare R2 (API compatible con S3).
 *
 * Opcional: sin las cinco variables el almacenamiento queda deshabilitado y
 * las operaciones que lo usan responden 503 `STORAGE_NOT_CONFIGURED`, igual
 * que Google o Wallet. `R2_PUBLIC_BASE_URL` es el dominio público del bucket
 * (`https://pub-….r2.dev` o dominio propio); los objetos se leen por ahí.
 */
export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
}

export function r2ConfigOrNull(env: NodeJS.ProcessEnv = process.env): R2Config | null {
  const accountId = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = env.R2_BUCKET?.trim();
  const publicBaseUrl = env.R2_PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) {
    return null;
  }
  if (!/^https:\/\//.test(publicBaseUrl)) {
    throw new Error('R2_PUBLIC_BASE_URL must be an https URL.');
  }
  return { accountId, accessKeyId, secretAccessKey, bucket, publicBaseUrl };
}
