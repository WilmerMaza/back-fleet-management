/**
 * Adaptador de `FileStoragePort` sobre Cloudflare R2 (cliente S3).
 *
 * El cliente se crea perezosamente para que la API arranque sin R2; sin
 * configuración cada operación lanza 503 `STORAGE_NOT_CONFIGURED`.
 */
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { Errors } from '../common/app-error.js';
import { r2ConfigOrNull, type R2Config } from '../config/storage.config.js';
import type { FileStoragePort, PutFileInput, StoredFile } from './file-storage.port.js';

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

@Injectable()
export class R2FileStorageAdapter implements FileStoragePort {
  private readonly config: R2Config | null = r2ConfigOrNull();
  private client: S3Client | null = null;

  async put(input: PutFileInput): Promise<StoredFile> {
    const { bucket, publicBaseUrl } = this.requireConfig();
    await this.s3().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: input.key,
        Body: input.body,
        ContentType: input.contentType,
        CacheControl: input.cacheControl ?? IMMUTABLE_CACHE,
      }),
    );
    return { key: input.key, url: `${publicBaseUrl}/${input.key}` };
  }

  async delete(key: string): Promise<void> {
    const { bucket } = this.requireConfig();
    await this.s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }

  keyFromUrl(url: string): string | null {
    const base = this.config?.publicBaseUrl;
    if (!base || !url.startsWith(`${base}/`)) {
      return null;
    }
    return url.slice(base.length + 1) || null;
  }

  private requireConfig(): R2Config {
    if (!this.config) {
      throw Errors.storageNotConfigured();
    }
    return this.config;
  }

  private s3(): S3Client {
    if (!this.client) {
      const { accountId, accessKeyId, secretAccessKey } = this.requireConfig();
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId, secretAccessKey },
      });
    }
    return this.client;
  }
}
