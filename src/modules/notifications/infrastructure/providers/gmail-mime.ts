/**
 * Construcción MIME RFC 2822 y codificación Base64URL para Gmail API.
 *
 * Gmail exige el mensaje completo en Base64URL; el asunto con tildes
 * va en encoded-word UTF-8 (`=?UTF-8?B?...?=`).
 */

import type { EmailMessage } from '../../domain/email-provider.port.js';

/** Codifica asunto con caracteres no-ASCII (RFC 2047). */
export function encodeSubjectUtf8(subject: string): string {
  const needsEncoding = /[^\x20-\x7E]/.test(subject);
  if (!needsEncoding) {
    return subject;
  }
  const b64 = Buffer.from(subject, 'utf8').toString('base64');
  return `=?UTF-8?B?${b64}?=`;
}

function formatAddress(address: { email: string; name?: string }): string {
  if (!address.name?.trim()) {
    return address.email;
  }
  const safeName = address.name.replace(/[\r\n"]/g, '').trim();
  return `"${safeName}" <${address.email}>`;
}

function encodeBodyBase64(body: string): string {
  return Buffer.from(body, 'utf8').toString('base64');
}

/** Construye el mensaje MIME multipart/alternative (texto + HTML). */
export function buildMimeMessage(message: EmailMessage): string {
  const boundary = `konti_mime_${Date.now().toString(36)}`;
  const headers: string[] = [
    `From: ${formatAddress(message.from)}`,
    `To: ${formatAddress(message.to)}`,
    `Subject: ${encodeSubjectUtf8(message.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  if (message.replyTo?.email) {
    headers.push(`Reply-To: ${formatAddress(message.replyTo)}`);
  }

  const parts = [
    headers.join('\r\n'),
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBodyBase64(message.text),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBodyBase64(message.html),
    `--${boundary}--`,
    '',
  ];

  return parts.join('\r\n');
}

/** Base64URL sin padding (requisito de `users.messages.send`). */
export function toBase64Url(raw: string): string {
  return Buffer.from(raw, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function encodeGmailRawMessage(message: EmailMessage): string {
  return toBase64Url(buildMimeMessage(message));
}
