# Análisis: onboarding por invitación (usuario nuevo vs existente)

| | |
| --- | --- |
| Estado | **Análisis** — sin implementación en este documento |
| Fecha | 2026-12-05 |
| Relacionados | [`invitations-and-onboarding.md`](./invitations-and-onboarding.md) · [`ACCOUNT_AND_MEMBERS.md`](./ACCOUNT_AND_MEMBERS.md) · [`EMAIL_NOTIFICATIONS.md`](./EMAIL_NOTIFICATIONS.md) · [`../authentication/PENDING.md`](../authentication/PENDING.md) · [`../authentication/google-authentication.md`](../authentication/google-authentication.md) |

Este documento responde a un gap de producto: el copy de la invitación promete «Google o contraseña», pero un invitado **nuevo** no puede crear contraseña desde el enlace. Explora patrones de industria y propone **un** flujo recomendado para KONTI.

**No autoriza código.** La implementación requiere ticket/alcance explícito tras aprobar la propuesta.

---

## 1. Estado actual en KONTI

### 1.1 Flujo real

```text
Admin invita (tenant /users/new o plataforma /admin/businesses/:id)
  → POST .../invitations { email, roleCode }
  → Invitation PENDING + tokenHash (SHA-256); token crudo solo en email
  → Email: APP_FRONTEND_URL/auth/invitation/{token}  (expira 7 días)

Invitee abre /auth/invitation/:token
  → GET /auth/invitations/:token  (preview pública)
  → Sin sesión:
       A) Continuar con Google → POST /auth/google { idToken, invitationToken }
          → crea User+AuthIdentity si no existe + AcceptInvitation + sesión negocio
       B) Iniciar con contraseña → /auth/login?returnUrl=/auth/invitation/{token}
          → solo funciona si YA hay User con passwordHash
  → Con sesión email-match → POST /auth/invitations/:token/accept → dashboard

Opcional post-login: /app/cuenta/seguridad → POST /auth/set-password
  (sesión Bearer; no usa token de invite)
```

### 1.2 Qué falta / qué falla

| Gap | Impacto |
| --- | --- |
| No hay alta por contraseña ligada al token de invite | Usuario nuevo sin Google queda bloqueado |
| Copy «Google o contraseña» es engañoso | Expectativa rota; soporte / abandono |
| Google desde login + `returnUrl` de invite | `/auth/google` acepta la invitación; luego `validateInvitation` ve `ACCEPTED` → error «ya no está pendiente» aunque el join fue OK |
| Sin UI de reenvío en tenant | Tras fallo de correo no hay CTA (plataforma sí tiene `.../resend`) |
| «Acceso temporal» sin diseñar | No existe; no hay guest JWT ni required-actions |

### 1.3 Piezas de código (referencia)

| Capa | Path |
| --- | --- |
| Front invite | `fleet-management/.../auth/pages/invitation/` |
| Front login + returnUrl | `.../auth/pages/login/login.page.ts` (`invitationTokenFromReturnUrl`) |
| Front set-password | `.../account/security/` + `AuthHttpRepository.setPassword` |
| API validate/accept | `AuthController` `GET/POST /auth/invitations/:token` |
| API Google+invite | `GoogleLoginUseCase.executeWithInvitation` |
| API set-password | `SetPasswordUseCase` (sesión, no invite) |
| Email URL | `frontendInvitationUrl()` en `shared/config/frontend-url.ts` |

---

## 2. Personas

| Persona | Situación | Resultado hoy |
| --- | --- | --- |
| **P1 Nuevo sin Google** | Primera vez en KONTI; no usa (o no quiere) Google | Bloqueado en «Iniciar con contraseña» |
| **P2 Nuevo con Google** | Misma email que invite | Happy path vía InvitationPage → dashboard |
| **P3 Existente con password** | Ya es miembro de otro negocio o tiene cuenta | Login → returnUrl → Accept (OK si no pasa por Google en login) |
| **P4 Existente solo Google** | Cuenta Google-only; invite a otro negocio | Continuar con Google desde invite OK; desde login+returnUrl bug ACCEPTED |
| **P5 Email mismatch** | Sesión abierta con otro correo | UI pide logout; backend 403 |
| **P6 Expirado / reenviado** | Token > 7 días o re-invite | 410 / nuevo token; reenvío solo plataforma |

---

## 3. Patrones de industria

### 3.1 Auth0 Organizations (B2B)

Invite → el enlace lleva a signup **o** login → la membresía se crea cuando la identidad efectiva coincide con el email invitado. Identidad primero; membresía después. JIT SSO es el camino enterprise (fuera de MVP KONTI).

### 3.2 Kotauth / IdPs con “required actions”

Admin crea usuario placeholder + `SET_PASSWORD`. Token `purpose=INVITE` (72h). El usuario **no** entra al login normal hasta completar contraseña. Separación de tokens invite vs reset. No es “sesión de app temporal”: es un token de un solo propósito.

### 3.3 Slack

Passwordless-first: email + código / join. La cuenta de workspace nace al aceptar; la credencial no es el centro del primer paso.

### 3.4 GitHub

Cuenta personal primero (signup / OAuth). Luego accept org invite. Dos fases explícitas: identidad global → membresía org.

### 3.5 Productos “set password on accept” (p. ej. InPolicy)

Enlace de accept sin login previo → pantalla set-password → sesión. El token demuestra posesión del email.

### 3.6 Lectura cruzada

| Enfoque | Demuestra email | Crea membresía | Credencial |
| --- | --- | --- | --- |
| Invite → set password | Token | Al completar password | Password |
| Invite → OAuth match | OAuth email = invite | Al completar OAuth | Google |
| Invite → magic link | Código/enlace | Tras verify | Opcional después |
| Guest JWT sin verify | **No** | Prematuro | Riesgo |

**Anti-patrón:** emitir un JWT de aplicación pleno (“acceso temporal”) solo porque abrió el link, sin demostrar posesión del email más allá del token **y** sin forzar setup de credencial. El token de invite **sí** demuestra posesión del buzón (si no se filtró); usarlo para una sesión acotada de *setup* es válido; usarlo como sesión operativa completa sin password/Google no escala (reenvio de email, dispositivo compartido, sin recovery).

---

## 4. Variantes evaluadas para KONTI

### Variante A — Credential-first (recomendada)

1. Token PENDING abre `/auth/invitation/:token`.
2. Si no hay User para ese email:
   - Pantalla de **alta de credencial**: «Crear contraseña» **o** «Continuar con Google».
   - Endpoints dedicados (p. ej. `POST /auth/invitations/:token/accept-with-password`, o Google con `invitationToken` como hoy).
   - Solo entonces: User + Membership ACTIVE + sesión de negocio.
3. Si ya hay User: login (password/Google) → `accept` → dashboard.
4. El token **no** emite sesión operativa sin credencial.

**Pros:** alineado con Auth0/InPolicy/Kotauth; un solo momento de decisión; `hasPassword` / Google quedan coherentes; recovery futuro más simple.  
**Contras:** hay que diseñar API + UI de alta; Google path ya existe y hay que no duplicar lógica.

### Variante B — Membership-first + required setup

1. Accept con solo token crea User (sin password) + Membership + sesión.
2. Guard fuerza `/onboarding/credentials` o `/app/cuenta/seguridad` hasta `hasPassword || googleLinked`.
3. Login normal rechaza o redirige a completar setup.

**Pros:** “ya estás dentro” percibido rápido.  
**Contras:** sesión operativa sin segunda factor de posesión más allá del link; permisos del rol invitados activos antes de recovery; peor historia si el email se reenvía o se abre en un café; más guards y estados `ONBOARDING_REQUIRED` en todo el shell. Cercano al “acceso temporal” intuido, pero frágil en B2B multi-tenant.

### Decisión

**Elegir Variante A (Credential-first).** Descartar B como default: el beneficio UX no compensa el modelo de sesión incompleta ni la superficie de authz. Si en el futuro se quiere “entrar ya”, preferir un **setup token** de corta vida (solo rutas `/auth/invitation/.../setup`) en lugar de un access token de negocio.

---

## 5. Propuesta concreta (diseño objetivo)

### 5.1 Usuario nuevo (P1 / P2)

```text
/auth/invitation/:token  (PENDING, sin User)
  ├─ Continuar con Google     → (igual que hoy) ensureUser + accept + session
  └─ Crear contraseña         → form password + confirm
        → POST accept-with-password { token, password, fullName? }
        → User + passwordHash + Membership + session
        → dashboard
```

Copy honesto: «Entrá con Google o creá tu contraseña para unirte a {negocio}.»

### 5.2 Usuario existente (P3 / P4)

```text
/auth/invitation/:token  (PENDING, User existe)
  ├─ Ya tenés cuenta → Iniciar sesión (password o Google)
  └─ Tras auth email-match → Accept → dashboard
```

**Bug a corregir en el mismo epic (no en este doc de solo análisis, pero listado como ticket):**

- Si Google en login ya consumió el invite, `onAuthenticated` no debe volver a `/auth/invitation/:token` cuando el token ya no está PENDING; ir a dashboard (o tratar `INVITATION_NOT_PENDING` + membresía activa como éxito).

### 5.3 Modelo de datos / flags

Reutilizar lo existente:

- `users.passwordHash` nullable → `hasPassword` en `/auth/me`
- `AuthIdentity` Google → `googleLinkedAt`
- Invitation `PENDING | ACCEPTED | EXPIRED | REVOKED`

No inventar `guest_session`. Opcional futuro: `users.requiredActions: string[]` (`SET_PASSWORD`) solo si se elige forzar setup post-Google-only en otros flujos.

### 5.4 Seguridad

- Token invite: un solo uso efectivo (claim atómico como hoy); no reutilizar para set-password genérico tras ACCEPTED.
- Password ≥ 8 (política actual); rate-limit en accept-with-password.
- Email match normalizado (lowercase) en todos los caminos.
- `APP_FRONTEND_URL` correcto en cada entorno.

### 5.5 Producto adyacente (mismo epic o follow-ups)

| Ticket | Prioridad |
| --- | --- |
| Alta con contraseña vía invite (Variante A) | P0 |
| Fix Google + `returnUrl` → no mostrar error post-accept | P0 |
| Copy + CTA honestos en InvitationPage | P0 |
| Reenvío tenant (`POST .../users/invitations/:id/resend`) | P1 |
| Forgot/reset password | P2 (PENDING.md) |

---

## 6. Implicaciones de implementación (cuando se apruebe)

### Backend

- Nuevo use case `AcceptInvitationWithPasswordUseCase` (o extender accept con branch password en body validado).
- Reusar hashing Argon2id existente; TX: User + Invitation ACCEPTED + Membership + Audit + SessionIssuer.
- Contrato en `docs/api-contracts/01-auth.md`.
- Tests int: nuevo sin user; user existente; token expirado; email mismatch; double-submit.

### Frontend

- InvitationPage: form Material (`.fleet-field`) crear contraseña cuando preview indica “sin cuenta” **o** siempre ofrecer crear contraseña y dejar que el API responda `ACCOUNT_EXISTS`.
- Preferible: preview ampliado (`accountExists: boolean`) en `GET /auth/invitations/:token` para ramificar UI sin filtrar emails.
- Login: si `returnUrl` es invite y Google ya aceptó → dashboard.
- No persistir `getRawValue()`; normalizar en payload auth.

### Docs a actualizar al implementar

- [`invitations-and-onboarding.md`](./invitations-and-onboarding.md) (hoy stub “diferido”)
- [`PENDING.md`](../authentication/PENDING.md) (marcar invite tenant + password path)
- [`ACCOUNT_AND_MEMBERS.md`](./ACCOUNT_AND_MEMBERS.md)

---

## 7. Criterios de aceptación del futuro epic

- [ ] Invitado nuevo sin Google completa alta con contraseña y entra al dashboard del negocio.
- [ ] Invitado nuevo con Google sigue funcionando desde InvitationPage.
- [ ] Invitado existente con password acepta sin fricción.
- [ ] Google vía login+returnUrl no muestra error de invite no pendiente.
- [ ] Copy de UI y email alineados con el flujo real.
- [ ] Token consumido no permite segundo alta; reenvio genera token nuevo.
- [ ] Tests unit/int proporcionales; sin “guest JWT” operativo.

---

## 8. Resumen ejecutivo

Hoy KONTI solo aprovisiona invitado nuevo vía Google. «Configurar contraseña» desde el invite **no está implementado**; no es un bug de un endpoint, es un hueco de producto.

La industria resuelve esto con **credential-first** (set password u OAuth con email match) o passwordless, no con sesiones temporales operativas.

**Recomendación KONTI: Variante A — Credential-first**, con fix explícito del redirect Google+`returnUrl`, preview `accountExists`, y tickets P0 listados arriba. Variante B (membresía + forced setup) se descarta como default por riesgo de sesión incompleta en multi-tenant.
