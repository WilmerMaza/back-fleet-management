/**
 * One-shot: obtiene GMAIL_REFRESH_TOKEN para el buzón de plataforma KONTI.
 *
 * Uso:
 *   1. Google Cloud → Credenciales → OAuth cliente Web dedicado "KONTI Gmail".
 *   2. URI de redirección: http://localhost:3333/oauth2callback
 *   3. Scope: https://www.googleapis.com/auth/gmail.send
 *   4. En .env: GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REDIRECT_URI
 *   5. npm run gmail:oauth-token
 *   6. Autorice con la cuenta Gmail operativa de KONTI; pegue
 *      GMAIL_REFRESH_TOKEN en .env.
 *
 * Independiente de GOOGLE_CLIENT_ID (ese es solo Sign-In / OIDC).
 */
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { URL } from 'node:url';
import { google } from 'googleapis';

const SCOPES = ['https://www.googleapis.com/auth/gmail.send'];
const DEFAULT_REDIRECT = 'http://localhost:3333/oauth2callback';

function loadProjectEnv(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (!existsSync(envPath)) {
    return;
  }
  loadEnvFile(envPath);
}

async function main(): Promise<void> {
  loadProjectEnv();

  const clientId = process.env.GMAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim();
  const redirectUri = process.env.GMAIL_REDIRECT_URI?.trim() || DEFAULT_REDIRECT;

  if (!clientId || !clientSecret) {
    console.error(
      'Defina GMAIL_CLIENT_ID y GMAIL_CLIENT_SECRET en el entorno (o .env) antes de continuar.',
    );
    process.exit(1);
  }

  const oauth2 = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
  const authUrl = oauth2.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
  });

  const listenUrl = new URL(redirectUri);
  const port = Number(listenUrl.port || 80);

  console.log(
    '\n1) Abra esta URL en el navegador e inicie sesión con la cuenta Gmail de plataforma KONTI:\n',
  );
  console.log(authUrl);
  console.log(`\n2) Esperando callback en ${redirectUri} …\n`);

  await new Promise<void>((resolve, reject) => {
    const server = createServer(async (req, res) => {
      try {
        if (!req.url?.startsWith(listenUrl.pathname)) {
          res.writeHead(404).end('Not found');
          return;
        }

        const callback = new URL(req.url, `http://${listenUrl.host}`);
        const code = callback.searchParams.get('code');
        const oauthError = callback.searchParams.get('error');

        if (oauthError) {
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(`OAuth error: ${oauthError}`);
          server.close();
          reject(new Error(oauthError));
          return;
        }

        if (!code) {
          res.writeHead(400).end('Falta ?code=');
          return;
        }

        const { tokens } = await oauth2.getToken(code);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          '<html><body><h1>Listo</h1><p>Puede cerrar esta ventana y volver a la terminal.</p></body></html>',
        );
        server.close();

        if (!tokens.refresh_token) {
          console.error(
            '\nGoogle no devolvió refresh_token. Revogue el acceso en ' +
              'https://myaccount.google.com/permissions y vuelva a ejecutar con prompt=consent.\n',
          );
          reject(new Error('Sin refresh_token'));
          return;
        }

        console.log('\n=== Pegue esto en su .env ===\n');
        console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`);
        console.log(
          '\nLuego: EMAIL_PROVIDER=gmail, EMAIL_FROM=<misma cuenta Gmail>, EMAIL_FROM_NAME=KONTI\n',
        );
        resolve();
      } catch (error) {
        server.close();
        reject(error);
      }
    });

    server.listen(port, listenUrl.hostname === 'localhost' ? '127.0.0.1' : undefined, () => {
      /* listo */
    });
    server.on('error', reject);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
