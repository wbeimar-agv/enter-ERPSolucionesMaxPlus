import type {
  AppRole,
  CrudAction,
  CrudActions,
  ModuleConfig,
  ModuleKey,
  ProfileWithAccess,
  SubmodulePermissions,
} from "@/lib/types";

/**
 * Árbol de permisos: fuente de verdad para el editor de perfiles y las
 * etiquetas. Los módulos sin submódulos (dashboard, reportes) son solo
 * visibilidad (booleano). `tablas_maestras` se desglosa en un submódulo por
 * sub-pestaña del catálogo, para que cada grupo de tablas maestras pueda
 * parametrizarse de forma independiente (ver/crear/editar/eliminar).
 */
export interface SubmoduleNode {
  key: string;
  label: string;
}
export interface ModuleNode {
  key: ModuleKey;
  label: string;
  submodules: SubmoduleNode[];
}

export const ACCESS_TREE: ModuleNode[] = [
  { key: "dashboard", label: "Panel principal", submodules: [] },
  {
    key: "negocios",
    label: "Negocios",
    submodules: [
      { key: "clientes", label: "Clientes" },
      { key: "cotizaciones", label: "Cotizaciones" },
      { key: "fidelizacion", label: "Fidelización" },
      { key: "contratos", label: "Contratos" },
    ],
  },
  {
    key: "personal",
    label: "Personal",
    submodules: [
      { key: "entrevistas", label: "Entrevistas" },
      { key: "empleados", label: "Empleados" },
      { key: "dotacion", label: "Dotación" },
      { key: "contratos", label: "Contratos" },
      { key: "memorandos", label: "Memorandos" },
      { key: "banco_hojas_vida", label: "Banco CV" },
    ],
  },
  {
    key: "operacion",
    label: "Operación",
    submodules: [
      { key: "plan_trabajo", label: "Plan de trabajo" },
      { key: "bitacora", label: "Bitácora" },
      { key: "marcaciones", label: "Marcaciones" },
      { key: "novedades_asistencia", label: "Novedades de asistencia" },
      { key: "monitoreo", label: "Monitoreo en vivo" },
      { key: "cierre_asistencia", label: "Cierre e informes" },
      { key: "prefacturacion", label: "Prefacturación" },
      { key: "solicitudes_personal", label: "Solicitud de personal" },
    ],
  },
  {
    key: "sgsst",
    label: "SGSST",
    submodules: [
      { key: "encuestas", label: "Encuestas" },
      { key: "induccion", label: "Inducción" },
    ],
  },
  {
    key: "nomina",
    label: "Nómina",
    submodules: [
      { key: "turnos", label: "Turnos" },
      { key: "novedades", label: "Novedades" },
      { key: "liquidacion", label: "Liquidación" },
      { key: "reporte_pago_banco", label: "Reporte pago/banco" },
      { key: "nomina_electronica", label: "Nómina electrónica" },
      { key: "homologacion", label: "Homologación DIAN" },
    ],
  },
  { key: "reportes", label: "Reportes", submodules: [] },
  { key: "scorecard", label: "Balanced Scorecard", submodules: [] },
  {
    key: "facturacion",
    label: "Facturación",
    submodules: [
      { key: "config_dian", label: "Configuración DIAN" },
      { key: "habilitacion_dian", label: "Habilitación DIAN" },
      { key: "conceptos", label: "Conceptos e impuestos" },
      { key: "facturas", label: "Facturas" },
      { key: "cartera", label: "Cartera" },
      { key: "cobranza", label: "Cobranza" },
      { key: "pagos", label: "Pagos" },
    ],
  },
  {
    key: "costeo",
    label: "Costeo",
    submodules: [
      { key: "hoja_costeo", label: "Costeo por cargo" },
    ],
  },
  {
    key: "tablas_maestras",
    label: "Tablas maestras",
    submodules: [
      { key: "seguridad_social", label: "Seguridad social" },
      { key: "ubicacion", label: "Ubicación" },
      { key: "clientes", label: "Clientes" },
      { key: "empleados", label: "Empleados" },
      { key: "contratos", label: "Contratos" },
      { key: "inventario", label: "Inventario" },
      { key: "nomina", label: "Nómina" },
      { key: "entrevistas", label: "Entrevista" },
      { key: "mi_empresa", label: "Mi empresa" },
    ],
  },
  {
    key: "usuarios",
    label: "Usuarios y accesos",
    submodules: [
      { key: "usuarios", label: "Usuarios" },
      { key: "auditoria", label: "Log de auditoría" },
    ],
  },
  { key: "empresas_especial", label: "Empresas especial", submodules: [] },
];

const FULL_ACTIONS: CrudActions = { read: true, create: true, update: true, delete: true };

/** Submódulos de un módulo según el árbol (vacío para link-módulos). */
export function submodulesOf(moduleKey: ModuleKey): SubmoduleNode[] {
  return ACCESS_TREE.find((m) => m.key === moduleKey)?.submodules ?? [];
}

/** Estructura por defecto "acceso total" para un perfil nuevo (anidada). */
export function buildDefaultModules(): Record<ModuleKey, ModuleConfig> {
  const out = {} as Record<ModuleKey, ModuleConfig>;
  for (const m of ACCESS_TREE) {
    if (m.submodules.length === 0) {
      out[m.key] = true;
    } else {
      const subs: SubmodulePermissions = {};
      for (const s of m.submodules) subs[s.key] = { ...FULL_ACTIONS };
      out[m.key] = subs;
    }
  }
  return out;
}

/** Lee la config de un módulo desde el jsonb crudo (coerce tipos). */
function moduleConfigOf(
  raw: unknown,
  moduleKey: ModuleKey
): ModuleConfig {
  const hasSubs = submodulesOf(moduleKey).length > 0;
  if (raw == null) return true;
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "object" && !hasSubs) return true; // objeto en un link-módulo → total
  return raw as SubmodulePermissions;
}

/**
 * Resuelve la configuración de módulos efectiva para un usuario:
 * 1. Si tiene perfil de acceso personal → usa ese (autoritativo).
 * 2. Si no, pero tiene role_modules_config → usa esa.
 * 3. Si no, null (fallback a arrays hardcodeados CAN_MANAGE_*).
 */
function resolveModuleConfig(
  profile: ProfileWithAccess | null | undefined
): Record<string, unknown> | null {
  if (!profile) return null;
  if (profile.access_profile) {
    return (profile.access_profile.modules as Record<string, unknown> | null) ?? null;
  }
  return profile.role_modules_config ?? null;
}

/**
 * Indica si el usuario tiene una configuración de módulos personalizada
 * (perfil de acceso o rol personalizado). Cuando es true, la autoridad para
 * ver/ocultar entradas del menú es la configuración de módulos, no el rol base.
 */
export function hasCustomModuleConfig(
  profile: ProfileWithAccess | null | undefined
): boolean {
  if (!profile) return false;
  return !!(profile.access_profile || profile.role_modules_config);
}

/**
 * Determina si un usuario puede ver un módulo del sidebar.
 * - Sin perfil asignado ni role_modules → ve todo lo que su rol permite (retrocompatible).
 * - Con perfil personal → solo módulos no desactivados explícitamente.
 * - Con role_modules (sin perfil personal) → solo módulos no desactivados en la config del rol.
 */
export function canViewModule(
  profile: ProfileWithAccess | null | undefined,
  moduleKey: ModuleKey | undefined
): boolean {
  if (!moduleKey) return true;
  const config = resolveModuleConfig(profile);
  if (!config) return true;
  return moduleConfigOf(config[moduleKey], moduleKey) !== false;
}

/**
 * Determina si un usuario puede ver un submódulo (entrada del menú / ruta).
 * Si no hay submódulo, cae a `canViewModule`.
 */
export function canViewSubmodule(
  profile: ProfileWithAccess | null | undefined,
  moduleKey: ModuleKey | undefined,
  submoduleKey?: string
): boolean {
  if (!moduleKey) return true;
  if (!canViewModule(profile, moduleKey)) return false;
  const config = resolveModuleConfig(profile);
  if (!config || !submoduleKey) return true;
  const cfg = moduleConfigOf(config[moduleKey], moduleKey);
  if (cfg === true || cfg === false) return cfg;
  const sub = cfg[submoduleKey];
  if (!sub) return true;
  return sub.read !== false;
}

/**
 * Parte del **perfil o config de rol** de un permiso CRUD. Sin perfil ni role_modules → `true`
 * (no restringe; el rol lo controlan los arrays hardcodeados). Ausente o `true` → `true`;
 * `false` explícito → `false`.
 */
export function can(
  profile: ProfileWithAccess | null | undefined,
  moduleKey: ModuleKey,
  submoduleKey: string,
  action: CrudAction
): boolean {
  const config = resolveModuleConfig(profile);
  if (!config) return true;
  const cfg = moduleConfigOf(config[moduleKey], moduleKey);
  if (cfg === true) return true;
  if (cfg === false) return false;
  const sub = cfg[submoduleKey];
  if (!sub) return true;
  return sub[action] !== false;
}

/**
 * ¿El usuario está autorizado por una lista de roles `roles`?
 * - Sin perfil de acceso ni role_modules: el rol del usuario debe estar en la lista (techo del rol).
 * - Con perfil de acceso asignado: el perfil es autoritativo y toma prioridad sobre el rol,
 *   así que se omite el techo del rol (true). La acción concreta (crear/editar/eliminar) la
 *   decide `can()` según lo que el perfil tenga seleccionado.
 * - Con role_modules (sin perfil personal): la config del rol es autoritativa, así que se omite
 *   el techo del rol (true). La acción concreta la decide `can()`. RLS sigue siendo el techo final.
 */
export function roleAllows(
  profile: ProfileWithAccess | null | undefined,
  roles: readonly string[]
): boolean {
  if (!profile) return false;
  if (profile.access_profile) return true;
  if (profile.role_modules_config) return true;
  return roles.includes(profile.role);
}

export interface MasterCrudFlags {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

/**
 * Banderas CRUD de una tabla/sub-pestaña maestra combinando rol y perfil.
 * `manageRoles` habilita crear/editar; `deleteRoles` habilita eliminar (si no
 * se pasa, toma `manageRoles`, para paneles donde eliminar comparte el mismo
 * rol que gestionar). La capa de perfil solo restringe (intersección con rol).
 */
export function masterCrudFlags(
  profile: ProfileWithAccess | null | undefined,
  moduleKey: ModuleKey,
  submoduleKey: string,
  manageRoles: readonly AppRole[],
  deleteRoles?: readonly AppRole[]
): MasterCrudFlags {
  const hasProfile = !!profile?.access_profile;
  const hasRoleConfig = !!profile?.role_modules_config;
  const roleManage = profile ? manageRoles.includes(profile.role) : false;
  const roleDelete = profile ? (deleteRoles ?? manageRoles).includes(profile.role) : false;
  // Con perfil asignado o config de rol, esa capa es autoritativa para crear/editar
  // (prioridad sobre los arrays hardcodeados). can() decide la acción concreta.
  const manageAllowed = hasProfile || hasRoleConfig || roleManage;
  const deleteAllowed = hasProfile || hasRoleConfig || roleDelete;
  return {
    canCreate: manageAllowed && can(profile, moduleKey, submoduleKey, "create"),
    canEdit: manageAllowed && can(profile, moduleKey, submoduleKey, "update"),
    canDelete: deleteAllowed && can(profile, moduleKey, submoduleKey, "delete"),
  };
}
