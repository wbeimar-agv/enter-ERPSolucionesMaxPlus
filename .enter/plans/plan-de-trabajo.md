# Submódulo "Plan de trabajo" + Tablas maestras "Actividades" y "Cronograma"

## Resumen de alcance (confirmado con el usuario)
1. **Cronograma** = plantilla maestra por cargo (matriz actividad × día/hora). Al crear el Plan de trabajo de un empleado se autocarga el cronograma de su cargo, editable libremente para ese plan específico sin afectar la plantilla maestra.
2. Un empleado tiene **un solo Plan de trabajo activo** (se edita el mismo registro, sin historial de versiones).
3. **Actividades** están asociadas a **un único cargo** y llevan **un PDF de instrucciones específico** de esa combinación actividad+cargo.

## Modelo de datos (nueva migración)

### 1. `activities` (tabla maestra "Actividades")
```sql
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  job_position_id uuid not null references public.job_positions(id) on delete cascade,
  name text not null,
  description text,
  instructions_pdf_url text,
  status employee_status not null default 'activo',
  created_at timestamptz not null default now()
);
```
- RLS: select_company / insert / update (roles: admin, director_operativo, coordinador_rrhh) / delete_admin — mismo patrón que `contract_types`.
- Trigger `trg_audit_log`.
- Storage bucket nuevo **`activity-instructions`** (público, igual patrón que `contract-evidence`) para subir el PDF.

### 2. `schedules` (tabla maestra "Cronograma", matriz por cargo)
Modelo de "cabecera + líneas" (igual patrón que `client_contracts` + `client_contract_services`):

```sql
-- Cabecera: una plantilla de cronograma por cargo (1:1 opcional, se crea bajo demanda)
create table public.schedule_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  job_position_id uuid not null references public.job_positions(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  days_of_week text[] not null default '{}',
  start_time time,
  end_time time,
  created_at timestamptz not null default now()
);
```
- Cada fila = una actividad dentro del cronograma de un cargo, con sus días/horas (igual estructura que `assignments.days_of_week` + `shift_start_time/shift_end_time`).
- La "matriz" se arma en el frontend: filas = actividades del cargo seleccionado, columnas = días de la semana, celda = checkbox + horas.
- RLS: como `activities` (select_company con roles de gestión para insert/update, delete_admin).
- Trigger `trg_audit_log`.
- Nota: solo se permiten actividades cuyo `job_position_id` coincida con el del `schedule_entries.job_position_id` (validado en frontend al filtrar el selector de actividades).

### 3. `work_plans` (Plan de trabajo del empleado) — cabecera
```sql
create table public.work_plans (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  employee_id uuid not null unique references public.employees(id) on delete cascade,
  job_position_id uuid references public.job_positions(id) on delete set null,
  recommendations text,
  status employee_status not null default 'activo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```
- `unique (employee_id)` garantiza "un plan activo por empleado" (se actualiza el mismo registro).
- `recommendations`: campo de texto libre para las recomendaciones que se tendrán en cuenta cuando el cliente las desee realizar.
- RLS: select (staff o el propio empleado vía `profiles.employee_id`, igual patrón que `employee_contracts_select_staff_or_self`), insert/update (roles gestión), delete_admin.
- Trigger `trg_audit_log` + `trg_set_updated_at` (si existe patrón, si no, se maneja en el update del frontend).

### 4. `work_plan_activities` (líneas del plan, copiadas/editables desde el cronograma del cargo)
```sql
create table public.work_plan_activities (
  id uuid primary key default gen_random_uuid(),
  work_plan_id uuid not null references public.work_plans(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  days_of_week text[] not null default '{}',
  start_time time,
  end_time time,
  created_at timestamptz not null default now()
);
```
- RLS vía join a `work_plans` (igual patrón que `client_contract_services` → `client_contracts`).

### 5. Actualizar `AUDIT_TABLE_LABELS` y roles
- Nuevas entradas: `activities` → Tablas maestras, `schedule_entries` → Tablas maestras, `work_plans` → Personal.
- Nuevo permiso: `CAN_MANAGE_WORK_PLANS: AppRole[] = ["admin", "coordinador_rrhh", "supervisor"]` y `CAN_MANAGE_ACTIVITIES` / reutilizar `CAN_MANAGE_JOB_POSITIONS` para Actividades y Cronograma (mismo grupo que gestiona cargos).

## Tipos (`src/lib/types.ts`)
- `Activity`, `ScheduleEntry`, `WorkPlan`, `WorkPlanActivity` (vía `Tables<...>`).
- Reutilizar `DAYS_OF_WEEK` ya existente.

## Tablas maestras (Tablas maestras → nueva pestaña "Plan de trabajo")
En `MasterData.tsx`, agregar pestaña principal **"Plan de trabajo"** con dos sub-pestañas:
- **Actividades** (`src/components/master-data/activities-panel.tsx`): CRUD con selector de cargo (obligatorio), nombre, descripción, subida de PDF de instrucciones (reutilizando patrón `sanitizeStorageKey` + bucket `activity-instructions`), estado. Tabla lista con badge de cargo y enlace "Ver PDF".
- **Cronograma** (`src/components/master-data/schedule-panel.tsx`): 
  - Selector de cargo arriba.
  - Grid/matriz: filas = actividades activas de ese cargo (cargadas desde `activities`), columnas = 7 días de la semana + columna de horario.
  - Cada celda día = checkbox (pertenece a `schedule_entries.days_of_week`); dos inputs de hora (inicio/fin) por fila de actividad.
  - Botón "Agregar actividad al cronograma" (por si aún no tiene fila) y guardar hace upsert de `schedule_entries` para ese cargo.

## Submódulo "Plan de trabajo" en Personal
- **Ruta**: `/empleados/planes-trabajo` → página `src/pages/WorkPlans.tsx`. Grupo `moduleKey="personal"`, roles `["admin","director_operativo","coordinador_rrhh","supervisor"]`.
- **Menú**: nuevo link "Plan de trabajo" bajo el grupo Personal en `app-layout.tsx` (ícono `ClipboardList` o `CalendarCheck`).
- **Página `WorkPlans.tsx`**:
  - Selector de empleado (como en `EmployeeContracts.tsx`).
  - Al seleccionar empleado sin plan existente: botón "Crear plan de trabajo" → autocompleta `job_position_id` desde `employee.job_position_id`, y al guardar copia automáticamente las filas de `schedule_entries` del cargo hacia `work_plan_activities` (snapshot editable).
  - Si ya existe plan: se abre directo en modo edición.
  - Formulario/página de plan: 
    - Datos del empleado y cargo (solo lectura).
    - Matriz de actividades (misma UI que el Cronograma maestro) pre-cargada y editable libremente para ese empleado.
    - Campo de texto "Recomendaciones" (textarea) — visible para que el cliente las tenga en cuenta.
    - Botón guardar (upsert de `work_plans` + reemplazo de `work_plan_activities`, igual patrón que `contract-form-dialog.tsx` con `delete + insert` de líneas).
  - Listado principal de la página: tabla de empleados con su estado de plan (Con plan / Sin plan), buscador, y click abre el editor.

## Archivos a crear
- `supabase/migrations/migration_YYYYMMDDHHMMSS` (tablas, RLS, triggers, bucket storage)
- `src/components/master-data/activities-panel.tsx`
- `src/components/master-data/schedule-panel.tsx`
- `src/pages/WorkPlans.tsx`
- `src/components/employees/work-plan-editor-dialog.tsx` (o sección embebida en la misma página, se decide al implementar según tamaño)

## Archivos a editar
- `src/lib/types.ts` (tipos, labels de auditoría, permisos)
- `src/pages/MasterData.tsx` (pestaña "Plan de trabajo" con sub-pestañas Actividades/Cronograma)
- `src/router.tsx` (ruta `/empleados/planes-trabajo`)
- `src/components/layout/app-layout.tsx` (link de menú en grupo Personal)

## Fuera de alcance
- Historial de versiones de planes de trabajo (el usuario indicó que no es necesario).
- Notificación automática al cliente de las recomendaciones (solo se almacena el texto; se puede agregar después si se solicita).
- Vista del plan de trabajo por el propio empleado (`role: empleado`) — se puede añadir luego si se pide; por ahora queda restringido a roles de gestión y supervisión.
