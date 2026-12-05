/**
 * Tipos de sesión portal (JWT + respuestas de use case).
 */

export interface PortalAccessClaims {
  typ: 'portal';
  businessId: string;
  customerId: string;
  vehicleId: string;
  plate: string;
}

export interface PortalSessionVehicleSummary {
  id: string;
  businessId: string;
  businessName: string;
  plate: string;
  brand: string;
  line: string;
}

export interface PortalSessionResult {
  accessToken: string;
  expiresIn: number;
  vehicle: PortalSessionVehicleSummary;
}

export interface PortalMatchOption {
  businessId: string;
  businessName: string;
  vehicleId: string;
  plate: string;
  brand: string;
  line: string;
}

export type CreatePortalSessionResult =
  | PortalSessionResult
  | { matches: PortalMatchOption[] };

/** TTL access portal (segundos). */
export const PORTAL_TOKEN_EXPIRES_SEC = 3600;
