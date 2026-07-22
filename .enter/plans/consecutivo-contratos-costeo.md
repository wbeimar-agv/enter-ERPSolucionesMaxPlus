# Plan: Consecutivo automático de contratos (CL/EM) + Tipos de servicio y Costeo parametrizado en contrato de cliente

## Alcance confirmado
1. **Consecutivo automático de contrato**: formato `PREFIJO + fecha de creación (YYYYMMDD) + número consecutivo ascendente de 4 dígitos`, ej. `CL202607220001` para clientes, `EM202607220001` para empleados. Es un **contador global por empresa y por prefijo que nunca se reinicia** (aunque cambie el día, el número sigue subiendo). Se genera automáticamente en la base de datos al crear el contrato (trigger), y el campo "Número de contrato" en ambos formularios (cliente y empleado) pasa a ser de **solo lectura** — nunca editable manualmentE.
2. **Nueva tabla maestra "Tipo de servicio"** (`service_types`): catálogo configurable (nombre + estado), independiente del enum fijo `employee_specialty` que sigue usándose tal cual en Asignaciones de personal (Programación). Se agrega en Tablas maestras → Contratos.
3. **Nueva tabla maestra "Costeo"** (`service_costing`): un valor de tarifa mensual por persona (digitado por teclado) para cada Tipo de servicio de la tabla anterior. Se agrega en Tablas maestras → Contratos.
4. **Contrato de cliente**: el campo único actual "Tipo de servicio" (enum fijo) se reemplaza por una sección "Servicios contratados" donde se pueden agregar **varias líneas**, cada una con: Tipo de servicio (de la nueva tabla), Cantidad de personas solicitadas, y la Tarifa unitaria mostrada automáticamente desde Costeo (solo lectura). El subtotal de cada línea = cantidad × tarifa. El campo "Tarifa mensual (COP)" del contrato se **autocalcula sumando todos los subtotales**, pero queda **editable** después por si se requiere un ajuste manual.
5. El consecutivo automático EM aplica igual al contrato de empleado.

## 1. Base de datos

**Contador de consecutivos** (tabla técnica, no visible en UI):
```sql
create table public.contract_sequence_counters (
  company_id uuid not null references public.companies(id) on delete cascade,
  prefix text not null check (prefix in ('CL','EM')),
  last_number integer not null default 0,
  primary key (company_id, prefix)
);
alter table public.contract_sequence_counters enable row level security;
-- sin políticas de acceso directo: solo se usa internamente vía función security definer
```

**Función + triggers** para autogenerar `contract_number`:
```sql
create or replace function public.generate_contract_number(p_company_id uuid, p_prefix text)
returns text language plpgsql security definer set search_path = public as $$
declare v_number integer;
begin
  insert into contract_sequence_counters (company_id, prefix, last_number)
  values (p_company_id, p_prefix, 1)
  on conflict (company_id, prefix) do update set last_number = contract_sequence_counters.last_number + 1
  returning last_number into v_number;
  return p_prefix || to_char(now(), 'YYYYMMDD') || lpad(v_number::text, 4, '0');
end; $$;

create or replace function public.set_client_contract_number() returns trigger ... 
  if new.contract_number is null then new.contract_number := generate_contract_number(new.company_id, 'CL'); end if;
create trigger client_contracts_set_number before insert on client_contracts for each row execute function set_client_contract_number();

-- análogo para employee_contracts con prefijo 'EM'
```
El trigger solo genera el número si `contract_number` llega `null` en el insert (el frontend nunca lo enviará), garantizando que no se pueda sobrescribir manualmente.

**`client_contracts.service_type`**: se vuelve nullable (`alter column service_type drop not null, drop default`) — deja de ser obligatorio porque se reemplaza por la nueva sección de servicios; el campo permanece en la tabla por compatibilidad histórica pero el formulario ya no lo usa. `assignments.service_type` NO se toca (sigue igual, es independiente).

**Nueva tabla `service_types`** (mismo patrón que `client_business_types`):
```sql
create table service_types (id uuid pk, company_id uuid, name text, status employee_status, created_at);
```

**Nueva tabla `service_costing`**:
```sql
create table service_costing (
  id uuid pk, company_id uuid,
  service_type_id uuid references service_types(id) on delete cascade,
  monthly_rate numeric not null default 0,
  status employee_status not null default 'activo',
  created_at timestamptz,
  unique (company_id, service_type_id)
);
```

**Nueva tabla de detalle `client_contract_services`**:
```sql
create table client_contract_services (
  id uuid pk,
  contract_id uuid references client_contracts(id) on delete cascade,
  service_type_id uuid references service_types(id) on delete restrict,
  staff_count integer not null default 0,
  unit_rate numeric not null default 0, -- snapshot de la tarifa de Costeo al momento de guardar
  created_at timestamptz
);
```
RLS de las 3 tablas nuevas: mismo patrón que `contract_addon_options`/`contract_addons` (lectura por company_id, escritura admin/director_operativo/coordinador_rrhh vía `CAN_MANAGE_CONTRACTS`).

## 2. Frontend — tipos y catálogo
**`src/lib/types.ts`**: `ServiceType`, `ServiceCosting`, `ClientContractService`; `CAN_MANAGE_SERVICE_TYPES`/`CAN_MANAGE_COSTING` = mismo grupo de roles que `CAN_MANAGE_CONTRACTS`.

**`src/pages/MasterData.tsx`**: dentro de la pestaña "Contratos" (sub-tabs), se agregan dos nuevas: "Tipos de servicio" (`MasterCatalogPanel table="service_types"`) y "Costeo" (nuevo panel dedicado, ver abajo).

**Nuevo `src/components/master-data/service-costing-panel.tsx`**: tabla con Tipo de servicio (select, uno por fila, no repetible) y Tarifa mensual por persona (input numérico), mismo estilo CRUD que `wage-rate-panel.tsx`.

## 3. Frontend — Contrato de cliente (`src/components/clients/contract-form-dialog.tsx`)
- Campo "Número de contrato": input `disabled`, muestra `contract?.contract_number ?? "Se generará automáticamente al guardar"`.
- Se quita el `<Select>` de "Tipo de servicio" único y el campo `service_type` del schema/payload.
- Nueva sección "Servicios contratados": lista editable de filas `{ service_type_id, staff_count }`; cada fila muestra la tarifa unitaria vigente (de `service_costing`, buscada al elegir el tipo) de solo lectura, y el subtotal calculado. Botón "Agregar servicio" / eliminar fila.
- Al cargar un contrato existente, se leen sus filas desde `client_contract_services`.
- Al guardar: se sincroniza `client_contract_services` (delete + insert, mismo patrón que `contract_addons`), guardando `unit_rate` como snapshot de la tarifa vigente en ese momento.
- El campo "Tarifa mensual (COP)" se autocompleta (`form.setValue`) con la suma de subtotales cada vez que cambian las filas de servicio, pero el input sigue siendo editable manualmente después.

## 4. Frontend — Contrato de empleado (`src/components/employees/employee-contract-form-dialog.tsx`)
- Campo "Número de contrato": mismo tratamiento, input `disabled` mostrando el valor generado o el placeholder antes de guardar.

## 5. Impacto en reportes/PDF existentes
- `src/lib/pdf.ts` (`generateContractPdf`, `generateAllContractsPdf`): la fila "Tipo de servicio" (única) se reemplaza por una pequeña tabla de servicios contratados (tipo, cantidad, tarifa unitaria, subtotal) cuando el contrato tenga filas en `client_contract_services`; si no tiene ninguna (contratos antiguos), se omite esa sección sin romper nada.
- `src/pages/Reports.tsx` (exportación de contratos a Excel): columna "Tipo de servicio" pasa a listar los nombres de los tipos de servicio contratados (concatenados) en vez de `SPECIALTY_LABELS[c.service_type]`.
- `src/pages/Clients.tsx`: donde se lista el resumen de un contrato, se muestra el/los tipo(s) de servicio contratado(s) desde la nueva tabla de detalle en vez del campo único.

## Archivos a crear/modificar
- Migración SQL: `contract_sequence_counters` + función + triggers en `client_contracts`/`employee_contracts`; `service_types`; `service_costing`; `client_contract_services`; `client_contracts.service_type` nullable.
- `src/lib/types.ts` — nuevos tipos y constantes de roles.
- `src/components/master-data/service-costing-panel.tsx` (nuevo).
- `src/pages/MasterData.tsx` — nuevas sub-pestañas "Tipos de servicio" y "Costeo" dentro de "Contratos".
- `src/components/clients/contract-form-dialog.tsx` — número de contrato solo lectura, sección de servicios contratados con cálculo automático.
- `src/components/employees/employee-contract-form-dialog.tsx` — número de contrato solo lectura.
- `src/lib/pdf.ts` — tabla de servicios contratados en el PDF de contrato de cliente.
- `src/pages/Reports.tsx` — exportación de contratos con los nuevos tipos de servicio.
- `src/pages/Clients.tsx` — mostrar servicios contratados en el resumen del contrato listado.

## Verificación
- Crear un Tipo de servicio nuevo y su Costeo (tarifa por persona) en Tablas maestras → Contratos.
- Crear un contrato de cliente nuevo: confirmar que el número de contrato aparece automáticamente con formato `CL + fecha + consecutivo` y no se puede editar.
- Agregar 2 líneas de servicio (ej. Aseo × 5 personas, Jardinería × 2 personas) y confirmar que la Tarifa mensual se autocalcula sumando cantidad × tarifa parametrizada de cada una; editarla manualmente después y confirmar que se guarda el ajuste.
- Crear un segundo contrato de cliente y confirmar que el consecutivo avanza (ej. `...0002`) sin reiniciarse.
- Crear un contrato de empleado y confirmar el mismo comportamiento con prefijo `EM`.
- Descargar el PDF del contrato de cliente y confirmar que aparece la tabla de servicios contratados con cantidades y tarifas.
- Confirmar que Asignaciones (Programación) y su "Tipo de servicio" siguen funcionando exactamente igual, sin cambios.
