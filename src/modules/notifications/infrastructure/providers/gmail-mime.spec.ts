import { describe, expect, it } from 'vitest';
import { buildMimeMessage, encodeSubjectUtf8, toBase64Url } from './gmail-mime.js';

describe('gmail-mime', () => {
  it('codifica asunto con tildes en UTF-8 Base64 (RFC 2047)', () => {
    const encoded = encodeSubjectUtf8('Invitación a KONTI');
    expect(encoded).toMatch(/^=\?UTF-8\?B\?.+\?=$/);
    const b64 = encoded.slice('=?UTF-8?B?'.length, -'?='.length);
    expect(Buffer.from(b64, 'base64').toString('utf8')).toBe('Invitación a KONTI');
  });

  it('deja asunto ASCII sin encoded-word', () => {
    expect(encodeSubjectUtf8('Hello')).toBe('Hello');
  });

  it('construye MIME con From/To/Subject y multipart', () => {
    const mime = buildMimeMessage({
      from: { email: 'sender@gmail.com', name: 'KONTI' },
      to: { email: 'dest@test.local' },
      subject: 'Cambio de aceite',
      html: '<p>Hola</p>',
      text: 'Hola',
    });

    expect(mime).toContain('From: "KONTI" <sender@gmail.com>');
    expect(mime).toContain('To: dest@test.local');
    expect(mime).toContain('Subject: Cambio de aceite');
    expect(mime).toContain('Content-Type: text/plain');
    expect(mime).toContain('Content-Type: text/html');
    expect(mime).toContain('Content-Transfer-Encoding: base64');
    expect(mime).toContain(Buffer.from('<p>Hola</p>', 'utf8').toString('base64'));
  });

  it('produce Base64URL sin + / ni padding', () => {
    const encoded = toBase64Url('hola>>??');
    expect(encoded).not.toMatch(/[+/=]/);
  });
});
