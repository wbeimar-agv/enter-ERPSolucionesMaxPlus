# Plan: Perfiles de acceso configurables + Log transaccional de auditoría

## Contexto
Se agregan dos capacidades transversales de administración:
1. **Perfiles de acceso**: una tabla maestra donde el Admin crea "perfiles" (ej. "Auxiliar RRHH", "Auditor externo") con permisos Ver/Gestionar por módulo, y los asigna a usuarios como **capa adicional** a los 5 roles base existentes (Admin, Director Operativo, Coordinador RRHH, Supervisor, Empleado). Los roles base siguen protegiendo los datos a nivel de RLS (no se tocan las ~70 políticas existentes); el perfil de acceso solo afina/restringe qué ve cada usuario dentro de lo que su rol ya permite — es un refinamiento de UI + una segunda verificación en frontend, nunca una ampliación de permisos más allá del rol base.
2. **Log transaccional (auditoría)**: registra automáticamente quién modificó qué registro y cuándo, en las tablas principales de negocio, con una página de consulta filtrable solo para Admin.

## 1. Base de datos

**Tabla `access_profiles`** (perfiles de acceso configurables):
- `id, company_id, name, description, permissions jsonb, status, created_at`.
- `permissions` es un objeto `{ modulo: { view: bool, manage: bool } }` para los módulos: `employees, clients, assignments, payroll, uniforms, memos, contracts, interviews, master_data, reports, users`.
- RLS: mismo patrón que otras tablas maestras — lectura por `company_id`, escritura solo `admin`.

**`profiles`**: agregar columna `access_profile_id uuid nullable` FK a `access_profiles`. Si es `null`, el usuario ve todo lo que su rol base ya permitía (comportamiento actual sin cambios, retrocompatible).

**Tabla `audit_log`** (log transaccional):
- `id, company_id, user_id, user_name (snapshot), table_name, record_id, action (INSERT/UPDATE/DELETE), old_data jsonb, new_data jsonb, created_at`.
- RLS: solo lectura para `admin`.
- Función `process_audit_log()` + trigger genérico `AFTER INSERT OR UPDATE OR DELETE` aplicado a las tablas de negocio principales: `employees, clients, assignments, payroll_events, uniform_deliveries, memos, client_contracts, employee_contracts, interviews`.

## 2. Frontend

**Tablas Maestras → nueva pestaña "Perfiles de acceso"**: panel dedicado `access-profiles-panel.tsx` con formulario de nombre/descripción y una matriz de checkboxes (módulo × Ver/Gestionar), similar en estructura a `contract-types-panel.tsx` (checklist de campos).

**Usuarios (`Users.tsx`)**: se agrega un selector "Perfil de acceso (opcional)" junto al selector de rol existente, para asignar el perfil a cada usuario.

**`use-auth.tsx`**: `loadProfile` se amplía para traer el perfil de acceso vinculado (`select("*, access_profile:access_profile_id(*)")`), exponiendo `profile.access_profile?.permissions` al resto de la app.

**Nuevo helper `src/lib/access.ts`**: función `canView(profile, moduleKey)` / `canManage(profile, moduleKey)` que:
- Si el usuario no tiene perfil de acceso asignado → siempre `true` (retrocompatibilidad total, nada cambia para las cuentas existentes).
- Si tiene perfil → consulta `permissions[moduleKey].view` / `.manage`.

**`app-layout.tsx` (NAV_ITEMS)**: cada ítem gana un `moduleKey` opcional; el filtro de `visibleItems` ahora combina `roles.includes(profile.role) && canView(profile, item.moduleKey)`.

**`role-guard.tsx`**: se le agrega una prop opcional `moduleKey` y `requireManage`; si el perfil de acceso del usuario bloquea ese módulo, redirige a `/` igual que cuando el rol base no alcanza.

**Nueva página `/auditoria`** (`Audit.tsx`, solo Admin):
- Filtros: tabla afectada (select), acción (select), rango de fechas, búsqueda por usuario.
- Tabla con fecha, usuario, tabla, acción, y botón "Ver detalle" (modal simple mostrando `old_data`/`new_data` como JSON legible, resaltando campos cambiados).
- Botón "Exportar a Excel" (reutiliza `exportToExcel`).

## Archivos clave a crear/modificar
- Migración SQL: `access_profiles`, columna `access_profile_id` en `profiles`, `audit_log` + función/trigger genérico aplicado a las 9 tablas de negocio, RLS de ambas.
- `src/lib/types.ts` — tipos `AccessProfile`, `AuditLogEntry`, `ModulePermissions`, lista de `MODULE_KEYS` con etiquetas.
- `src/lib/access.ts` (nuevo) — helpers `canView`/`canManage`.
- `src/hooks/use-auth.tsx` — cargar `access_profile` embebido.
- `src/components/master-data/access-profiles-panel.tsx` (nuevo) + pestaña en `MasterData.tsx`.
- `src/pages/Users.tsx` — selector de perfil de acceso por usuario.
- `src/components/layout/app-layout.tsx` — `moduleKey` en NAV_ITEMS + filtro combinado.
- `src/components/layout/role-guard.tsx` — soporte de `moduleKey`/`requireManage`.
- `src/pages/Audit.tsx` (nuevo) + ruta protegida en `router.tsx` + ítem en sidebar (solo Admin).

## Verificación
- Crear un perfil de acceso "Solo lectura Reportes" (view=true en reports, todo lo demás false) y asignarlo a un usuario Coordinador RRHH; confirmar que en el sidebar solo ve Reportes (y lo que su rol base ya exponía sin restricción del perfil).
- Confirmar que un usuario SIN perfil de acceso asignado sigue viendo exactamente lo mismo que antes (sin regresiones).
- Editar un empleado, aprobar una novedad, y firmar un contrato; verificar en `/auditoria` que quedaron registrados con usuario y fecha correctos.
- Exportar el log a Excel y confirmar las columnas.
