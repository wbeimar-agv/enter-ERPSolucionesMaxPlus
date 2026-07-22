# Plan: CRUD completo de usuarios (editar, inactivar/activar, eliminar) + tabla maestra de roles (solo consulta)

## Alcance y decisiones
- **Tabla maestra de roles**: los 5 roles (Admin, Director Operativo, Coordinador RRHH, Supervisor, Empleado) están incrustados en ~70 políticas de seguridad (RLS) de la base de datos. Crear roles dinámicos con nombre propio requeriría reescribir toda esa seguridad — alto riesgo, fuera de alcance. En su lugar: una pestaña **"Roles"** de solo consulta en Tablas Maestras que lista los 5 roles existentes con su descripción de acceso (no editable, no se pueden crear/eliminar roles).
- **CRUD de usuarios**: se amplía la página `Usuarios y accesos` (que ya permite Crear y cambiar Rol/Perfil de acceso) con:
  - **Editar**: nombre completo, correo electrónico, empleado vinculado (si aplica).
  - **Inactivar / Activar**: bloquea el inicio de sesión sin borrar datos (usa el mecanismo de baneo del sistema de autenticación + una columna `status` en `profiles` para mostrarlo en la UI).
  - **Eliminar**: borra la cuenta de acceso definitivamente (el perfil se elimina en cascada).
  - Un usuario no puede inactivarse ni eliminarse a sí mismo (se deshabilitan esos botones en su propia fila).

## 1. Base de datos
- `alter table profiles add column status employee_status not null default 'activo'` (reutiliza el enum ya existente `activo`/`inactivo`).

## 2. Backend function (nueva)
**`supabase/functions/manage-user/index.ts`** (solo `admin`, mismo patrón de auth que `create-employee-user`), con `action` en el body:
- `list_emails`: devuelve `{ id, email }[]` de todos los perfiles de la empresa (el correo vive en el sistema de autenticación, no en `profiles`, por eso se necesita esta función para mostrarlo en la tabla).
- `update`: actualiza `full_name`, `email` (vía API admin si cambió), `employee_id` en `profiles`.
- `set_status`: activa/inactiva — banea o desbanea el inicio de sesión vía API admin, y sincroniza `profiles.status`.
- `delete`: elimina la cuenta de acceso (la fila de `profiles` se borra en cascada automáticamente, ya existe `on delete cascade`).

## 3. Frontend
**`src/pages/Users.tsx`**:
- Al cargar, además de `profiles`/`employees`/`access_profiles`, llama a `manage-user` (`list_emails`) para mostrar el correo de cada usuario.
- Nueva columna **Correo** y **Estado** (badge Activo/Inactivo + switch para alternar, llama a `set_status`).
- Nuevas acciones por fila: botón **Editar** (abre `EditUserDialog`) y botón **Eliminar** (con `AlertDialog` de confirmación).
- Los botones Editar rol/perfil ya existentes se mantienen igual.
- Se deshabilitan Inactivar/Eliminar cuando `p.id === user?.id` (no autogestión destructiva).

**`src/components/users/edit-user-dialog.tsx`** (nuevo): formulario con nombre, correo, empleado vinculado (si el rol es `empleado`); guarda vía `manage-user` (`update`).

**`src/pages/MasterData.tsx`**: nueva pestaña **"Roles"** → `RolesPanel`.

**`src/components/master-data/roles-panel.tsx`** (nuevo): tabla de solo lectura con los 5 roles (`ROLE_LABELS`) y una descripción fija de su alcance típico (ej. Admin: acceso total; Director Operativo: negocios, personal y nómina; Coordinador RRHH: personal, nómina y tablas maestras; Supervisor: campo (asignaciones, novedades, dotación); Empleado: su propia información).

## Archivos a crear/modificar
- Migración SQL: columna `status` en `profiles`.
- `supabase/functions/manage-user/index.ts` (nuevo).
- `src/pages/Users.tsx` (columnas Correo/Estado, botones Editar/Eliminar, switch de estado).
- `src/components/users/edit-user-dialog.tsx` (nuevo).
- `src/pages/MasterData.tsx` (tab "Roles").
- `src/components/master-data/roles-panel.tsx` (nuevo).

## Verificación
- Editar el nombre y correo de un usuario y confirmar que puede iniciar sesión con el nuevo correo.
- Inactivar un usuario, confirmar que ya no puede iniciar sesión (error de acceso), y que en la tabla aparece "Inactivo"; reactivarlo y confirmar que vuelve a entrar.
- Eliminar un usuario de prueba y confirmar que desaparece de la tabla y ya no puede autenticarse.
- Confirmar que el usuario admin no puede inactivarse/eliminarse a sí mismo desde la UI.
- Revisar la pestaña "Roles" en Tablas maestras y confirmar que lista los 5 roles con su descripción.
