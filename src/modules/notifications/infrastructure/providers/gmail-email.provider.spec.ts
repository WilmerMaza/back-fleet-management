import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMock = vi.fn();
const setCredentialsMock = vi.fn();

vi.mock('googleapis', () => ({
  google: {
    auth: {
      OAuth2: class {
        setCredentials = setCredentialsMock;
        constructor(
          public clientId: string,
          public clientSecret: string,
          public redirectUri: string,
        ) {}
      },
    },
    gmail: () => ({
      users: {
        messages: {
          send: sendMock,
        },
      },
    }),
  },
}));

describe('GmailEmailProvider', () => {
  beforeEach(() => {
    vi.resetModules();
    sendMock.mockReset();
    setCredentialsMock.mockReset();
    vi.stubEnv('GMAIL_CLIENT_ID', 'client-id');
    vi.stubEnv('GMAIL_CLIENT_SECRET', 'client-secret');
    vi.stubEnv('GMAIL_REFRESH_TOKEN', 'refresh-token');
    vi.stubEnv('GMAIL_REDIRECT_URI', 'http://localhost:3333/oauth2callback');
  });

  it('envía raw Base64URL y devuelve providerMessageId', async () => {
    sendMock.mockResolvedValue({ data: { id: 'msg_gmail_1' } });
    const { GmailEmailProvider } = await import('./gmail-email.provider.js');
    const logger = { info: vi.fn(), error: vi.fn() };
    const provider = new GmailEmailProvider(logger as never);

    const result = await provider.send({
      from: { email: 'me@gmail.com', name: 'KONTI' },
      to: { email: 'dest@test.local' },
      subject: 'Invitación',
      html: '<p>Hola</p>',
      text: 'Hola',
    });

    expect(result.providerMessageId).toBe('msg_gmail_1');
    expect(setCredentialsMock).toHaveBeenCalledWith({ refresh_token: 'refresh-token' });
    expect(sendMock).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'me',
        requestBody: expect.objectContaining({
          raw: expect.any(String),
        }),
      }),
    );
    const raw = sendMock.mock.calls[0][0].requestBody.raw as string;
    expect(raw).not.toMatch(/[+/=]/);
  });

  it('envuelve errores de la API con mensaje claro', async () => {
    sendMock.mockRejectedValue(new Error('invalid_grant'));
    const { GmailEmailProvider } = await import('./gmail-email.provider.js');
    const provider = new GmailEmailProvider({ info: vi.fn(), error: vi.fn() } as never);

    await expect(
      provider.send({
        from: { email: 'me@gmail.com' },
        to: { email: 'x@test.local' },
        subject: 's',
        html: 'h',
        text: 't',
      }),
    ).rejects.toThrow(/Gmail API: invalid_grant/);
  });

  it('exige refresh token al primer envío', async () => {
    vi.stubEnv('GMAIL_REFRESH_TOKEN', '');
    const { GmailEmailProvider } = await import('./gmail-email.provider.js');
    const provider = new GmailEmailProvider({ info: vi.fn(), error: vi.fn() } as never);

    await expect(
      provider.send({
        from: { email: 'me@gmail.com' },
        to: { email: 'x@test.local' },
        subject: 's',
        html: 'h',
        text: 't',
      }),
    ).rejects.toThrow(/GMAIL_REFRESH_TOKEN/);
  });
});
