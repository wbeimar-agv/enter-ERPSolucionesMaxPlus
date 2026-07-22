# Plan: Recordatorios adicionales + Submódulo "Solicitud de permisos"

## Parte 1 — Recordatorios en el Dashboard (mismo patrón que Fidelización)

En `src/pages/Dashboard.tsx` se agregan 5 cards de alerta adicionales (reutilizando el mismo patrón visual: bloques rojo/amarillo/verde + lista compacta con click-through), todas visibles solo para el staff (no-empleado):

1. **Contratos por vencer** (`client_contracts`): vencidos (`end_date < hoy` y `status != 'terminado'`) y por vencer en 15 días. Click navega a `/clientes/:id` del contrato (o simplemente a `/reportes` si no hay detalle propio). Reutiliza el query ya usado en Reports.
2. **Novedades pendientes**: cuenta de `payroll_events` con `status = 'pendiente'`, agrupado por tipo; click navega a `/novedades`.
3. **Cotizaciones en seguimiento**: cuenta de `quotes` con `status in ('borrador','enviada')` (pendientes de respuesta) y `aprobada` sin `contract_id` (aprobadas pendientes de convertir); click navega a `/cotizaciones`.
4. **Dotación — stock bajo**: `inventory_items` donde `min_stock is not null and stock_quantity <= min_stock`; click navega a `/dotacion`.
5. **Memorandos pendientes de firma**: `memos` con `status = 'enviado'`; click navega a `/memorandos`.

Cada card sigue el layout ya usado en la card de Fidelización (3 bloques KPI + lista de hasta 5 ítems destacados). Para no sobrecargar la página, se agrupan todas en una sección "Alertas y recordatorios" con un grid de cards compactas (KPI simple con badge, sin timeline), y se deja la card de Fidelización tal cual está.

Todas las consultas se agregan al mismo `Promise.all` ya existente en `Dashboard.tsx`.

## Parte 2 — Submódulo "Solicitud de permisos" (dentro de Personal)

### 2.1 Tabla maestra: Tipo de permiso
Nueva tabla `permission_types` (gestionada desde Tablas maestras, pestaña dentro de "Personal" o nueva pestaña "Permisos"):
- `name` (text)
- `is_legal` (boolean) — si es un permiso de ley (ej. calamidad doméstica, licencia de luto) o no
- `causes_payroll_deduction` (boolean) — si descuenta de nómina
- `deduction_hours` (numeric, nullable) — cantidad de horas a deducir cuando aplica
- `approving_job_position_id` (uuid → `job_positions`) — cargo que autoriza (referencia informativa)
- `status` (activo/inactivo)

Panel CRUD: `src/components/master-data/permission-types-panel.tsx` (mismo patrón que `interview-types-panel.tsx` / `contract-types-panel.tsx`), añadido a `MasterData.tsx` en una nueva pestaña "Permisos" (con dos sub-tabs si se agrupa junto a algo más, o una sola pestaña simple).

### 2.2 Tabla de solicitudes: `permission_requests`
Columnas:
- `employee_id` (→ employees)
- `permission_type_id` (→ permission_types)
- `start_date`, `end_date` (date), `hours_requested` (numeric, nullable — horas solicitadas si aplica)
- `reason` (text) — motivo/justificación
- `status`: `'pendiente' | 'aprobado' | 'rechazado'`
- `employee_signature_data`, `employee_signed_by_name`, `employee_signed_at` — firma del empleado al radicar
- `approver_signature_data`, `approver_signed_by_name`, `approver_job_position_id`, `approved_at`, `approved_by` (→ profiles) — firma de quien aprueba, dejando escrito el cargo real de quien firmó
- `rejection_reason` (text, nullable)
- `payroll_event_id` (→ payroll_events, nullable) — vínculo a la novedad de nómina generada automáticamente al aprobar si el tipo de permiso causa deducción
- `created_by`, `created_at`, `updated_at`

RLS: mismo patrón que `payroll_events` (select staff o el propio empleado; insert staff o el propio empleado en estado pendiente; update solo staff con `CAN_REVIEW_PAYROLL`).

### 2.3 Flujo de UI
- **`src/pages/PermissionRequests.tsx`** (ruta `/permisos`, grupo "Personal"):
  - Listado con filtro por estado (Pendientes/Aprobados/Rechazados/Todos), columnas: Empleado, Tipo, Fechas, Horas, Estado.
  - Botón "Nueva solicitud" → `PermissionRequestFormDialog` (selección de tipo de permiso [autocompleta si es de ley / horas a deducir], fechas, motivo, y captura de **firma del empleado** con `<SignaturePad />` en el mismo formulario de creación — "solicitar y firmar" en un solo paso, igual que se pidió: "firma del empleado y un botón").
  - Para solicitudes pendientes, el staff con `CAN_REVIEW_PAYROLL` ve un botón "Revisar" que abre `PermissionApprovalDialog`: muestra los datos, permite Aprobar (con `<SignaturePad />` + nombre + cargo de quien aprueba) o Rechazar (con motivo). Al aprobar:
    - Guarda firma/cargo aprobador, `status = 'aprobado'`.
    - Si `permission_type.causes_payroll_deduction`, inserta automáticamente una fila en `payroll_events` (`type: 'permiso_remunerado'` si `is_legal` o... — se define simplemente como `permiso_remunerado`/`permiso_no_remunerado` según un nuevo booleano implícito: se reutiliza `causes_payroll_deduction` para decidir entre `permiso_remunerado` (sí deduce, ya remunerado con descuento de horas) — **aclaración**: se mapea `causes_payroll_deduction = true` → `payroll_events.type = 'permiso_remunerado'` con `hours = deduction_hours`; si no causa deducción → no crea novedad (no aplica). Vincula `payroll_event_id`.
  - Botón "Descargar PDF" en cada solicitud aprobada/rechazada: genera un PDF con los datos del permiso, motivo, y las dos firmas lado a lado (empleado / aprobador con su cargo), usando el patrón `drawContractSignatures` de `src/lib/pdf.ts` (se adapta a una función nueva `generatePermissionRequestPdf`).

### 2.4 Reportes (`src/pages/Reports.tsx`)
Nueva sección "Permisos":
- KPI cards: Pendientes / Aprobados / Rechazados (totales).
- Gráfico: cantidad de permisos por cargo (usa `job_positions` del empleado).
- Tabla + Excel: **"Permisos por cargo, fecha y empleado"** — filas: empleado, cargo, tipo de permiso, es de ley (Sí/No), fecha inicio/fin, horas deducidas, estado, aprobado por, fecha aprobación.

### 2.5 Dashboard
Card adicional (dentro del mismo grid de recordatorios de la Parte 1): **"Permisos"** con conteo de Pendientes / Aprobados (mes actual) / Rechazados, y lista de los últimos pendientes con link a `/permisos`.

### 2.6 Navegación y rutas
- `src/components/layout/app-layout.tsx`: nuevo link **"Permisos"** dentro del grupo "Personal", icono `ClipboardSignature` (o similar), roles `["admin","director_operativo","coordinador_rrhh","supervisor","empleado"]` (mismo patrón que Novedades/Dotación).
- `src/router.tsx`: ruta `/permisos` con `RoleGuard moduleKey="personal"` y todos los roles.

### 2.7 Tipos (`src/lib/types.ts`)
Se agregan: `PermissionType`, `PermissionRequest`, `PermissionRequestStatus`, labels, y `CAN_MANAGE_PERMISSION_TYPES` (mismo set que `CAN_MANAGE_CONTRACT_TYPES`).

## Archivos nuevos
- `supabase/migrations/migration_<ts>` (permission_types, permission_requests, RLS, seed opcional)
- `src/components/master-data/permission-types-panel.tsx`
- `src/pages/PermissionRequests.tsx`
- `src/components/permissions/permission-request-form-dialog.tsx`
- `src/components/permissions/permission-approval-dialog.tsx`
- Función `generatePermissionRequestPdf` agregada a `src/lib/pdf.ts`

## Archivos modificados
- `src/pages/Dashboard.tsx` (6 nuevas cards de recordatorios: contratos, novedades, cotizaciones, dotación, memorandos, permisos)
- `src/pages/Reports.tsx` (sección de reportes de permisos + Excel)
- `src/pages/MasterData.tsx` (pestaña "Permisos" con el panel de tipos)
- `src/router.tsx`, `src/components/layout/app-layout.tsx`
- `src/lib/types.ts`

## Decisiones confirmadas por el usuario
1. La validación de "cargo que autoriza" es informativa: cualquier rol con `CAN_REVIEW_PAYROLL` puede aprobar, y se deja registrado el nombre + cargo real de quien firmó.
2. Al aprobar un permiso con deducción de nómina, se crea automáticamente una novedad vinculada en `payroll_events`.
3. Pueden crear solicitudes: el propio empleado (para sí mismo) y el staff (para cualquier empleado), igual que Novedades.
