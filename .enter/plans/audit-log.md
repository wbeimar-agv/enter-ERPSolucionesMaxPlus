# Plan: Log transaccional de auditoría (quién hizo qué, cuándo, con qué cargo)

## 1. Base de datos

### 1.1 Tabla `audit_logs`
```sql
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  table_name text not null,          -- nombre físico de la tabla afectada (ej. "employees")
  record_id uuid,                    -- id del registro afectado
  action text not null check (action in ('insert','update','delete')),
  performed_by uuid references public.profiles(id) on delete set null,
  performed_by_name text,            -- copiado al momento del evento (sobrevive si el usuario se elimina)
  performed_by_role public.app_role,
  job_position_name text,            -- cargo del empleado vinculado al usuario, si tiene ficha
  old_data jsonb,                    -- snapshot anterior (update/delete), sin campos pesados (firmas/fotos)
  new_data jsonb,                    -- snapshot nuevo (insert/update)
  created_at timestamptz not null default now()
);
create index audit_logs_company_created_idx on public.audit_logs (company_id, created_at desc);
create index audit_logs_table_idx on public.audit_logs (table_name);

alter table public.audit_logs enable row level security;
create policy "audit_logs_select_admin" on public.audit_logs for select using (
  company_id = public.get_current_company_id(auth.uid()) and public.has_role(auth.uid(),'admin')
);
```
No se crea policy de `insert`: los registros solo se generan desde el trigger (función `security definer`, ejecutada con privilegios de owner, que no queda sujeta a RLS). Nadie puede insertar/editar/borrar el log manualmente desde el cliente.

### 1.2 Función de trigger genérica
```sql
create or replace function public.log_audit_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile record;
  v_job_position_name text;
  v_record_id uuid;
  v_company_id uuid;
  v_strip_keys constant text[] := array[
    'signature_data','employee_signature_data','approver_signature_data',
    'company_rep_signature_data','counterpart_signature_data','client_signature_data',
    'photo_url','client_photo_url','counterpart_photo_url','logo_url','legal_rep_signature_url'
  ];
begin
  select p.id, p.full_name, p.role, p.employee_id, p.company_id
    into v_profile
  from public.profiles p where p.id = auth.uid();

  if v_profile.employee_id is not null then
    select jp.name into v_job_position_name
    from public.employees e join public.job_positions jp on jp.id = e.job_position_id
    where e.id = v_profile.employee_id;
  end if;

  v_record_id := case when TG_OP = 'DELETE' then old.id else new.id end;
  v_company_id := coalesce(v_profile.company_id, case when TG_OP='DELETE' then old.company_id else new.company_id end);

  insert into public.audit_logs (
    company_id, table_name, record_id, action,
    performed_by, performed_by_name, performed_by_role, job_position_name,
    old_data, new_data
  ) values (
    v_company_id, TG_TABLE_NAME, v_record_id, lower(TG_OP),
    v_profile.id, coalesce(v_profile.full_name, 'Sistema'), v_profile.role, v_job_position_name,
    case when TG_OP in ('UPDATE','DELETE') then to_jsonb(old) - v_strip_keys else null end,
    case when TG_OP in ('UPDATE','INSERT') then to_jsonb(new) - v_strip_keys else null end
  );
  return null;
end;
$$;
```
Se excluyen del snapshot los campos de firmas/fotos en base64 (evita inflar la tabla); el resto de columnas (estado, fechas, nombres, montos, etc.) sí queda registrado para trazabilidad.

### 1.3 Triggers aplicados (vía `DO` block dinámico) sobre tablas clave de cada módulo
- **Negocios**: `clients`, `quotes`, `client_contracts`, `client_loyalty_plans`
- **Personal**: `employees`, `employee_contracts`, `memos`, `permission_requests`, `uniform_deliveries`, `interviews`
- **Nómina**: `payroll_events`, `assignments`
- **Tablas maestras**: `job_positions`, `areas`, `access_profiles`, `permission_types`, `loyalty_types`, `interview_types`, `contract_types`, `service_types`
- **Usuarios**: `profiles` (cambios de rol, estado, perfil de acceso)

```sql
do $$
declare
  t text;
  tables text[] := array[
    'clients','quotes','client_contracts','client_loyalty_plans',
    'employees','employee_contracts','memos','permission_requests','uniform_deliveries','interviews',
    'payroll_events','assignments',
    'job_positions','areas','access_profiles','permission_types','loyalty_types','interview_types','contract_types','service_types',
    'profiles'
  ];
begin
  foreach t in array tables loop
    execute format('drop trigger if exists trg_audit_log on public.%I', t);
    execute format('create trigger trg_audit_log after insert or update or delete on public.%I for each row execute function public.log_audit_event()', t);
  end loop;
end $$;
```

## 2. Frontend

### 2.1 Tipos (`src/lib/types.ts`)
- `AuditLog = Tables<"audit_logs">`, `AuditAction = AuditLog["action"]`
- `AUDIT_ACTION_LABELS`: insert → "Creación", update → "Actualización", delete → "Eliminación"
- `AUDIT_TABLE_LABELS: Record<string, { module: string; label: string }>` mapeando cada tabla física a su módulo/nombre visible (Clientes, Cotizaciones, Empleados, Novedades, Cargos, Usuarios, etc.)

### 2.2 Página `src/pages/AuditLog.tsx` (ruta `/auditoria`, solo `admin`)
- Filtros: Módulo, Acción, Usuario (select con nombres distintos ya cargados), rango de fechas (desde/hasta).
- Tabla: **Fecha y hora | Usuario | Cargo | Rol | Módulo / Funcionalidad | Acción | Detalle** (el "Detalle" se arma tomando el primer campo identificable disponible en `new_data`/`old_data`: `full_name`, `name`, `subject`, `contract_number`, `quote_number`, etc.)
- Carga inicial: últimos 500 registros ordenados por fecha desc (mismo patrón simple de fetch usado en el resto de la app), refiltrable.
- Botones **Exportar Excel** y **Exportar PDF**.

### 2.3 Exportación
- Excel: reutiliza `exportToExcel` (`src/lib/excel.ts`) con columnas Fecha/hora, Usuario, Cargo, Rol, Módulo, Funcionalidad, Acción, Detalle.
- PDF: nueva función `generateAuditLogPdf(logs, company)` en `src/lib/pdf.ts`, usando el patrón ya existente de `autoTable` (igual a `generateAllPayrollPdf`) para listar todas las filas en una tabla con encabezado institucional.

### 2.4 Navegación
- `src/components/layout/app-layout.tsx`: la entrada actual "Usuarios y accesos" (link simple) se convierte en **grupo** con dos hijos: "Usuarios" (`/usuarios`, existente) y **"Log de auditoría"** (`/auditoria`, nuevo), ambos solo rol `admin`.
- `src/router.tsx`: nueva ruta `auditoria` con `RoleGuard allow={["admin"]} moduleKey="usuarios"`.

## Archivos nuevos
- `supabase/migrations/migration_<ts>` (tabla, función, triggers)
- `src/pages/AuditLog.tsx`

## Archivos modificados
- `src/lib/types.ts` (tipos y labels de auditoría)
- `src/lib/pdf.ts` (función `generateAuditLogPdf`)
- `src/router.tsx`, `src/components/layout/app-layout.tsx`

## Alcance y limitaciones aceptadas
- Solo el rol `admin` puede ver el log (igual restricción que "Usuarios y accesos" hoy).
- Las acciones ejecutadas por funciones de backend con `service_role` (ej. creación de usuario) sin sesión de usuario quedan registradas como "Sistema" (no hay `auth.uid()` en ese contexto).
- No se audita cada tabla de la base de datos, sino las 21 tablas de negocio más relevantes para trazabilidad operativa (listadas arriba); catálogos muy simples de solo lectura ocasional no se incluyen inicialmente, pero se pueden sumar después con el mismo patrón.
