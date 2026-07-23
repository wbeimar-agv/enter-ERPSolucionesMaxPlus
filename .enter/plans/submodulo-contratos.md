# Submódulo de Contratos (Negocios y Personal)

## Objetivo
Crear un submódulo dedicado **"Contratos"** en el menú de **Negocios** (contratos de clientes) y otro en **Personal** (contratos de empleados). Cada uno tendrá su propia página con listado, filtros, botón de creación, indicadores/reportes básicos, y acceso al detalle de cada contrato. Además:

- **Contratos de empleados**: checkbox de "periodo de prueba (2 meses)". Si se marca, al momento en que el empleado (contraparte) firma el contrato, se calcula automáticamente `probation_end_date = fecha_firma_empleado + 60 días`. Esta fecha se muestra como alerta de vencimiento en el Panel principal (recordatorios) y en el detalle del contrato aparece un botón **"Decidir: Renovar / Terminar"**.
  - **Renovar**: pide nueva fecha de fin, extiende el mismo contrato (actualiza `end_date`, borra la alerta de prueba).
  - **Terminar**: abre un panel de finalización donde se registra el motivo, se genera la notificación, y el empleado firma para acusar recibo de la decisión (nueva firma independiente de las firmas de contrato).
- **Tabla maestra de parametrización de contratos**: nueva pestaña en Tablas Maestras → "Plantillas de contrato" donde, por tipo de contrato (cliente/empleado) y tipo específico (`contract_types`), se redacta el **texto contractual parametrizado** (cláusulas estándar con variables tipo `{{nombre_cliente}}`, `{{fecha_inicio}}`, etc.), siguiendo una estructura sugerida según la norma colombiana (objeto, obligaciones, duración, terminación, remuneración, cláusulas de confidencialidad, etc.). Este texto sirve de plantilla que se puede cargar en el campo `custom_clause_text` al crear un contrato.

## Alcance confirmado con el usuario
1. El periodo de prueba (60 días) se cuenta **desde la firma del empleado** (`counterpart_signed_at`), no desde `start_date`.
2. "Renovar" **extiende el mismo contrato** (actualiza `end_date` del registro existente), no crea uno nuevo.
3. "Terminar" abre un **panel de finalización** con motivo + firma de acuse de recibo del empleado.

## Cambios en base de datos (1 migración)

### 1. `contract_templates` (nueva tabla — parametrización de contratos)
```sql
create table public.contract_templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  contract_type_id uuid references public.contract_types(id) on delete set null,
  applies_to text not null default 'cliente' check (applies_to in ('cliente','empleado')),
  name text not null,
  content text not null, -- texto parametrizado con variables {{...}}
  status employee_status not null default 'activo',
  created_at timestamptz not null default now(),
  unique (company_id, name)
);
-- RLS estándar (select_company, insert, update, delete_admin) igual patrón que contract_types
-- Trigger de auditoría (trg_audit_log) agregado a la tabla.
```
Variables sugeridas documentadas en el componente (no se validan en BD): para clientes `{{cliente_nombre}}, {{cliente_nit}}, {{cliente_direccion}}, {{fecha_inicio}}, {{fecha_fin}}, {{servicios}}, {{tarifa_mensual}}, {{condiciones_facturacion}}`; para empleados `{{empleado_nombre}}, {{empleado_documento}}, {{cargo}}, {{fecha_inicio}}, {{salario_mensual}}, {{horario}}, {{periodo_prueba}}`.

### 2. `employee_contracts` — nuevas columnas para periodo de prueba y terminación
```sql
alter table public.employee_contracts
  add column has_probation_period boolean not null default false,
  add column probation_end_date date,
  add column renewal_decision text check (renewal_decision in ('renovado','terminado')),
  add column renewal_decided_at timestamptz,
  add column renewal_decided_by uuid references public.profiles(id) on delete set null,
  add column termination_reason text,
  add column termination_notified_at timestamptz,
  add column employee_ack_signature_data text,
  add column employee_ack_signed_at timestamptz;
```

### 3. Trigger: calcular `probation_end_date` al firmar el empleado
```sql
create or replace function public.set_employee_probation_end_date()
returns trigger language plpgsql as $$
begin
  if new.has_probation_period
     and new.counterpart_signed_at is not null
     and (old.counterpart_signed_at is distinct from new.counterpart_signed_at)
  then
    new.probation_end_date := (new.counterpart_signed_at::date) + interval '60 days';
  end if;
  return new;
end;
$$;

create trigger trg_set_employee_probation
before update on public.employee_contracts
for each row execute function public.set_employee_probation_end_date();
```

### 4. Auditoría
Agregar `contract_templates` al arreglo de tablas del bloque `do $$ ... tables text[] := array[...]` (nuevo `ALTER`/reutilizando el patrón existente de `trg_audit_log`), y añadir entradas correspondientes a `AUDIT_TABLE_LABELS` en el frontend.

## Cambios en tipos (`src/lib/types.ts`)
- `export type ContractTemplate = Tables<"contract_templates">;`
- Actualizar `export type EmployeeContract = Tables<"employee_contracts">;` (ya existente, ahora con las nuevas columnas vía regeneración de tipos).
- Nuevas labels: `RENEWAL_DECISION_LABELS`.
- Nueva constante de permisos: reutilizar `CAN_MANAGE_EMPLOYEE_CONTRACTS` y `CAN_MANAGE_CONTRACTS` ya existentes; agregar `CAN_MANAGE_CONTRACT_TEMPLATES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"]`.
- Agregar entradas en `AUDIT_TABLE_LABELS` para `contract_templates`.

## Nuevas páginas y rutas

### Rutas (`src/router.tsx`)
- `/clientes/contratos` → `ClientContractsPage` (listado global de contratos de clientes, con botón "Nuevo contrato" que abre selector de cliente + `ContractFormDialog`). `moduleKey="negocios"`.
- `/empleados/contratos` → `EmployeeContractsPage` (listado global de contratos de empleados). `moduleKey="personal"`.
- `/empleados/contratos/:id` → `EmployeeContractDetail` (detalle: datos del contrato, firmas, checkbox periodo de prueba, panel de decisión renovar/terminar, panel de finalización con firma). `moduleKey="personal"`.
- (Los contratos de clientes ya tienen buen soporte de firma vía dialog; el nuevo listado dedicado reutiliza `ContractFormDialog` + `SignContractDialog`, sin necesitar detail page separada, pero se agrega indicador de vigencia/vencimiento y filtro).

### Menú (`src/components/layout/app-layout.tsx`)
- Agregar bajo el grupo **Negocios**: link "Contratos" → `/clientes/contratos` (ícono `FileSignature` o similar).
- Agregar bajo el grupo **Personal**: link "Contratos" → `/empleados/contratos` (mismo ícono).

### Página `ClientContractsPage` (`src/pages/ClientContracts.tsx`)
- Tabla con: Cliente, N.º contrato, Servicios, Vigencia, Estado (badge vigente/por vencer/vencido calculado con `end_date`), Firmado (sí/no).
- Filtros: buscador por cliente/número, estado.
- Botón "Nuevo contrato" → selector de cliente (Select) + abre `ContractFormDialog`.
- Bloque de indicadores arriba (cards): Vigentes / Por vencer (30 días) / Vencidos — mismo patrón que `ReminderCard`/Dashboard.
- Botón "Exportar" (excel) y "Descargar PDF general" reutilizando `exportToExcel` y `generateAllContractsPdf` ya existentes (filtrado solo a clientes).
- Click en fila abre `ContractFormDialog` en modo edición (igual a como ya se hace en `ClientRecord.tsx`, pero ahora accesible sin entrar al cliente).

### Página `EmployeeContractsPage` (`src/pages/EmployeeContracts.tsx`)
- Tabla con: Empleado, N.º contrato, Cargo, Vigencia, Periodo de prueba (badge si aplica + fecha vencimiento), Estado, Firmado.
- Indicadores: Vigentes / Por vencer / En periodo de prueba por vencer (dentro de 15 días) / Vencidos.
- Botón "Nuevo contrato" → selector de empleado + `EmployeeContractFormDialog` (se le agrega el checkbox de periodo de prueba, ver abajo).
- Click en fila navega a `/empleados/contratos/:id` (detalle) en vez de abrir directamente el dialog, para dar espacio al panel de decisión y de terminación.
- Exportar a Excel / PDF general (reutiliza helpers existentes filtrados a empleados).

### Página `EmployeeContractDetail` (`src/pages/EmployeeContractDetail.tsx`)
Patrón calcado de `InterviewDetail.tsx`:
- Header con back button, botón "Descargar PDF" (`generateEmployeeContractPdf`), botón "Editar" (abre `EmployeeContractFormDialog` en edición), botón eliminar (solo admin).
- Card resumen: empleado, cargo, vigencia, estado, firmas (badges).
- Card "Periodo de prueba" (solo si `has_probation_period`): muestra fecha de vencimiento calculada, badge de estado (vigente/por vencer/vencido), y botón **"Registrar decisión"** habilitado cuando falten ≤15 días o ya venció y no hay `renewal_decision` registrada.
  - Al pulsar, abre `ContractRenewalDialog` con dos acciones:
    - **Renovar**: input de nueva `end_date`, guarda `renewal_decision='renovado'`, actualiza `end_date`, limpia `probation_end_date` si se desea mantener alerta solo una vez (se deja `probation_end_date` como histórico, pero deja de mostrarse como pendiente porque ya hay `renewal_decision`).
    - **Terminar**: abre segundo paso → `ContractTerminationPanel`: textarea de motivo, botón "Notificar y generar acta", genera `termination_notified_at`, actualiza `status='terminado'`. Debajo, panel de firma del empleado (reutilizar `SignaturePad`) para "Firma de notificación de finalización" que guarda en `employee_ack_signature_data` / `employee_ack_signed_at`. Botón "Descargar acta de finalización" (nuevo helper PDF).
- Card de firmas del contrato: reutiliza el bloque ya existente en `EmployeeContractFormDialog` (o se muestra en solo lectura con botón para abrir `SignContractDialog`).

## Nuevos componentes
- `src/components/employees/contract-renewal-dialog.tsx`: dialog con las dos decisiones (Renovar/Terminar), maneja ambos flujos descritos arriba.
- `src/components/employees/contract-termination-signature.tsx` (o integrado en el mismo dialog): captura de firma de acuse del empleado tras la decisión de terminación.
- `src/components/master-data/contract-templates-panel.tsx`: CRUD de plantillas de texto parametrizado (nombre, tipo aplica_a, tipo de contrato relacionado opcional, textarea de contenido con lista de variables disponibles mostradas como ayuda, activo/inactivo). Sigue el mismo patrón visual que `contract-types-panel.tsx`.
- Modificación a `EmployeeContractFormDialog`: agregar checkbox "Aplica periodo de prueba (2 meses)" que setea `has_probation_period`; mostrar (solo lectura) la fecha de vencimiento de prueba calculada una vez exista `probation_end_date`; agregar botón "Cargar desde plantilla" que lista `contract_templates` filtradas por `applies_to='empleado'` (y por `contract_type_id` si coincide) y sustituye variables básicas antes de pegar en `custom_clause_text`.
- Modificación a `ContractFormDialog` (clientes): agregar el mismo botón "Cargar desde plantilla" (`applies_to='cliente'`).

## Dashboard (`src/pages/Dashboard.tsx`)
- Agregar tarjeta/reminder "Periodos de prueba por vencer" (empleados con `has_probation_period=true`, `probation_end_date` dentro de 15 días o vencido, y `renewal_decision is null`), con bloques Vencidos / Por vencer / Vigentes, enlazando a `/empleados/contratos`.

## Reportes (`src/pages/Reports.tsx`)
- Se reutilizan los helpers existentes (`generateAllContractsPdf`, exportación a Excel de contratos) — no requiere cambios grandes, pero se puede agregar una fila/exportación adicional "Periodos de prueba" si el usuario lo pide luego. Para este alcance, no se modifica Reports.tsx (ya cubre contratos generales).

## PDF (`src/lib/pdf.ts`)
- Nueva función `generateContractTerminationActPdf(contract, employee, company)`: acta de finalización de contrato con motivo, fecha de notificación, firma del acuse del empleado. Sigue el patrón de `generatePermissionRequestPdf` (usa `drawMatrix` + `drawContractSignatures` adaptada a una sola firma).

## Resumen de archivos a crear/editar
**Nuevos:**
- `supabase/migrations/migration_YYYYMMDDHHMMSS` (tabla `contract_templates`, columnas nuevas en `employee_contracts`, trigger de periodo de prueba, auditoría)
- `src/pages/ClientContracts.tsx`
- `src/pages/EmployeeContracts.tsx`
- `src/pages/EmployeeContractDetail.tsx`
- `src/components/employees/contract-renewal-dialog.tsx`
- `src/components/master-data/contract-templates-panel.tsx`

**Editados:**
- `src/router.tsx` (nuevas rutas)
- `src/components/layout/app-layout.tsx` (nuevos links de menú)
- `src/lib/types.ts` (nuevos tipos/labels/permisos)
- `src/components/employees/employee-contract-form-dialog.tsx` (checkbox periodo de prueba + botón plantilla)
- `src/components/clients/contract-form-dialog.tsx` (botón plantilla)
- `src/pages/Dashboard.tsx` (reminder de periodos de prueba)
- `src/pages/MasterData.tsx` (nueva pestaña "Plantillas de contrato")
- `src/lib/pdf.ts` (nuevo `generateContractTerminationActPdf`)

## Fuera de alcance (no se implementa ahora, salvo pedido explícito)
- Renovación creando un nuevo contrato histórico separado (se descartó por el usuario).
- Firma con evidencia fotográfica en el acuse de terminación (se puede añadir después, reutilizando patrón de `SignContractDialog` si se solicita).
- Envío automático de notificaciones por correo/WhatsApp de la decisión (los patrones existentes de memos usan botones manuales; se puede replicar después si se pide).
