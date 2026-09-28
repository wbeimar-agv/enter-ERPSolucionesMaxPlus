# Roles configurables con permisos por módulo (alineados con perfiles de acceso)

## Contexto

Actualmente los roles del sistema (`admin`, `director_operativo`, `coordinador_rrhh`, `supervisor`, `empleado`) tienen permisos **hardcodeados** en `src/lib/types.ts` como arrays `CAN_MANAGE_*` (ej. `CAN_MANAGE_CLIENTS = ["admin", "director_operativo", "coordinador_rrhh"]`). No se pueden editar desde la interfaz.

Los **perfiles de acceso** (`access_profiles`), en cambio, son configurables: cada perfil tiene un JSONB `modules` que define qué módulos/submódulos y acciones CRUD permite. Se editan con un editor visual en la pestaña "Perfiles".

El usuario quiere poder **editar los roles** para que coincidan o vayan de la mano con los perfiles de acceso: configurar qué módulos y acciones CRUD tiene cada rol, usando el mismo editor visual que los perfiles de acceso.

## Enfoque

Crear una tabla `role_modules` que almacena la configuración de módulos por rol (mismo formato JSONB que `access_profiles.modules`). Cuando un usuario **no tiene** un perfil de acceso personal asignado, su rol usa esta configuración para determinar qué módulos/submódulos/acciones puede ver y ejecutar. Cuando **sí tiene** un perfil de acceso personal, este toma prioridad (comportamiento actual sin cambios).

### Arquitectura de permisos (capas, de techo a piso):
1. **RLS en la BD** — techo final (sin cambios)
2. **Perfil de acceso personal** (`profiles.access_profile_id`) — si asignado, es autoritativo (sin cambios)
3. **Configuración del rol** (`role_modules.modules`) — NUEVO: si no hay perfil personal, restringe módulos/CRUD del rol
4. **Arrays hardcodeados `CAN_MANAGE_*`** — fallback si no hay config de rol (sin cambios, compatibilidad)

## Cambios

### 1. Migración: tabla `role_modules`
- Tabla: `role_modules` (`role` text PK check app_role, `modules` jsonb NOT NULL default '{}', `company_id` uuid default get_current_company_id, `updated_at` timestamptz default now())
- RLS habilitada: solo admin puede select/insert/update
- Seed inicial: insertar configs por defecto para cada rol basadas en los arrays `CAN_MANAGE_*` actuales (admin = todo; director_operativo = negocios+personal+nomina+reportes+operacion; coordinador_rrhh = personal+nomina+reportes+tablas_maestras; supervisor = personal+operacion limitado; empleado = personal+operacion muy limitado)
- `notify pgrst, 'reload schema'`

### 2. Tipo `ProfileWithAccess` (`src/lib/types.ts`)
- Añadir campo opcional: `role_modules_config?: Record<string, unknown> | null`
- Es el JSONB `modules` de `role_modules` para el rol del usuario, cargado en `loadProfile`

### 3. Hook `useAuth` (`src/hooks/use-auth.tsx`)
- En `loadProfile`, después de cargar el perfil, hacer un segundo fetch de `role_modules` para el `role` del usuario y adjuntarlo al perfil como `role_modules_config`
- Si no hay fila en `role_modules` para ese rol, `role_modules_config` queda `null` (fallback a arrays hardcodeados)

### 4. Sistema de permisos (`src/lib/access.ts`)
Actualizar las funciones para que, cuando no hay perfil de acceso personal pero sí hay `role_modules_config`, usen esa configuración:

- `canViewModule(profile, moduleKey)`: si no hay `access_profile` pero hay `role_modules_config`, verificar el módulo en `role_modules_config`
- `canViewSubmodule(profile, moduleKey, submoduleKey)`:同理
- `can(profile, moduleKey, submoduleKey, action)`: si no hay `access_profile` pero hay `role_modules_config`, verificar la acción CRUD
- `roleAllows(profile, roles[])`: si no hay `access_profile` pero hay `role_modules_config`, retornar `true` (la restricción la hace `can()`)
- Extraer helper `resolveModuleConfig(profile)` que retorna la config efectiva: `access_profile.modules` si hay perfil personal, sino `role_modules_config` si existe, sino `null`

### 5. Panel de Roles editable (`src/components/master-data/roles-panel.tsx`)
- Reescribir para que sea un panel CRUD completo, reutilizando el mismo patrón del editor de módulos/submódulos/CRUD de `access-profiles-panel.tsx`
- Por cada rol (admin, director_operativo, coordinador_rrhh, supervisor, empleado):
  - Mostrar nombre del rol + descripción + badge con módulos visibles
  - Botón editar que abre un diálogo con el editor de módulos (mismo UI que AccessProfilesPanel: checkboxes por módulo, expandir submódulos, checkboxes CRUD)
  - Al guardar, hace upsert en `role_modules`
- El rol `admin` se puede editar pero su configuración por defecto es "todo permitido"

## Archivos a modificar

| Archivo | Cambio |
|---|---|
| `supabase/migrations/migration_*` | Nueva migración: tabla `role_modules` + RLS + seed |
| `src/lib/types.ts` | Añadir `role_modules_config` a `ProfileWithAccess` |
| `src/hooks/use-auth.tsx` | Cargar `role_modules` en `loadProfile` |
| `src/lib/access.ts` | Actualizar `can`, `canViewModule`, `canViewSubmodule`, `roleAllows` |
| `src/components/master-data/roles-panel.tsx` | Reescribir como panel editable con editor de módulos |

## Funciones/patrones reutilizables

- `ACCESS_TREE`, `buildDefaultModules()`, `submodulesOf()` de `src/lib/access.ts` — estructura de módulos
- Editor de módulos/submódulos/CRUD de `access-profiles-panel.tsx` — mismo patrón de UI
- `readModuleConfig()` de `access-profiles-panel.tsx` — normalización del JSONB
- `CRUD_ACTIONS`, `FULL_ACTIONS` — constantes compartibles

## Implementation checklist

- [ ] Migración: crear tabla `role_modules` con RLS (admin select/insert/update) y seed inicial para los 5 roles
- [ ] `src/lib/types.ts`: añadir `role_modules_config?: Record<string, unknown> | null` a `ProfileWithAccess`
- [ ] `src/hooks/use-auth.tsx`: en `loadProfile`, fetch de `role_modules` para el rol del usuario y adjuntar como `role_modules_config`
- [ ] `src/lib/access.ts`: extraer `resolveModuleConfig(profile)` que retorna config efectiva (access_profile.modules → role_modules_config → null)
- [ ] `src/lib/access.ts`: actualizar `can()` para usar `resolveModuleConfig` cuando no hay access_profile
- [ ] `src/lib/access.ts`: actualizar `canViewModule()` y `canViewSubmodule()` igual
- [ ] `src/lib/access.ts`: actualizar `roleAllows()` para retornar true cuando hay role_modules_config
- [ ] `src/components/master-data/roles-panel.tsx`: reescribir con editor de módulos por rol (diálogo con checkboxes módulo/submódulo/CRUD)
- [ ] `tsc --noEmit` sin errores
- [ ] `pnpm run build` sin errores

## Verification checklist

- [ ] Un usuario sin perfil de acceso personal y con rol `supervisor` solo ve los módulos configurados en `role_modules` para supervisor
- [ ] Al editar la config del rol `supervisor` (quitar módulo "negocios"), un usuario con ese rol deja de ver "Negocios" en el sidebar
- [ ] Un usuario con perfil de acceso personal sigue usando su perfil (no se ve afectado por la config del rol)
- [ ] Un usuario admin sin cambios en `role_modules` sigue viendo todo (seed = todo permitido)
- [ ] Si no hay fila en `role_modules` para un rol, el comportamiento es el anterior (arrays hardcodeados)
- [ ] El editor de roles muestra los mismos módulos/submódulos/CRUD que el editor de perfiles de acceso
