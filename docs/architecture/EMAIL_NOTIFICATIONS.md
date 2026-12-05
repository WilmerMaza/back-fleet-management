# Notificaciones por correo — arquitectura

## Capas

```text
Platform (invitaciones) → SendInvitationEmailUseCase
                        → EmailNotificationService → EmailProvider (adapter)
                        → email_deliveries (trazabilidad)
                        → invitation-email.template (HTML + texto)
```

Los módulos de negocio **no** importan SDK externos.

## Login Google ≠ correo KONTI

Son dos flujos distintos. No compartir secretos ni refresh tokens entre ellos.

```text
Login usuarios (OIDC)
  Angular GIS → ID token → POST /auth/google
  → google-auth-library (aud = GOOGLE_CLIENT_ID)

Correo plataforma (proveedor intercambiable)
  Invitaciones → EmailNotificationService → EmailProvider
  → gmail | resend | (futuro brevo)
  Remitente de marca: EMAIL_FROM_NAME=KONTI + EMAIL_FROM
```

| Concern | Variable | Uso |
| --- | --- | --- |
| Sign-In | `GOOGLE_CLIENT_ID` | Audience del ID token (GIS). Ver [`../authentication/google-authentication.md`](../authentication/google-authentication.md) |
| Correo Gmail | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | OAuth del **buzón de plataforma** KONTI |

El correo **siempre** sale a nombre de KONTI (buzón de plataforma). No se conecta el Gmail de cada usuario. Cambiar de Gmail a Brevo = nuevo adapter + `EMAIL_PROVIDER`; sin tocar use cases.

## Proveedor intercambiable

| Pieza | Ruta |
| --- | --- |
| Puerto | `src/modules/notifications/domain/email-provider.port.ts` |
| Token DI | `EMAIL_PROVIDER` en `notifications.tokens.ts` |
| Adaptador dev | `infrastructure/providers/dev-email.provider.ts` |

Selección en `NotificationsModule` según `EMAIL_PROVIDER`:

| Valor | Envío real |
| --- | --- |
| `dev` | No (solo logs) |
| `resend` | Sí — adapter `resend-email.provider.ts` |
| `gmail` | Sí — adapter `gmail-email.provider.ts` (Gmail API + OAuth 2.0) |
| `brevo` | Planificado — validado en config; falta adapter en `NotificationsModule` |
| `ses` / `sendgrid` | Planificados (igual que brevo) |

### Resend (desarrollo y primeros despliegues)

1. Cuenta en [resend.com](https://resend.com) → API key → `RESEND_API_KEY`.
2. `.env`: `EMAIL_PROVIDER=resend`, `EMAIL_FROM=onboarding@resend.dev` (pruebas) o correo de dominio verificado.
3. Sin dominio verificado, Resend solo entrega al email de la cuenta que creó la API key.
4. Reiniciar API (`npm run start:dev`).

### Gmail API — checklist operativo (buzón plataforma)

1. Google Cloud (mismo proyecto que Sign-In si quieres) → habilitar **Gmail API**.
2. **Credenciales** → crear cliente OAuth Web dedicado **“KONTI Gmail”** (no reutilizar mentalmente el de GIS).
3. URI de redirección autorizada: `http://localhost:3333/oauth2callback` (o `GMAIL_REDIRECT_URI`).
4. Scope del script: `https://www.googleapis.com/auth/gmail.send`.
5. En `.env`:
   - `GMAIL_CLIENT_ID` / `GMAIL_CLIENT_SECRET` del cliente “KONTI Gmail”
   - `EMAIL_PROVIDER=gmail`
   - `EMAIL_FROM=<cuenta Gmail operativa de KONTI>`
   - `EMAIL_FROM_NAME=KONTI`
6. Obtener refresh token **una vez**: `npm run gmail:oauth-token` → autorizar con esa cuenta → pegar `GMAIL_REFRESH_TOKEN`.
7. Reiniciar API (`npm run start:dev`) y reenviar una invitación desde admin.

Si Google no devuelve `refresh_token`: revocar el acceso en [Permisos de Google](https://myaccount.google.com/permissions) y repetir el script.

### Brevo (futuro)

Reservado en `loadEmailConfig()` como `brevo`. Cuando se implemente:

1. Adapter `brevo-email.provider.ts` implementando `EmailProvider`.
2. Registrar en `notifications.module.ts`.
3. Variables del proveedor en `.env.example` (p. ej. `BREVO_API_KEY`).
4. **No** tocar `EmailNotificationService` ni use cases de invitación.

### Producción

- `NODE_ENV=production` **rechaza** `EMAIL_PROVIDER=dev` en `loadEmailConfig()` (fallo de arranque).
- Identificadores planificados (`ses`, `sendgrid`, `brevo`) validan `EMAIL_FROM` en config pero fallan al resolver el adapter hasta implementarlo.
- Vitest / `test:int` siguen usando `dev` vía bypass `VITEST`.

### Añadir un proveedor real

1. Implementar `EmailProvider` en `infrastructure/providers/<name>-email.provider.ts`.
2. Registrar en factory de `notifications.module.ts` cuando `EMAIL_PROVIDER=<name>`.
3. Pasar de `PLANNED_PROVIDERS` a `IMPLEMENTED_PROVIDERS` en `email.config.ts`.
4. Documentar variables / secretos en `.env.example`.
5. **No** tocar `EmailNotificationService` ni los use cases de invitación.

## Variables de entorno

| Variable | Obligatorio | Descripción |
| --- | --- | --- |
| `EMAIL_PROVIDER` | No (default `dev`) | `dev` \| `resend` \| `gmail` \| planificados |
| `EMAIL_FROM` | Sí (excepto tests) | Remitente (buzón KONTI) |
| `EMAIL_FROM_NAME` | No (default `KONTI`) | Nombre de marca |
| `EMAIL_REPLY_TO` | No | Reply-To opcional |
| `RESEND_API_KEY` | Si `resend` | API key Resend |
| `GMAIL_CLIENT_ID` | Si `gmail` | OAuth client del buzón (≠ Sign-In) |
| `GMAIL_CLIENT_SECRET` | Si `gmail` | Secret del cliente Gmail |
| `GMAIL_REDIRECT_URI` | No (default localhost:3333) | Redirect del one-shot |
| `GMAIL_REFRESH_TOKEN` | Si `gmail` | Refresh con scope `gmail.send` |
| `GOOGLE_CLIENT_ID` | Sign-In | Audience OIDC (no usado por el adapter Gmail) |
| `APP_FRONTEND_URL` | No (default `http://localhost:4200`) | Base para enlaces de invitación |

Validación: `loadEmailConfig()` al iniciar `NotificationsModule`.

## Trazabilidad (`email_deliveries`)

- Sin tokens ni cuerpos HTML completos.
- Campos: tipo, destinatario, estado (`PENDING`/`SENT`/`FAILED`), proveedor, `provider_message_id`, intentos, error sanitizado (≤500 chars), entidad relacionada (`invitation` + id).

## Invitaciones

1. La invitación se persiste en transacción (comportamiento previo).
2. Después se llama `SendInvitationEmailUseCase`.
3. Fallo de correo → invitación **permanece** `PENDING`; respuesta incluye `emailSent: false` (sin `inviteUrl` / `inviteToken`).
4. Reenvío: `POST /api/v1/admin/businesses/:id/invitations/:invitationId/resend` — misma fila `invitations`.
5. **Reenvío y fallo de correo:** primero se intenta el envío; **solo si `emailSent: true`** se rota `token_hash` y se registra auditoría `invitation.resent`. Si falla el proveedor, el enlace anterior sigue válido; `email_deliveries` queda en `FAILED`.
6. **Creación con fallo de correo:** la invitación ya está persistida con hash; el usuario puede reenviar cuando el correo esté disponible (riesgo documentado: sin correo ni API con token, solo reenvío).

## Reintentos

- Cada intento (crear o reenviar) crea una fila en `email_deliveries` (no se reutiliza la misma fila).
- No hay cola ni worker: reintento = nueva llamada HTTP (p. ej. reenvío).

## Pruebas

Unitarias (`npm test`):

- `invitation-email.template.spec.ts`
- `dev-email.provider.spec.ts`
- `gmail-email.provider.spec.ts` / `gmail-mime.spec.ts`
- `email-notification.service.spec.ts`
- `email.config.spec.ts`
- `platform-invitation-security.spec.ts`
- `accept-invitation.use-case.spec.ts`

Integración (`npm run test:int`): ver [`EMAIL_INTEGRATION_TESTS.md`](./EMAIL_INTEGRATION_TESTS.md).

## Estado comercial

Envío real con `EMAIL_PROVIDER=resend` o `EMAIL_PROVIDER=gmail` (adapters registrados). `dev` solo registra en logs. Remitente de marca: KONTI.
