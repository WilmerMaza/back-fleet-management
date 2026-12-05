/**
 * Envío real vía Gmail API (`googleapis`) con OAuth 2.0 + refresh token.
 *
 * Buzón de plataforma KONTI (no Gmail del usuario). Credenciales `GMAIL_*`
 * se resuelven en el primer `send` (Nest instancia todos los adapters;
 * no deben fallar si EMAIL_PROVIDER ≠ gmail).
 * EMAIL_FROM debe ser la cuenta Gmail autorizada (o alias permitido).
 */

import { Injectable } from '@nestjs/common';
import { google, type gmail_v1 } from 'googleapis';
import { AppLogger } from '../../../../shared/logging/app-logger.js';
import type {
  EmailMessage,
  EmailProvider,
  EmailSendResult,
} from '../../domain/email-provider.port.js';
import { encodeGmailRawMessage } from './gmail-mime.js';

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `${name} es obligatorio cuando EMAIL_PROVIDER=gmail. ` +
        'Obtenga el refresh token con: npm run gmail:oauth-token',
    );
  }
  return value;
}

@Injectable()
export class GmailEmailProvider implements EmailProvider {
  readonly providerId = 'gmail';

  private client: gmail_v1.Gmail | null = null;

  constructor(private readonly logger: AppLogger) {}

  private getClient(): gmail_v1.Gmail {
    if (this.client) {
      return this.client;
    }

    const clientId = requireEnv('GMAIL_CLIENT_ID');
    const clientSecret = requireEnv('GMAIL_CLIENT_SECRET');
    const refreshToken = requireEnv('GMAIL_REFRESH_TOKEN');
    const redirectUri =
      process.env.GMAIL_REDIRECT_URI?.trim() || 'http://localhost:3333/oauth2callback';

    const oauth2 = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
    oauth2.setCredentials({ refresh_token: refreshToken });
    this.client = google.gmail({ version: 'v1', auth: oauth2 });
    return this.client;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    try {
      const raw = encodeGmailRawMessage(message);
      const response = await this.getClient().users.messages.send({
        userId: 'me',
        requestBody: { raw },
      });

      const providerMessageId = response.data.id ?? `gmail_${Date.now()}`;
      this.logger.info('Correo enviado (Gmail API)', {
        provider: this.providerId,
        providerMessageId,
        to: message.to.email,
        subject: message.subject,
      });

      return { providerMessageId };
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : typeof error === 'string'
            ? error
            : 'Error desconocido al llamar Gmail API';
      this.logger.error('Fallo Gmail API al enviar correo', error);
      throw new Error(`Gmail API: ${detail}`);
    }
  }
}
