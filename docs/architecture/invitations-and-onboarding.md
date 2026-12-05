# Invitaciones y onboarding

| | |
| --- | --- |
| Estado | Parcialmente implementado (invite + Google accept). Alta por contraseña desde invite **pendiente**. |
| Análisis de producto / industria | [`INVITATION_ONBOARDING_ANALYSIS.md`](./INVITATION_ONBOARDING_ANALYSIS.md) |
| Relacionados | [`../authentication/PENDING.md`](../authentication/PENDING.md) · [`../authentication/DECISIONS.md`](../authentication/DECISIONS.md) · [`ACCOUNT_AND_MEMBERS.md`](./ACCOUNT_AND_MEMBERS.md) · [`EMAIL_NOTIFICATIONS.md`](./EMAIL_NOTIFICATIONS.md) |

## Qué hay hoy

- Invitaciones tenant: `POST /businesses/:businessId/users/invitations`.
- Invitaciones plataforma: `POST /admin/businesses/:id/invitations` (+ resend).
- Aceptación: `GET/POST /auth/invitations/:token` y Google con `invitationToken`.
- Pantalla Angular: `/auth/invitation/:token`.
- Set-password post-sesión: `POST /auth/set-password` (Cuenta → Seguridad), **no** ligado al token de invite.

## Qué falta (ver análisis)

- Alta con contraseña para invitado **nuevo** (propuesta: credential-first).
- Fix UX Google + `returnUrl` cuando el invite ya quedó `ACCEPTED`.
- Reenvío desde tenant; forgot/reset password; onboarding `/onboarding/*` amplio.

No implementar esos ítems sin ticket explícito tras revisar `INVITATION_ONBOARDING_ANALYSIS.md`.
