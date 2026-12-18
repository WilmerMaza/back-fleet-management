/**
 * Provee `FILE_STORAGE` (R2). Importarlo en los módulos que guardan archivos.
 */
import { Module } from '@nestjs/common';
import { FILE_STORAGE } from './file-storage.port.js';
import { R2FileStorageAdapter } from './r2-file-storage.adapter.js';

@Module({
  providers: [{ provide: FILE_STORAGE, useClass: R2FileStorageAdapter }],
  exports: [FILE_STORAGE],
})
export class StorageModule {}
