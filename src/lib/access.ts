import type {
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
 * visibilidad (booleano). tablas_maestras se modela con un submódulo
 * homónimo para poder parametrizar su CRUD.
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
      { key: "bitacora", label: "Bitácora" },
    ],
  },
  {
    key: "personal",
    label: "Personal",
    submodules: [
      { key: "entrevistas", label: "Entrevistas" },
      { key: "empleados", label: "Empleados" },
      { key: "contratos", label: "Contratos" },
      { key: "plan_trabajo", label: "Plan de trabajo" },
      { key: "programacion", label: "Programación" },
      { key: "marcaciones", label: "Marcaciones" },
      { key: "solicitudes_personal", label: "Solicitud de personal" },
      { key: "dotacion", label: "Dotación" },
      { key: "memorandos", label: "Memorandos" },
      { key: "permisos", label: "Permisos" },
    ],
  },
  {
    key: "nomina",
    label: "Nómina",
    submodules: [
      { key: "turnos", label: "Turnos" },
      { key: "novedades", label: "Novedades" },
      { key: "liquidacion", label: "Liquidación" },
    ],
  },
  { key: "reportes", label: "Reportes", submodules: [] },
  {
    key: "tablas_maestras",
    label: "Tablas maestras",
    submodules: [{ key: "tablas_maestras", label: "Tablas maestras" }],
  },
  {
    key: "usuarios",
    label: "Usuarios y accesos",
    submodules: [
      { key: "usuarios", label: "Usuarios" },
      { key: "auditoria", label: "Log de auditoría" },
    ],
  },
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
 * Determina si un usuario puede ver un módulo del sidebar.
 * - Sin perfil asignado → ve todo lo que su rol permite (retrocompatible).
 * - Con perfil → solo módulos no desactivados explícitamente.
 */
export function canViewModule(
  profile: ProfileWithAccess | null | undefined,
  moduleKey: ModuleKey | undefined
): boolean {
  if (!moduleKey) return true;
  if (!profile?.access_profile) return true;
  const raw = (profile.access_profile.modules as Record<string, unknown> | null)?.[moduleKey];
  return moduleConfigOf(raw, moduleKey) !== false;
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
  if (!submoduleKey || !profile?.access_profile) return true;
  const raw = (profile.access_profile.modules as Record<string, unknown> | null)?.[moduleKey];
  const cfg = moduleConfigOf(raw, moduleKey);
  if (cfg === true || cfg === false) return cfg;
  const sub = cfg[submoduleKey];
  if (!sub) return true;
  return sub.read !== false;
}

/**
 * Parte del **perfil** de un permiso CRUD (no del rol). Las páginas combinan
 * `rolPermite && can(...)`. Sin perfil → `true` (no restringe). Ausente o
 * `true` → `true`; `false` explícito → `false`.
 */
export function can(
  profile: ProfileWithAccess | null | undefined,
  moduleKey: ModuleKey,
  submoduleKey: string,
  action: CrudAction
): boolean {
  if (!profile?.access_profile) return true;
  const raw = (profile.access_profile.modules as Record<string, unknown> | null)?.[moduleKey];
  const cfg = moduleConfigOf(raw, moduleKey);
  if (cfg === true) return true;
  if (cfg === false) return false;
  const sub = cfg[submoduleKey];
  if (!sub) return true;
  return sub[action] !== false;
}
