import type { ModuleKey, ProfileWithAccess } from "@/lib/types";

/**
 * Determina si un usuario puede ver un módulo específico del sidebar.
 * - Si el usuario no tiene un perfil de acceso asignado, ve todo lo que su rol base permite
 *   (comportamiento por defecto, retrocompatible).
 * - Si tiene un perfil de acceso, solo ve los módulos marcados como visibles en él.
 */
export function canViewModule(
  profile: ProfileWithAccess | null | undefined,
  moduleKey: ModuleKey | undefined
): boolean {
  if (!moduleKey) return true;
  if (!profile?.access_profile) return true;
  const modules = profile.access_profile.modules as Record<string, boolean> | null;
  return modules?.[moduleKey] !== false;
}
