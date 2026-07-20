# Plan: Sistema de Gestión de Personal en Misión (Aseo, Mantenimiento, Jardinería, Plomería, Locativos)

## Contexto
El proyecto es una plantilla vacía (Vite + React + TS + Tailwind + shadcn). El cliente es una empresa colombiana de servicios generales (aseo, mantenimiento, limpieza, jardinería, plomería, varios locativos) que envía personal "en misión" a las instalaciones de sus clientes. Necesitan una aplicación web completa (frontend + backend + base de datos, publicada en internet) para:
- Gestionar el personal (empleados) y sus funciones/especialidades.
- Gestionar clientes y sus sedes.
- Programar y asignar empleados a clientes/sedes.
- Registrar novedades de nómina (ausentismo, incapacidades, permisos, vacaciones, etc.).
- Dar visibilidad diferenciada según 5 roles: Administrador, Director Operativo, Coordinador RRHH, Supervisor, Empleado.

Esto requiere autenticación, base de datos relacional con reglas de seguridad por rol (RLS) y lógica de servidor (Edge Functions) → se debe habilitar **Enter Cloud** (Supabase) al iniciar la construcción.

## Supuestos (a confirmar con el usuario en la revisión del plan)
1. **Roles (5)**: Administrador (control total) · Director Operativo (visión global + reportes, sin gestión de usuarios) · Coordinador RRHH (empleados + aprobar novedades) · Supervisor (programación/asignaciones + aprobar novedades) · Empleado (ve su propia programación y reporta sus propias novedades).
2. **Novedades de nómina** incluidas: ausencia injustificada, incapacidad (EPS/ARL), permiso remunerado, permiso no remunerado, vacaciones, tardanza, horas extra.
3. **Programación**: modelo combinado — (a) Asignación base empleado↔cliente/sede con fecha inicio/fin, y (b) horario/turno (días de la semana + hora inicio/hora fin) dentro de esa asignación.
4. **Empleados con inicio de sesión**: sí. El Administrador o Coordinador RRHH crea el usuario del empleado (correo + contraseña temporal) desde el módulo de Empleados, vía Edge Function con permisos de administrador (no se auto-registran).
5. **Alcance v1** (para no sobre-construir): Empleados, Clientes/Sedes, Programación/Asignación, Novedades de nómina, Dashboard con indicadores, y exportación CSV de novedades. Se deja fuera de v1: nómina liquidada/pagos, adjuntar soportes (PDF/foto) de incapacidades, notificaciones push/email — se pueden agregar después.
6. En v1, Supervisor puede ver/gestionar asignaciones y aprobar novedades de **todos** los empleados (no restringido "por cliente asignado a él"); se puede refinar luego con una relación supervisor↔cliente si se requiere.

## Arquitectura

### Backend (Enter Cloud / Supabase)
**Tablas:**
- `profiles` — id (=auth.users.id), full_name, role (enum: admin, director_operativo, coordinador_rrhh, supervisor, empleado), employee_id (FK nullable a employees), created_at.
- `employees` — full_name, document_id, phone, email, specialty (enum: aseo, mantenimiento, limpieza, jardineria, plomeria, locativos_varios, otro), hire_date, status (activo/inactivo), eps, arl, base_salary, notes, created_at.
- `clients` — name, nit, city, address, contact_name, contact_phone, status, created_at.
- `client_sites` — client_id FK, name (sede), address, city.
- `assignments` — employee_id FK, client_id FK, site_id FK nullable, service_type, start_date, end_date nullable, shift_start_time, shift_end_time, days_of_week (text[]), status (activa/finalizada), notes, created_by, created_at.
- `payroll_events` (novedades) — employee_id FK, type (enum arriba), start_date, end_date, hours numeric nullable, description, status (pendiente/aprobada/rechazada), reviewed_by, reviewed_at, created_by, created_at.

**Seguridad:** función `has_role(uid, role)` security-definer + políticas RLS por tabla según la matriz de roles del punto 1. Login vía Supabase Auth (email/password).

**Edge Function:** `create-employee-user` — crea el usuario de Auth para un empleado (solo admin/coordinador_rrhh) usando la Service Role Key, y crea su `profile` con rol `empleado` enlazado al `employee_id`.

### Frontend (rutas nuevas en `src/router.tsx`)
- `/login` — formulario de acceso.
- `/` (Dashboard) — KPIs: empleados activos, clientes activos, asignaciones activas, novedades pendientes; contenido adaptado por rol (Empleado ve "Mi programación" y "Mis novedades").
- `/empleados` y `/empleados/:id` — listado + CRUD + crear acceso de usuario.
- `/clientes` y `/clientes/:id` — listado + CRUD + gestión de sedes.
- `/programacion` — tabla/calendario de asignaciones, crear/editar/finalizar asignación.
- `/novedades` — listado, crear novedad, aprobar/rechazar (según rol), exportar CSV.
- `/reportes` — indicadores de ausentismo por periodo/cliente/tipo.
- `/usuarios` (solo Admin) — gestión de accesos y roles.

**Layout:** sidebar de navegación filtrado por rol + topbar con usuario/cerrar sesión. Diseño corporativo, limpio, orientado a datos (tablas, badges de estado, filtros), tipografía distintiva (ej. Plus Jakarta Sans + IBM Plex Sans), paleta verde-azulada profesional (servicios/limpieza) sobre neutros, siguiendo tokens en `index.css`/`tailwind.config.ts` (sin colores hardcodeados).

## Pasos de implementación
1. Habilitar Enter Cloud (Supabase) — `supabase_enable`.
2. Crear esquema SQL: tablas, enums, función `has_role`, políticas RLS, trigger de creación de `profile`.
3. Crear Edge Function `create-employee-user`.
4. Construir sistema de autenticación (contexto de sesión, `ProtectedRoute`, página `/login`).
5. Construir layout base (sidebar por rol + topbar) y actualizar `router.tsx`.
6. Construir módulo Empleados (CRUD + crear acceso).
7. Construir módulo Clientes + Sedes (CRUD).
8. Construir módulo Programación/Asignaciones (CRUD + vista por cliente/empleado).
9. Construir módulo Novedades (crear, aprobar/rechazar, exportar CSV).
10. Construir Dashboard con KPIs y vista diferenciada para Empleado.
11. Construir Reportes básicos (ausentismo por periodo/cliente).
12. Ajustar diseño visual final (tokens, tipografía, estados vacíos, responsive).

## Verificación
- Crear usuario admin inicial y validar login/logout.
- Probar CRUD completo de Empleados y Clientes.
- Crear una asignación y verificar que aparezca en Programación y en el perfil del empleado.
- Registrar una novedad como Empleado y aprobarla como Coordinador/Supervisor; verificar que el estado cambie y se refleje en Reportes/exportación CSV.
- Verificar que cada rol solo vea/edite lo permitido (RLS) probando con distintos usuarios.
- Revisar diseño responsive (mobile/tablet/desktop) y que no haya colores hardcodeados fuera del sistema de diseño.
