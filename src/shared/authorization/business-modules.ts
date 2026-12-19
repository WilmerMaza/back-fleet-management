/**
 * Catálogo canónico de módulos de negocio KONTI y su relación con permisos.
 *
 * Agrupa cada módulo bajo su línea estratégica (`gestion`, `comercio`,
 * `conecta`, `inteligencia`) según `docs/estrategia/01-vision-y-lineas-de-negocio.md`.
 *
 * Centraliza la resolución pura de módulos efectivos (`plan ∪ overrides`) y
 * el filtrado de permisos para `AccessSessionService` y `SessionIssuer`.
 */

export type BusinessLineId = 'gestion' | 'comercio' | 'conecta' | 'inteligencia';

export const BUSINESS_MODULE_CODES = [
  'customers',
  'vehicles',
  'service_catalog',
  'orders',
  'users_roles',
  'fleets',
  'maintenance',
  'inventory',
  'suppliers',
  'sales',
  'loyalty',
  'branding',
] as const;

export type BusinessModuleCode = (typeof BUSINESS_MODULE_CODES)[number];

export interface BusinessModuleDefinition {
  code: BusinessModuleCode;
  name: string;
  description: string;
  lineId: BusinessLineId;
  isCore: boolean;
}

export const BUSINESS_MODULES_CATALOG: readonly BusinessModuleDefinition[] = [
  {
    code: 'customers',
    name: 'Clientes',
    description: 'Directorio y gestión de clientes del taller.',
    lineId: 'gestion',
    isCore: true,
  },
  {
    code: 'vehicles',
    name: 'Vehículos',
    description: 'Registro de vehículos, historial y kilometraje.',
    lineId: 'gestion',
    isCore: true,
  },
  {
    code: 'service_catalog',
    name: 'Catálogo de servicios',
    description: 'Tipos de servicio y tarifas del negocio.',
    lineId: 'gestion',
    isCore: true,
  },
  {
    code: 'orders',
    name: 'Órdenes de trabajo',
    description: 'Creación, seguimiento y cierre de órdenes de servicio.',
    lineId: 'gestion',
    isCore: true,
  },
  {
    code: 'users_roles',
    name: 'Usuarios y roles',
    description: 'Administración de miembros, invitaciones y permisos.',
    lineId: 'gestion',
    isCore: true,
  },
  {
    code: 'maintenance',
    name: 'Mantenimiento',
    description: 'Alertas y programación de mantenimientos preventivos.',
    lineId: 'gestion',
    isCore: false,
  },
  {
    code: 'fleets',
    name: 'Flotas',
    description: 'Agrupación y seguimiento de flotas corporativas.',
    lineId: 'gestion',
    isCore: false,
  },
  {
    code: 'inventory',
    name: 'Inventario',
    description: 'Productos, stock, movimientos, categorías y marcas.',
    lineId: 'gestion',
    isCore: false,
  },
  {
    code: 'suppliers',
    name: 'Proveedores',
    description: 'Directorio de proveedores y recepciones de compra.',
    lineId: 'gestion',
    isCore: false,
  },
  {
    code: 'sales',
    name: 'Ventas directas',
    description: 'Venta directa de mostrador con descuento de stock.',
    lineId: 'gestion',
    isCore: false,
  },
  {
    code: 'loyalty',
    name: 'Fidelización',
    description: 'Programas de sellos, tarjetas, visitas y recompensas.',
    lineId: 'gestion',
    isCore: false,
  },
  {
    code: 'branding',
    name: 'Marca blanca',
    description: 'Personalización de nombre, colores y logo del negocio.',
    lineId: 'gestion',
    isCore: false,
  },
];

export const CORE_MODULE_CODES: readonly BusinessModuleCode[] = BUSINESS_MODULES_CATALOG
  .filter((m) => m.isCore)
  .map((m) => m.code);

const VALID_MODULE_SET = new Set<string>(BUSINESS_MODULE_CODES);
const CORE_MODULE_SET = new Set<string>(CORE_MODULE_CODES);

export function isValidBusinessModuleCode(code: string): code is BusinessModuleCode {
  return VALID_MODULE_SET.has(code);
}

export function isCoreBusinessModule(code: string): boolean {
  return CORE_MODULE_SET.has(code);
}

export interface ModuleOverrideEntry {
  moduleCode: string;
  enabled: boolean;
}

/**
 * Calcula los módulos efectivos de un negocio:
 * `(core ∪ módulos del plan ∪ overrides enabled=true) \ overrides enabled=false`.
 * Los módulos core vienen activos por defecto, pero pueden deshabilitarse
 * puntualmente por negocio mediante un override explícito (`enabled: false`).
 */
export function computeEffectiveModules(
  planModules: readonly string[],
  overrides: readonly ModuleOverrideEntry[],
): BusinessModuleCode[] {
  const effective = new Set<BusinessModuleCode>(CORE_MODULE_CODES);

  for (const mod of planModules) {
    if (isValidBusinessModuleCode(mod)) {
      effective.add(mod);
    }
  }

  for (const ov of overrides) {
    if (!isValidBusinessModuleCode(ov.moduleCode)) {
      continue;
    }
    if (ov.enabled) {
      effective.add(ov.moduleCode);
    } else {
      effective.delete(ov.moduleCode);
    }
  }

  return BUSINESS_MODULE_CODES.filter((code) => effective.has(code));
}

const PERMISSION_PREFIX_TO_MODULE: ReadonlyArray<{ prefix: string; module: BusinessModuleCode }> = [
  { prefix: 'customers.', module: 'customers' },
  { prefix: 'vehicles.', module: 'vehicles' },
  { prefix: 'fleets.', module: 'fleets' },
  { prefix: 'service_catalog.', module: 'service_catalog' },
  { prefix: 'orders.', module: 'orders' },
  { prefix: 'maintenance.', module: 'maintenance' },
  { prefix: 'inventory.', module: 'inventory' },
  { prefix: 'suppliers.', module: 'suppliers' },
  { prefix: 'sales.', module: 'sales' },
  { prefix: 'loyalty.', module: 'loyalty' },
  { prefix: 'settings.branding', module: 'branding' },
  { prefix: 'users.', module: 'users_roles' },
  { prefix: 'roles.', module: 'users_roles' },
];

export function moduleForPermission(permissionCode: string): BusinessModuleCode | null {
  for (const entry of PERMISSION_PREFIX_TO_MODULE) {
    if (permissionCode === entry.prefix || permissionCode.startsWith(entry.prefix)) {
      return entry.module;
    }
  }
  return null;
}

/**
 * Filtra permisos de negocio conservando solo los que pertenecen a módulos
 * habilitados (o permisos sin módulo asociado, p. ej. `platform.*`).
 */
export function filterPermissionsByModules(
  permissions: readonly string[],
  enabledModules: readonly BusinessModuleCode[],
): string[] {
  const allowed = new Set<string>(enabledModules);
  return permissions.filter((code) => {
    const mod = moduleForPermission(code);
    return mod === null || allowed.has(mod);
  });
}
