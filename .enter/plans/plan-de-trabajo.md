# Representante legal/NIT en Clientes + cuenta bancaria en Empleados + tabla maestra Entidades bancarias + nuevas variables de plantilla

## Contexto
Se piden 3 campos nuevos y su integración con el sistema de variables `{{...}}` de plantillas de contrato:
1. **Clientes**: nombre del representante legal + número de identificación del representante legal.
2. **Empleados**: número de cuenta, tipo de cuenta (Ahorros/Corriente, lista seleccionable) y banco de pago (seleccionable desde una nueva tabla maestra "Entidades bancarias").
3. Todos estos campos nuevos deben poder insertarse como variables `{{...}}` al redactar una plantilla de contrato, tanto de cliente como de empleado — mismo sistema ya usado (`CLIENT_VARIABLES`/`EMPLOYEE_VARIABLES` en `contract-templates-panel.tsx` + `applyTemplate` en ambos diálogos de contrato).

No existe hoy ninguna tabla de entidades bancarias (se confirmó: `company_bank_accounts` es un concepto distinto — las cuentas de la propia empresa para recibir pagos). Se crea desde cero, siguiendo el patrón ya usado en `MasterCatalogPanel` (catálogo simple nombre + estado), igual que `client_business_types`/`areas`/etc.

## Diseño

### A. Base de datos (migración)
```sql
-- Entidades bancarias (tabla maestra simple)
create table public.bank_entities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  name text not null,
  status public.employee_status not null default 'activo',
  created_at timestamptz not null default now(),
  constraint bank_entities_company_id_name_key unique (company_id, name)
);
create trigger trg_set_company_id before insert or update on public.bank_entities for each row execute function public.set_company_id();
alter table public.bank_entities enable row level security;
-- mismas 4 políticas (select por compañía; insert/update admin+coordinador_rrhh; delete admin) que ya usan
-- catálogos equivalentes (p. ej. personnel_request_types), y trigger de auditoría igual al resto.

-- Clientes: representante legal
alter table public.clients
  add column legal_rep_name text,
  add column legal_rep_document_id text;

-- Empleados: datos de pago
alter table public.employees
  add column bank_account_number text,
  add column bank_account_type text check (bank_account_type in ('ahorros','corriente')),
  add column bank_entity_id uuid references public.bank_entities(id) on delete set null;
```

### B. Tabla maestra "Entidades bancarias"
- Se agrega como una nueva pestaña dentro de "Empleados" (donde ya viven Cargos/Áreas/Plan de trabajo/Permisos/Solicitudes de personal), usando `MasterCatalogPanel` (`table="bank_entities"`, `hasCode={false}`), igual patrón que "Solicitudes de personal" — ya trae importación Excel y CRUD sin código adicional.
- Se agrega `"bank_entities"` al union `CatalogTable` en `master-catalog-panel.tsx`.

### C. `client-form-dialog.tsx`
- Nuevos campos en el schema (opcionales, igual que el resto de campos de contacto): `legal_rep_name`, `legal_rep_document_id`.
- Nuevos inputs "Representante legal" y "N.º identificación del representante legal", ubicados junto al bloque de contacto actual.
- Incluidos en el payload de insert/update.

### D. `employee-form-dialog.tsx`
- Carga de `bank_entities` activas (mismo patrón `Promise.all` ya usado para EPS/ARL/fondos).
- Nuevos campos en el schema: `bank_account_number` (texto opcional), `bank_account_type` (enum opcional `ahorros`/`corriente`, `<Select>`), `bank_entity_id` (`<Select>` con opción "Sin definir", mismo patrón `NONE` ya usado en EPS/ARL).
- Sección nueva "Datos de pago" con los 3 campos, incluidos en el payload de insert/update.

### E. Variables de plantilla
- **`contract-templates-panel.tsx`**: agregar a `CLIENT_VARIABLES`: `{{cliente_representante_legal}}`, `{{cliente_representante_legal_documento}}`. Agregar a `EMPLOYEE_VARIABLES`: `{{empleado_numero_cuenta}}`, `{{empleado_tipo_cuenta}}`, `{{empleado_banco}}`.
- **`contract-form-dialog.tsx`** (`applyTemplate`): agregar `"{{cliente_representante_legal}}": client?.legal_rep_name ?? ""` y `"{{cliente_representante_legal_documento}}": client?.legal_rep_document_id ?? ""`.
- **`employee-contract-form-dialog.tsx`** (`applyTemplate`): agregar `"{{empleado_numero_cuenta}}": employee?.bank_account_number ?? ""`, `"{{empleado_tipo_cuenta}}"` (mapeado a etiqueta "Ahorros"/"Corriente"), y `"{{empleado_banco}}"` (nombre resuelto desde `bank_entity_id` — requiere cargar `bank_entities` en este diálogo igual que ya carga `job_positions`/`wage_rate_parameters`).

## Archivos a editar
- Migración nueva (tabla `bank_entities`, columnas en `clients` y `employees`).
- `src/components/master-data/master-catalog-panel.tsx` (union `CatalogTable`)
- `src/pages/MasterData.tsx` (pestaña "Entidades bancarias" dentro de "Empleados")
- `src/components/clients/client-form-dialog.tsx`
- `src/components/employees/employee-form-dialog.tsx`
- `src/components/master-data/contract-templates-panel.tsx`
- `src/components/clients/contract-form-dialog.tsx`
- `src/components/employees/employee-contract-form-dialog.tsx`

## Fuera de alcance
- No se modifica `company_bank_accounts` (cuentas de la propia empresa, concepto ya existente y distinto).
- No se agrega el banco/cuenta a `clients` (el pedido es explícitamente para empleados).
- No se imprime automáticamente esta información en ningún PDF salvo que el usuario inserte la variable manualmente en el texto de la plantilla (igual que el resto de variables ya existentes).

## Implementation checklist
- [passed] Migración: tabla `bank_entities` (con RLS + auditoría), columnas `clients.legal_rep_name`/`legal_rep_document_id`, columnas `employees.bank_account_number`/`bank_account_type`/`bank_entity_id`.
- [passed] `master-catalog-panel.tsx`: agregar `"bank_entities"` al union `CatalogTable`.
- [passed] `MasterData.tsx`: nueva pestaña "Entidades bancarias" dentro de "Empleados" usando `MasterCatalogPanel`.
- [passed] `client-form-dialog.tsx`: campos representante legal + documento, en schema/formulario/payload.
- [passed] `employee-form-dialog.tsx`: carga de `bank_entities`, campos número de cuenta / tipo de cuenta / banco, en schema/formulario/payload.
- [passed] `contract-templates-panel.tsx`: nuevas variables en `CLIENT_VARIABLES` y `EMPLOYEE_VARIABLES`.
- [passed] `contract-form-dialog.tsx`: nuevas variables en `applyTemplate`.
- [passed] `employee-contract-form-dialog.tsx`: carga de `bank_entities` + nuevas variables en `applyTemplate`.

## Verification checklist
- [manual-required] Crear/editar un cliente con representante legal y documento → se guardan y se recuperan correctamente al reabrir el formulario.
- [manual-required] En Tablas maestras → Empleados → Entidades bancarias, se pueden crear/editar/eliminar bancos (ej. Bancolombia, Davivienda).
- [manual-required] Crear/editar un empleado seleccionando tipo de cuenta y banco → se guardan y se recuperan correctamente.
- [manual-required] Al redactar una plantilla de contrato de cliente, las nuevas variables de representante legal aparecen en la lista y se insertan en el texto.
- [manual-required] Al redactar una plantilla de contrato de empleado, las nuevas variables de cuenta/banco aparecen en la lista y se insertan en el texto.
- [manual-required] Al aplicar una plantilla con estas variables desde el diálogo de contrato (cliente y empleado), se reemplazan correctamente con los datos reales del registro.
- [passed] Build/lint del proyecto sin errores tras los cambios.
