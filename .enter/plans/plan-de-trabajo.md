# Submódulo "Solicitud de personal" (Personal) + parámetro en Cargos

## Decisiones confirmadas con el usuario
1. No existe rol `director_general` en el sistema — la aprobación final la realiza el rol **`admin`** (actúa como director general).
2. Roles que pueden **diligenciar** (crear) una solicitud: `admin`, `director_operativo`, `coordinador_rrhh`.
3. Flujo de dos etapas: **RRHH valida** (`admin` o `coordinador_rrhh`) → **Dirección general aprueba** (`admin`), o rechazo en cualquiera de las dos etapas.
4. "Horarios necesarios para el cargo" = matriz editable actividad × día/hora (mismo componente `ActivityScheduleMatrix` ya usado en Cronograma/Plan de trabajo), autocargada desde `schedule_entries` del cargo solicitado y editable libremente para la solicitud.
5. "Perfil o funciones del cargo" = panel de solo lectura con las `activities` (nombre + descripción + PDF) del cargo solicitado, informativo, no editable.

## Modelo de datos (nueva migración)

### 1. Nuevo parámetro en `job_positions`
```sql
alter table public.job_positions
  add column can_request_personnel boolean not null default false;
```
Se expone como checkbox "Puede solicitar personal" en `job-positions-panel.tsx` (tabla y formulario).

### 2. `personnel_request_types` (tabla maestra simple, reutiliza `MasterCatalogPanel`)
```sql
create table public.personnel_request_types (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  name text not null,
  status public.employee_status not null default 'activo',
  created_at timestamptz not null default now(),
  constraint personnel_request_types_company_id_name_key unique (company_id, name)
);
```
RLS: select por compañía; insert/update con roles `CAN_MANAGE_MASTER_DATA` (admin, coordinador_rrhh); delete solo admin. Mismo patrón que `contract_types`/`service_types`.

### 3. `personnel_requests` (cabecera de la solicitud)
```sql
create table public.personnel_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  request_type_id uuid not null references public.personnel_request_types(id) on delete restrict,
  requesting_area_id uuid not null references public.areas(id) on delete restrict,
  requesting_job_position_id uuid not null references public.job_positions(id) on delete restrict,
  requested_job_position_id uuid not null references public.job_positions(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  client_id uuid not null references public.clients(id) on delete restrict,
  request_date date not null default current_date,
  justification text,
  status text not null default 'pendiente' check (status in ('pendiente','validado_rrhh','aprobado','rechazado')),
  rrhh_validated_by uuid references public.profiles(id) on delete set null,
  rrhh_validated_at timestamptz,
  rrhh_notes text,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  rejected_by uuid references public.profiles(id) on delete set null,
  rejected_stage text check (rejected_stage in ('rrhh','direccion')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```
- RLS select: staff (`is_staff`) dentro de la misma compañía (roles gestión ven todas; no aplica a `empleado`, que no tiene acceso al módulo).
- RLS insert: roles `admin`/`director_operativo`/`coordinador_rrhh`, y además exige que `requesting_job_position_id` pertenezca a un cargo con `can_request_personnel = true` (mediante `exists` subquery en el `with check`).
- RLS update: roles `admin`/`coordinador_rrhh` (RRHH valida o rechaza en etapa 1; solo `admin` aprueba en etapa 2 — la restricción de "solo admin puede pasar de `validado_rrhh` a `aprobado`" se controla en el diálogo de revisión del frontend, igual patrón que `permission-approval-dialog.tsx`).
- RLS delete: solo `admin`.
- Trigger `trg_set_updated_at` (nueva función `set_personnel_requests_updated_at`, mismo patrón que `work_plans`).
- Trigger `trg_audit_log`.

### 4. `personnel_request_schedules` (líneas de horario, snapshot editable del cronograma del cargo solicitado)
```sql
create table public.personnel_request_schedules (
  id uuid primary key default gen_random_uuid(),
  personnel_request_id uuid not null references public.personnel_requests(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  days_of_week text[] not null default '{}',
  start_time time,
  end_time time,
  created_at timestamptz not null default now()
);
```
RLS vía join a `personnel_requests` (mismo patrón que `work_plan_activities` → `work_plans`).

## Tipos y permisos (`src/lib/types.ts`)
- `PersonnelRequestType`, `PersonnelRequest`, `PersonnelRequestSchedule`, `PersonnelRequestStatus`.
- `PERSONNEL_REQUEST_STATUS_LABELS`: pendiente / validado_rrhh / aprobado / rechazado.
- `CAN_CREATE_PERSONNEL_REQUESTS: AppRole[] = ["admin","director_operativo","coordinador_rrhh"]`.
- `CAN_VALIDATE_PERSONNEL_REQUESTS_RRHH: AppRole[] = ["admin","coordinador_rrhh"]`.
- `CAN_APPROVE_PERSONNEL_REQUESTS: AppRole[] = ["admin"]`.
- Entradas nuevas en `AUDIT_TABLE_LABELS`: `personnel_request_types` → Tablas maestras; `personnel_requests` → Personal.

## Tablas maestras
- Agregar `personnel_request_types` al union `CatalogTable` en `master-catalog-panel.tsx`.
- Nueva pestaña "Solicitudes de personal" en `MasterData.tsx` con `<MasterCatalogPanel table="personnel_request_types" title="Tipos de solicitud" description="..." hasCode={false} />`.
- `job-positions-panel.tsx`: agregar checkbox "Puede solicitar personal" en el formulario (crear/editar) y columna/badge en la tabla; incluir el campo en insert/update payload.

## Submódulo "Solicitud de personal" en Personal
- **Ruta**: `/empleados/solicitudes-personal` → página `src/pages/PersonnelRequests.tsx`. `RoleGuard allow={["admin","director_operativo","coordinador_rrhh"]} moduleKey="personal"`.
- **Menú**: nuevo link "Solicitud de personal" en el grupo Personal (`app-layout.tsx`), ícono `UserPlus` (o similar no repetido).
- **Página `PersonnelRequests.tsx`** (mismo patrón que `PermissionRequests.tsx`):
  - Filtro por estado (Todas/Pendientes/Validadas RRHH/Aprobadas/Rechazadas).
  - Tabla: Fecha, Área solicitante, Cargo solicitado, Cantidad, Cliente, Estado, Acciones.
  - Botón "Nueva solicitud" (visible solo si `CAN_CREATE_PERSONNEL_REQUESTS`).
  - Botón "Validar" cuando `status === 'pendiente'` y el usuario tiene `CAN_VALIDATE_PERSONNEL_REQUESTS_RRHH`.
  - Botón "Revisar (Dirección)" cuando `status === 'validado_rrhh'` y el usuario tiene `CAN_APPROVE_PERSONNEL_REQUESTS`.
  - Eliminar solo para `CAN_DELETE_RECORDS` (admin).
- **`src/components/personnel-requests/personnel-request-form-dialog.tsx`**:
  - Tipo de solicitud (select `personnel_request_types`).
  - Área que solicita (select `areas`).
  - Cargo que solicita/director (select `job_positions` filtrado por `can_request_personnel = true`).
  - Cargo/perfil solicitado (select `job_positions`, cualquiera).
  - Cantidad de personas (input numérico ≥ 1).
  - Cliente donde será asignado (select `clients`).
  - Fecha de la solicitud (date input, default hoy).
  - Panel de solo lectura "Funciones del cargo": lista `activities` del cargo solicitado (nombre, descripción, link PDF si existe) — se recarga cuando cambia el cargo solicitado.
  - "Horarios requeridos": `ActivityScheduleMatrix` (reutilizado) autocargado desde `schedule_entries` del cargo solicitado, editable.
  - Justificación (textarea opcional).
  - Al guardar: insert en `personnel_requests` (`status: 'pendiente'`, `created_by`) + insert de líneas en `personnel_request_schedules`.
- **`src/components/personnel-requests/personnel-request-review-dialog.tsx`**:
  - Si `status === 'pendiente'`: acciones "Validar" (→ `validado_rrhh`, guarda `rrhh_validated_by/at`, `rrhh_notes` opcional) o "Rechazar" (→ `rechazado`, `rejected_stage: 'rrhh'`, `rejection_reason`).
  - Si `status === 'validado_rrhh'`: acciones "Aprobar" (→ `aprobado`, `approved_by/at`) o "Rechazar" (→ `rechazado`, `rejected_stage: 'direccion'`, `rejection_reason`).
  - Mismo patrón de alternancia aprobar/rechazar que `permission-approval-dialog.tsx` (sin firma digital, ya que no se pidió).

## Archivos a crear
- `supabase/migrations/migration_<timestamp>` (columna en `job_positions`, tablas nuevas, RLS, triggers).
- `src/pages/PersonnelRequests.tsx`
- `src/components/personnel-requests/personnel-request-form-dialog.tsx`
- `src/components/personnel-requests/personnel-request-review-dialog.tsx`

## Archivos a editar
- `src/lib/types.ts` (tipos, labels, permisos, auditoría)
- `src/components/master-data/master-catalog-panel.tsx` (union `CatalogTable`)
- `src/pages/MasterData.tsx` (pestaña "Solicitudes de personal")
- `src/components/master-data/job-positions-panel.tsx` (checkbox `can_request_personnel`)
- `src/router.tsx` (ruta `/empleados/solicitudes-personal`)
- `src/components/layout/app-layout.tsx` (link de menú en grupo Personal)

## Fuera de alcance
- Generación de PDF de la solicitud (no se solicitó; se puede agregar después).
- Firma digital en la validación/aprobación (el flujo de permisos la usa, pero aquí no se pidió).
- Conversión automática de la solicitud aprobada en un registro de vacante/proceso de contratación — solo se pide el flujo de solicitud + aprobación.

## Implementation checklist
- [passed] Migración: `job_positions.can_request_personnel`, tablas `personnel_request_types`, `personnel_requests`, `personnel_request_schedules`, RLS, triggers de auditoría y `updated_at`.
- [passed] `src/lib/types.ts`: tipos, `PERSONNEL_REQUEST_STATUS_LABELS`, constantes de permisos, entradas de auditoría.
- [passed] `master-catalog-panel.tsx`: agregar `"personnel_request_types"` al union `CatalogTable`.
- [passed] `MasterData.tsx`: nueva pestaña "Solicitudes de personal" con el catálogo de tipos.
- [passed] `job-positions-panel.tsx`: checkbox y columna "Puede solicitar personal".
- [passed] `PersonnelRequests.tsx`: listado con filtro por estado y acciones según rol/etapa.
- [passed] `personnel-request-form-dialog.tsx`: formulario completo con autocarga de funciones (`activities`) y horarios (`schedule_entries`) según cargo solicitado.
- [passed] `personnel-request-review-dialog.tsx`: validación RRHH (etapa 1) y aprobación Dirección/admin (etapa 2), con rechazo en cualquier etapa.
- [passed] `router.tsx` + `app-layout.tsx`: ruta y link de menú bajo Personal.

## Verification checklist
- [manual-required] Un cargo sin `can_request_personnel = true` no debe poder usarse como "cargo que solicita" en el formulario (el select solo lista cargos habilitados).
- [manual-required] Crear una solicitud como `director_operativo` → queda en estado "Pendiente".
- [manual-required] Validar como `coordinador_rrhh` → pasa a "Validado RRHH"; un `director_operativo` no debe ver el botón de validar.
- [manual-required] Aprobar como `admin` → pasa a "Aprobado"; un `coordinador_rrhh` no debe ver el botón de aprobar (solo admin).
- [manual-required] Rechazar en cualquiera de las dos etapas → queda "Rechazado" con motivo visible.
- [manual-required] Las funciones del cargo (activities) y horarios (schedule_entries) mostrados coinciden con los definidos en Tablas maestras para el cargo solicitado.
- [manual-required] Build/lint del proyecto sin errores tras los cambios.
