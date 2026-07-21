# Plan: Perfiles de acceso por módulo (asignables a usuarios)

## Objetivo
Agregar una capa de control de acceso **por módulo** (no por submódulo), como capa adicional a los 5 roles existentes:
- El Admin crea "Perfiles de acceso" con nombre (ej. "Solo Reportes", "Auxiliar de nómina") marcando qué módulos son visibles: **Panel principal, Negocios, Personal, Nómina, Reportes, Tablas maestras, Usuarios y accesos** (7 interruptores, coincide 1:1 con los módulos del sidebar ya reorganizado).
- En **Usuarios**, se asigna (opcionalmente) un perfil de acceso a cada usuario.
- Si un usuario **no tiene perfil asignado**, no cambia nada: sigue viendo todo lo que su rol base ya le permite (retrocompatibilidad total).
- Si tiene perfil, el sidebar solo muestra los módulos marcados como visibles en ese perfil (intersección con lo que el rol ya permitía — nunca amplía permisos más allá del rol).
- Acceso directo por URL a una ruta de un módulo oculto por el perfil también se bloquea (redirige a `/`), igual que ya ocurre con los roles.

## 1. Base de datos
**Tabla `access_profiles`**:
- `id, company_id, name, description, modules jsonb, status, created_at`.
- `modules` = objeto `{ dashboard: bool, negocios: bool, personal: bool, nomina: bool, reportes: bool, tablas_maestras: bool, usuarios: bool }`, default todo `true`.
- RLS: lectura por `company_id`; escritura solo `admin` (mismo patrón que `contract_types`).

**`profiles`**: agregar columna `access_profile_id uuid nullable` FK a `access_profiles` (`on delete set null`).

## 2. Frontend

**`src/lib/types.ts`**:
- `AccessProfile = Tables<"access_profiles">`.
- `MODULE_KEYS` con labels: `{ dashboard: "Panel principal", negocios: "Negocios", personal: "Personal", nomina: "Nómina", reportes: "Reportes", tablas_maestras: "Tablas maestras", usuarios: "Usuarios y accesos" }`.
- `CAN_MANAGE_ACCESS_PROFILES: AppRole[] = ["admin"]`.

**`src/lib/access.ts` (nuevo)**: `canViewModule(profile, moduleKey)` — si `profile.access_profile` es `null`/`undefined` → `true`; si existe → `!!profile.access_profile.modules[moduleKey]`.

**`src/hooks/use-auth.tsx`**: `loadProfile` amplía el `select` a `"*, access_profile:access_profile_id(*)"` para traer el perfil embebido.

**`src/components/master-data/access-profiles-panel.tsx` (nuevo)**: CRUD (tabla + diálogo) con nombre, descripción y 7 checkboxes (uno por módulo), siguiendo el mismo patrón visual de `contract-types-panel.tsx`. Se agrega como nueva pestaña "Perfiles de acceso" en `MasterData.tsx` (solo visible/editable para `admin`).

**`src/pages/Users.tsx`** y **`src/components/users/create-user-dialog.tsx`**: agregar selector "Perfil de acceso (opcional, todos los módulos de su rol si no se asigna)" junto al selector de Rol. Actualiza `profiles.access_profile_id` con `supabase.from("profiles").update(...)`, y en creación se agrega al payload del edge function `create-employee-user` (o se hace un update posterior si el edge function no lo soporta — se revisará el código del function primero).

**`src/components/layout/app-layout.tsx`**: cada `GroupItem`/`LinkItem` de nivel superior recibe un `moduleKey`; `visibleEntries` combina el filtro de rol existente con `canViewModule(profile, entry.moduleKey)`.

**`src/components/layout/role-guard.tsx`**: se le agrega prop opcional `moduleKey`; si `!canViewModule(profile, moduleKey)`, redirige a `/`.

**`src/router.tsx`**: cada ruta pasa su `moduleKey` correspondiente a `RoleGuard` (clientes→negocios, entrevistas/empleados/dotacion/memorandos→personal, programacion/novedades→nomina, reportes→reportes, tablas-maestras→tablas_maestras, usuarios→usuarios).

## Archivos a crear/modificar
- Migración SQL: `access_profiles` + columna `access_profile_id` en `profiles` + RLS.
- `src/lib/types.ts`, `src/lib/access.ts` (nuevo).
- `src/hooks/use-auth.tsx`.
- `src/components/master-data/access-profiles-panel.tsx` (nuevo) + tab en `src/pages/MasterData.tsx`.
- `src/pages/Users.tsx`, `src/components/users/create-user-dialog.tsx`.
- `src/components/layout/app-layout.tsx`, `src/components/layout/role-guard.tsx`, `src/router.tsx`.

## Verificación
- Crear perfil "Solo Reportes" (solo `reportes=true`, resto `false`) y asignarlo a un Coordinador RRHH → en el sidebar solo debe ver Panel principal (si se deja true) y Reportes; al navegar por URL directa a `/clientes` debe redirigir a `/`.
- Un usuario sin perfil asignado sigue viendo exactamente lo mismo que hoy.
- Editar el perfil de acceso de un usuario ya creado y confirmar que el sidebar se actualiza al recargar.
