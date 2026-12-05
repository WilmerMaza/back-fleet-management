/**
 * Smoke test local: envía un correo real vía GmailEmailProvider.
 * Uso: npx tsx scripts/gmail-send-smoke-test.ts [destinatario]
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { AppLogger } from '../src/shared/logging/app-logger.js';
import { GmailEmailProvider } from '../src/modules/notifications/infrastructure/providers/gmail-email.provider.js';

const envPath = resolve(process.cwd(), '.env');
if (existsSync(envPath)) {
  loadEnvFile(envPath);
}

async function main(): Promise<void> {
  const to = (process.argv[2] || process.env.EMAIL_FROM || '').trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!from || !to) {
    throw new Error('EMAIL_FROM y destinatario son obligatorios');
  }

  const logger = {
    info: (msg: string, meta?: unknown) => console.log('[info]', msg, meta ?? ''),
    error: (msg: string, err?: unknown) => console.error('[error]', msg, err ?? ''),
  };

  const provider = new GmailEmailProvider(logger as unknown as AppLogger);
  const result = await provider.send({
    from: { email: from, name: process.env.EMAIL_FROM_NAME?.trim() || 'KONTI' },
    to: { email: to },
    subject: 'Prueba KONTI — Gmail API',
    text: 'Correo de prueba desde el smoke test de KONTI.',
    html: '<p>Correo de prueba desde el smoke test de <strong>KONTI</strong>.</p>',
  });

  console.log('OK', result);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
