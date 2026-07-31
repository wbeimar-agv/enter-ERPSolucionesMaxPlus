# Dotación: filtros de empleados, fecha de entrega editable y dotaciones manuales por novedad

## Contexto

El módulo de Dotación (`src/pages/UniformDeliveries.tsx`) hoy solo programa entregas cuatrimestrales automáticas y solo permite filtrarlas por **estado**. No hay buscador de empleados, ni filtro por área/cargo, ni forma de registrar entregas adicionales cuando un empleado tiene una novedad (daño, pérdida, cambio de talla). La fecha de entrega se fija automática al firmar y no se puede ajustar.

El usuario quiere:
1. **Adecuar los filtros de búsqueda de empleados** en la lista de entregas (texto por nombre/documento + área + cargo + tipo de novedad).
2. **Permitir modificar la fecha de entrega** al firmar el recibido.
3. **Agregar dotaciones manuales/adicionales** ligadas a una novedad del empleado.
4. **Crear una tabla maestra** para configurar las novedades de dotación.

Acordado con el usuario:
- La dotación manual se guarda como **"Pendiente"** y se firma después con el flujo existente.
- La fecha de entrega es editable **solo al firmar** el recibido (no después).
- Filtros: buscador de texto (nombre o documento), área, cargo y tipo de novedad (que además distingue programadas de manuales), más el filtro de estado existente.

## Enfoque

### 1. Base de datos (migración, vía `supabase_migration`)
- Crear catálogo maestro `public.uniform_issue_types` con la forma estándar (`id`, `company_id` con default `get_current_company_id(auth.uid())` + FK a `companies`, `name`, `status` `employee_status` default `'activo'`, `created_at`, `unique(company_id, name)`). Sin columna `code` (coincide con otros catálogos de inventario).
- Trigger `trg_set_company_id` (auto-asigna `company_id`).
- RLS activado con 4 políticas calcadas de `inventory_categories`/`logbook_types`:
  - `select`: por `company_id`.
  - `insert`/`update`: `company_id` + roles `admin`/`coordinador_rrhh`/`supervisor` (= `CAN_MANAGE_UNIFORMS`).
  - `delete`: `company_id` + `admin`.
- Trigger `trg_audit_log` (auditoría).
- Agregar columna `uniform_deliveries.issue_type_id uuid references uniform_issue_types(id) on delete set null` (la novedad/reason; `null` para entregas programadas, obligatorio en manuales — la distinción programada vs manual se infiere de `issue_type_id` nulo vs no nulo, sin necesitar booleano extra).

### 2. Catálogo reutilizable `MasterCatalogPanel`
- `src/components/master-data/master-catalog-panel.tsx`: agregar `"uniform_issue_types"` al tipo `CatalogTable` y a `EXAMPLE_BY_TABLE` (`{ name: "Daño" }`).
- `src/pages/MasterData.tsx`: agregar sub-pestaña "Novedades de dotación" dentro de la pestaña "Inventario" usando `<MasterCatalogPanel table="uniform_issue_types" hasCode={false} allowedRoles={CAN_MANAGE_UNIFORMS} />`.
- `src/components/uniform/inventory-panel.tsx`: agregar botón rápido "Novedades" (junto a Categoría/Tipo/Responsable/Tallas) que abre un `Dialog` con el mismo `MasterCatalogPanel`, para gestionar el catálogo sin salir de Dotación.

### 3. Fecha de entrega editable al firmar — `src/components/uniform/sign-delivery-dialog.tsx`
- Nuevo estado `deliveredDate` con default hoy (`new Date().toISOString().slice(0, 10)`).
- Campo `<Input type="date">` "Fecha de entrega" en el formulario.
- En `handleSubmit`, usar `deliveredDate` en lugar de `new Date().toISOString().slice(0, 10)` al setear `delivered_date`.

### 4. Dotación manual — `src/components/uniform/manual-delivery-dialog.tsx` (NUEVO)
- Diálogo con: Select de empleado (activos), Select de tipo de novedad (obligatorio, de `uniform_issue_types` activos), `items_description` (opcional, default `Entrega manual por <novedad>`).
- Al guardar: `insert` en `uniform_deliveries` con `{ employee_id, period_label: "Entrega manual", scheduled_date: hoy, issue_type_id, items_description, status: "pendiente", created_by }`. (Sin firma/inventario aquí — eso se hace al firmar.)
- Tras guardar, `onSaved()` refresca la lista y el nuevo registro queda "Pendiente" con botón "Firmar recibido".

### 5. Filtros y lista — `src/pages/UniformDeliveries.tsx`
- Cargar adicionalmente `areas` (activas), `job_positions` (activos) y `uniform_issue_types` (todos) en `fetchData`.
- Nueva barra de filtros visible para staff (`!isEmployee`): `Input` de texto (busca por `full_name` o `document_id` del empleado), `Select` de área, `Select` de cargo, `Select` de tipo de novedad (opciones: Todas / Programadas (sin novedad) / cada tipo), y conservar el `Select` de estado existente. Para `isEmployee` se mantiene solo el filtro de estado.
- `filtered` aplica: estado + texto (nombre o documento) + área (empleado.area_id) + cargo (empleado.job_position_id) + tipo de novedad ("programadas" ⇒ `issue_type_id` nulo; id específico ⇒ `issue_type_id === id`).
- Botón "Nueva entrega manual" (visible para `canManage`) junto a "Generar programación del año", que abre `ManualDeliveryDialog`.
- Columna "Novedad" en la tabla: muestra el nombre del tipo de novedad o "Programada" (badge) cuando `issue_type_id` es nulo. La columna "Periodo" ya mostrará "Entrega manual" para las manuales.

### 6. Tipos y auditoría — `src/lib/types.ts`
- `export type UniformIssueType = Tables<"uniform_issue_types">;`
- Agregar a `AUDIT_TABLE_LABELS`: `uniform_issue_types: { module: "Personal", label: "Novedades de dotación" }`.
- (`UniformDelivery` se actualiza solo con `issue_type_id` al regenerarse los tipos.)

### 7. Historial del empleado — `src/pages/EmployeeRecord.tsx`
- Cargar `uniform_issue_types` junto a las entregas (línea ~144) y agregar columna "Novedad" a la tabla de la pestaña "Dotación" (línea ~411) para consistencia con la lista de Dotación.

## Archivos críticos
- `supabase/migrations/...` (nueva, vía `supabase_migration`)
- `src/components/master-data/master-catalog-panel.tsx` — `CatalogTable`, `EXAMPLE_BY_TABLE`
- `src/pages/MasterData.tsx` — pestaña Inventario
- `src/components/uniform/inventory-panel.tsx` — botón rápido Novedades
- `src/components/uniform/sign-delivery-dialog.tsx` — fecha editable
- `src/components/uniform/manual-delivery-dialog.tsx` — NUEVO
- `src/pages/UniformDeliveries.tsx` — filtros, botón manual, columna Novedad
- `src/lib/types.ts` — tipo + auditoría
- `src/pages/EmployeeRecord.tsx` — columna Novedad

## Patrones a reutilizar
- `MasterCatalogPanel` (catálogo genérico con CRUD + import Excel) para `uniform_issue_types`.
- Políticas RLS y triggers `trg_set_company_id` / `trg_audit_log` de `logbook_types` (`migration_20260729_031705000`) e `inventory_categories`.
- El `Select`/`Input` de `ui/select` e `ui/input` y el layout de filtros de otros paneles (ej. `Employees.tsx`).
- El flujo existente de "Firmar recibido" (`SignDeliveryDialog`) para firmar las entregas manuales pendientes.

## Implementation checklist
- [done] Migración: crear `uniform_issue_types` (forma estándar) con trigger `trg_set_company_id`, RLS (select por compañía; insert/update admin/coordinador_rrhh/supervisor; delete admin) y trigger `trg_audit_log`.
- [done] Migración: agregar `uniform_deliveries.issue_type_id` (FK a `uniform_issue_types`, `on delete set null`).
- [done] `master-catalog-panel.tsx`: agregar `"uniform_issue_types"` a `CatalogTable` y a `EXAMPLE_BY_TABLE`.
- [done] `MasterData.tsx`: sub-pestaña "Novedades de dotación" en Inventario con `MasterCatalogPanel` (`hasCode={false}`, `allowedRoles={CAN_MANAGE_UNIFORMS}`).
- [done] `inventory-panel.tsx`: botón rápido "Novedades" + `Dialog` con el `MasterCatalogPanel`.
- [done] `sign-delivery-dialog.tsx`: campo fecha de entrega (default hoy) usado en el `update` de `delivered_date`.
- [done] `manual-delivery-dialog.tsx`: diálogo que inserta entrega pendiente con `issue_type_id` y `period_label: "Entrega manual"`.
- [done] `UniformDeliveries.tsx`: cargar áreas, cargos y tipos de novedad.
- [done] `UniformDeliveries.tsx`: barra de filtros (texto, área, cargo, tipo de novedad, estado) para staff; estado para empleado.
- [done] `UniformDeliveries.tsx`: botón "Nueva entrega manual" que abre el diálogo.
- [done] `UniformDeliveries.tsx`: columna "Novedad" en la tabla.
- [done] `lib/types.ts`: tipo `UniformIssueType` + entrada en `AUDIT_TABLE_LABELS`.
- [done] `EmployeeRecord.tsx`: cargar tipos de novedad y agregar columna "Novedad" en la pestaña Dotación.

## Verification checklist
- [manual] En Tablas maestras › Inventario › "Novedades de dotación" se pueden crear/editar/eliminar tipos (ej. Daño, Pérdida, Cambio de talla).
- [manual] El botón rápido "Novedades" del panel de inventario de Dotación abre el mismo catálogo.
- [manual] "Nueva entrega manual" exige empleado y tipo de novedad; al guardar crea una entrega "Pendiente" con periodo "Entrega manual" y la novedad seleccionada.
- [manual] La entrega manual aparece en la lista con botón "Firmar recibido"; al firmarla, la fecha de entrega por defecto es hoy y se puede cambiar antes de confirmar.
- [manual] La fecha entregada firmada coincide con la elegida (no la de hoy si se cambió).
- [manual] Buscador de texto filtra por nombre o documento del empleado.
- [manual] Filtro de área y de cargo acotan la lista a los empleados de esa área/cargo.
- [manual] Filtro "Tipo de novedad › Programadas" muestra solo entregas sin novedad; elegir un tipo muestra solo las manuales de ese tipo.
- [manual] "Generar programación del año" no colisiona con las entregas manuales (no las duplica ni las omite del cómputo).
- [manual] En la ficha del empleado (pestaña Dotación) las entregas manuales muestran su novedad en la columna nueva.
- [pending-build] `pnpm run build` y lint sin errores.
