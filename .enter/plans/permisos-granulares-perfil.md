# Permisos granulares por perfil: módulos → submódulos → CRUD

## Contexto

Hoy los perfiles de acceso (`access_profiles.modules`, jsonb) solo guardan un objeto plano `{ modulo: boolean }` que se usa **solo para ocultar/mostrar módulos en el menú** (`canViewModule`). Las acciones CRUD (crear/editar/eliminar) se controlan exclusivamente por **rol** (`CAN_MANAGE_*` + `CAN_DELETE_RECORDS` sobre `profile.role`), sin que el perfil pueda quitarlas.

El usuario necesita asignar a un perfil, de forma granular y múltiple: **módulos, submódulos y funcionalidades CRUD (ver/crear/editar/eliminar)** por cada opción, y que eso se haga valer.

Acordado con el usuario:
- **Modelo "restringer" (intersección con el rol)**: el perfil solo puede quitar permisos dentro de lo que el rol ya permite; nunca da más. Permite = `rolPermite && perfilPermite`. La RLS por rol queda como respaldo en la BD.
- **4 acciones CRUD**: Ver, Crear, Editar, Eliminar.
- **Alcance**: navegación + rutas (ocultar/bloquear submódulos) + botones CRUD en las páginas principales: Empleados, Clientes, Dotación, Memorandos, Permisos, Liquidación de nómina y Tablas maestras.

No requiere migración: la columna `modules` ya es jsonb flexible; los perfiles viejos (planos `true`) se interpretan como "acceso total" (retrocompatible).

## Modelo de datos (`modules` jsonb)

Estructura nueva (anidada), retrocompatible con el plano:
```
{
  "dashboard": true,                       // link sin submódulos: booleano
  "negocios": {                            // grupo: objeto por submódulo
    "clientes": { "read": true, "create": true, "update": false, "delete": false },
    ...
  },
  "tablas_maestras": { "tablas_maestras": { "read": true, "create": true, "update": true, "delete": false } },
  ...
}
```
- Valor `true`/ausente → acceso total al módulo (retrocompat con perfiles viejos).
- `false` → módulo oculto.
- Objeto → granular por submódulo con las 4 acciones (ausente submódulo o acción → `true`, salvo `false` explícito; mismo criterio `!== false` que hoy).

## Enfoque

### 1. Árbol de permisos + helpers — `src/lib/access.ts` (y tipos en `src/lib/types.ts`)
- En `types.ts`: `export type CrudAction = "read"|"create"|"update"|"delete"; export type CrudActions = Record<CrudAction, boolean>; export type SubmodulePermissions = Record<string, CrudActions>; export type ModuleConfig = boolean | SubmodulePermissions;`
- En `access.ts`:
  - `ACCESS_TREE`: `{ key: ModuleKey; label: string; submodules: { key: string; label: string }[] }[]` (fuente de verdad para el UI). `dashboard`/`reportes` sin submódulos; `tablas_maestras` con un submódulo `tablas_maestras`; los grupos (negocios/personal/nomina/usuarios) con sus submódulos (clientes, cotizaciones, fidelización, contratos, bitácora; entrevistas, empleados, contratos, plan_trabajo, programacion, marcaciones, solicitudes_personal, dotacion, memorandos, permisos; turnos, novedades, liquidacion; usuarios, auditoria).
  - `buildDefaultModules()`: objeto "acceso total" con la estructura anidada (para perfiles nuevos).
  - `canViewModule(profile, moduleKey)` (existe; ajustar para objeto → `true` salvo `false`).
  - `canViewSubmodule(profile, moduleKey, submoduleKey?)`: si no hay submódulo → `canViewModule`; si no hay perfil → `true`; si módulo es booleano → ese valor; si es objeto → `submodule.read !== false`.
  - `can(profile, moduleKey, submoduleKey, action)`: la parte del **perfil** (no del rol). Sin perfil → `true`; módulo `false` → `false`; `true`/ausente → `true`; objeto → `submodule[action] !== false` (ausente → `true`).
- Páginas/RoleGuard/nav combinan `rolPermite && can(...)` o `roles.includes(role) && canViewSubmodule(...)`.

### 2. Panel de perfiles — `src/components/master-data/access-profiles-panel.tsx`
- Estado `modules: Record<ModuleKey, ModuleConfig>` iniciado con `buildDefaultModules()`; al editar, merge con defaults.
- UI en árbol colapsable por módulo:
  - Módulo: checkbox "Visible" + label. Para módulos sin submódulos (dashboard/reportes) solo ese checkbox.
  - Módulos con submódulos: lista de submódulos, cada uno con 4 checkboxes (Ver/Crear/Editar/Eliminar) — multi-selección libre.
  - Helpers locales para leer/escribir `ModuleConfig` (toggle módulo on/off, toggle acción de submódulo).
- `handleSubmit` guarda `{ name, description, modules }` (el jsonb anidado).
- Columna "Módulos visibles" cuenta módulos no-`false` (retrocompatible).

### 3. Navegación — `src/components/layout/app-layout.tsx`
- Agregar `key` a cada hijo de los grupos en `NAV_ENTRIES` y `submoduleKey` a los link-entries que tengan submódulo (ej. `tablas_maestras` → `tablas_maestras`).
- Filtro: link → `roles.includes(role) && canViewSubmodule(profile, moduleKey, entry.submoduleKey)`; hijos de grupo → `child.roles.includes(role) && canViewSubmodule(profile, moduleKey, child.key)`.

### 4. Rutas — `src/components/layout/role-guard.tsx` + `src/router.tsx`
- `RoleGuard`: agregar prop `submoduleKey?`; chequear `canViewSubmodule(profile, moduleKey, submoduleKey)` (caae a `canViewModule` si no viene).
- `router.tsx`: agregar `submoduleKey` a las 7 rutas a restringir (empleados, clientes, dotacion, memorandos, permisos, liquidacion, tablas_maestras).

### 5. Botones CRUD en las páginas principales (modelo `rolPermite && can(...)`)
Para cada página, sumar `&& can(profile, <modulo>, <submodulo>, <accion>)` a los chequeos existentes por rol:
- `src/pages/Employees.tsx` → `(personal, empleados)` en crear/editar/eliminar.
- `src/pages/Clients.tsx` → `(negocios, clientes)`.
- `src/pages/UniformDeliveries.tsx` → `(personal, dotacion)` en generar/manual (crear) y eliminar (el "firmar" queda por rol).
- `src/pages/Memorandos.tsx` (o el archivo del módulo) → `(personal, memorandos)`.
- `src/pages/PermissionRequests.tsx` → `(personal, permisos)`.
- `src/pages/PayrollRuns.tsx` → `(nomina, liquidacion)` en liquidar/reliquidar (crear) y eliminar.
- `src/components/master-data/master-catalog-panel.tsx` → agregar props `moduleKey?`/`submoduleKey?` (default `tablas_maestras`/`tablas_maestras`); crear/editar/eliminar se restringen con `can(...)`. `MasterData.tsx` y `inventory-panel.tsx` pasan el contexto correspondiente.

## Archivos críticos
- `src/lib/types.ts` — tipos `CrudActions`, `ModuleConfig`
- `src/lib/access.ts` — `ACCESS_TREE`, `buildDefaultModules`, `canViewSubmodule`, `can`
- `src/components/master-data/access-profiles-panel.tsx` — UI en árbol
- `src/components/layout/app-layout.tsx` — `key`/`submoduleKey` en NAV + filtro
- `src/components/layout/role-guard.tsx` — prop `submoduleKey`
- `src/router.tsx` — `submoduleKey` en 7 rutas
- `src/pages/{Employees,Clients,UniformDeliveries,Memorandos,PermissionRequests,PayrollRuns}.tsx`
- `src/components/master-data/master-catalog-panel.tsx` (+ `MasterData.tsx`, `inventory-panel.tsx`)

## Patrones a reutilizar
- `canViewModule` (patrón `!== false` retrocompatible).
- `CAN_MANAGE_*`/`CAN_DELETE_RECORDS` (rol) combinados con `&& can(...)`.
- `NAV_ENTRIES` (estructura de módulos/submódulos y `roles`).
- `Checkbox`/`Dialog` del design system para el árbol de selección.

## Implementation checklist
- [done] `types.ts`: tipos `CrudAction`, `CrudActions`, `SubmodulePermissions`, `ModuleConfig`.
- [done] `access.ts`: `ACCESS_TREE` (módulos + submódulos + labels).
- [done] `access.ts`: `buildDefaultModules()` y helpers `canViewSubmodule` + `can` (retrocompatibles).
- [done] `access-profiles-panel.tsx`: estado anidado + UI árbol con 4 toggles CRUD por submódulo.
- [done] `access-profiles-panel.tsx`: guardar `modules` anidado y mostrar conteo retrocompatible.
- [done] `app-layout.tsx`: `key`/`submoduleKey` en NAV_ENTRIES + filtro por `canViewSubmodule`.
- [done] `role-guard.tsx`: prop `submoduleKey` + `canViewSubmodule`.
- [done] `router.tsx`: `submoduleKey` en las rutas (empleados, clientes, contratos, dotacion, memorandos, permisos, liquidacion, tablas_maestras).
- [done] `Employees.tsx`: crear/editar/eliminar con `&& can('personal','empleados',accion)`.
- [done] `Clients.tsx`: con `&& can('negocios','clientes',accion)`.
- [done] `UniformDeliveries.tsx`: generar/manual y eliminar con `&& can('personal','dotacion',accion)`.
- [done] `Memos.tsx`: crear (canCreate) / compromiso (canEdit) / eliminar; layout y firma por rol.
- [done] `PermissionRequests.tsx`: crear (canCreate) / aprobar (update) / eliminar.
- [done] `PayrollRuns.tsx`: liquidar/eliminar con `&& can('nomina','liquidacion',accion)`.
- [done] `master-catalog-panel.tsx`: props `moduleKey`/`submoduleKey` + `&& can(...)` en crear/editar/eliminar; contexto pasado desde `MasterData.tsx` (default) e `inventory-panel.tsx` (`personal`/`dotacion`).

## Verification checklist
- [manual] Crear un perfil nuevo: por defecto "acceso total"; al desmarcar "Eliminar" de Empleados, un usuario con ese perfil (coordinador_rrhh) ya no ve el botón eliminar en Empleados, aunque su rol lo permita.
- [manual] Desmarcar "Crear" de Clientes oculta el botón "Nuevo cliente"; marcarlo lo vuelve a mostrar.
- [manual] Desmarcar el submódulo "Dotación" (Ver) oculta la entrada del menú y bloquea `/dotacion` por URL.
- [manual] Desmarcar todo el módulo "Nómina" oculta el grupo en el menú y bloquea `/nomina/liquidacion`.
- [manual] Un usuario SIN perfil asignado sigue viendo todo lo que su rol permite (retrocompat).
- [manual] Un perfil viejo (plano `true`) se abre en el editor y se interpreta como acceso total sin perder datos.
- [manual] Admin (rol que permite todo) con un perfil restrictivo: los botones se ocultan según el perfil (intersección: el perfil nunca da más que el rol).
- [manual] En Tablas maestras, desmarcar "Crear" oculta los botones "Nuevo registro" del `MasterCatalogPanel`.
- [pending-build] `pnpm run build` y lint sin errores.
