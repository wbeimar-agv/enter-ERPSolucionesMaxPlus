# Módulo Bitácora (Negocios) — reporte de novedades por cliente con evidencia y validación

## Contexto

Se pide un módulo de bitácora dentro de **Negocios** (al final del grupo) para
registrar novedades/necesidades por cliente con evidencia foto/video, que
quedan pendientes hasta resolverse. Cada bitácora tiene un **tipo**
(parametrizable en una tabla maestra dentro de la sección Clientes de Tablas
maestras) que define: el **cargo** responsable de resolver, el **% de
recursos de inventario** disponibles para usar en la solución, si **requiere
validación de un supervisor** (y qué cargo supervisa), y la **periodicidad
en días** para reenviar el informe de pendientes al responsable por correo.

Reutiliza patrones ya existentes: `MasterCatalogPanel`/paneles CRUD de
Tablas maestras, `CameraCaptureButton` (foto), `sign-delivery-dialog.tsx`
(descuento de stock de `inventory_items` + evidencia), el flujo de
aprobación de `permission-approval-dialog.tsx` (aprobar/rechazar con
comentarios), y `send-memo-email` (backend function con Resend) para el
correo.

Decisiones confirmadas con el usuario:
1. **Sin cron real**: el envío "cada X días" se dispara al cargar el módulo
   Bitácora — se revisan las bitácoras cuya última fecha de envío + los
   días configurados ya venció, y se envían automáticamente en ese
   momento (patrón "on-demand disparado por visita", coherente con que
   Enter Cloud no tiene tareas en segundo plano).
2. **Solo correo por ahora**: WhatsApp queda como interruptor visual
   "Próximamente" (no funcional), sin necesidad de credenciales de
   terceros ahora.
3. **Responsable = cargo** (no empleado específico): el tipo de bitácora
   define un `job_position_id` responsable; cualquier empleado con ese
   cargo puede resolver. Igual patrón para el cargo supervisor.

**Nueva captura de video**: no existe hoy `MediaRecorder` en el proyecto
(solo fotos). Se añade un componente nuevo `video-capture-button.tsx`
espejo de `camera-capture-button.tsx`, grabando con `MediaRecorder` a
`video/webm` (soportado nativamente por navegadores modernos sin
dependencias nuevas).

## Modelo de datos (Enter Cloud)

**1. `logbook_types`** (tabla maestra, vive dentro de "Tablas maestras →
Clientes" como nueva sub-pestaña "Tipos de bitácora"):
`id, company_id, name, responsible_job_position_id (fk job_positions),
requires_supervisor_validation boolean default false,
supervisor_job_position_id (fk job_positions, nullable),
report_frequency_days int not null default 7, status, created_at`.
RLS: select por compañía; insert/update/delete `CAN_MANAGE_MASTER_DATA`
(admin, coordinador_rrhh) — mismo patrón que el resto de catálogos de
Tablas maestras. `trg_set_company_id` + `trg_audit_log`.

**2. `logbook_entries`** (la bitácora en sí — el pendiente reportado):
`id, company_id, client_id (fk clients), logbook_type_id (fk
logbook_types), title, description, evidence_before_url, evidence_before_type
('foto'|'video'), status ('pendiente'|'resuelta'|'validada'|'rechazada'
default 'pendiente'), reported_by (fk profiles), reported_at default now(),
resolution_description text, evidence_after_url, evidence_after_type,
resolved_by (fk employees, nullable), resolved_at, supervisor_comments text,
validated_by (fk profiles), validated_at, last_report_sent_at timestamptz`.
RLS: select por compañía (todo el staff `is_staff` + el empleado responsable
vía `get_current_employee_id` si su cargo coincide con `responsible_job_position_id`
del tipo — se resuelve con una vista/exists, sin decidir privilegio en el
cliente); insert `CAN_MANAGE_CLIENTS` (quien reporta la novedad); update de
resolución permitido a `is_staff` o al empleado cuyo `job_position_id`
coincide con el responsable del tipo (vía `exists` a `employees`+`logbook_types`);
update de validación solo a `is_staff`. `trg_set_company_id` + `trg_audit_log`.

**3. `logbook_entry_materials`** (recursos/materiales usados en la
resolución, N:M con inventario y cantidad):
`id, logbook_entry_id (fk logbook_entries cascade), inventory_item_id (fk
inventory_items), quantity_used numeric not null`. Al insertarse, un
trigger `trg_deduct_inventory_stock` descuenta `stock_quantity` de
`inventory_items` (mismo efecto que ya hace `sign-delivery-dialog.tsx` en
el cliente, pero aquí se hace del lado del servidor porque son múltiples
filas insertadas juntas — más seguro que replicarlo en el cliente para N
materiales). RLS heredada vía `exists` a `logbook_entries`.

## Backend function nueva

**`send-logbook-report-email`** (mismo patrón que `send-memo-email`):
recibe `client_id`, junta las bitácoras pendientes de ese cliente cuyo tipo
ya venció su `report_frequency_days` desde `last_report_sent_at` (o nunca
se envió), arma un HTML cronológico con encabezado del cliente (nombre,
fecha/hora de envío) y cada pendiente (fecha/hora, descripción, foto/video
antes si aplica), lo envía a `contact_email` del cliente vía Resend, y
actualiza `last_report_sent_at` de cada bitácora incluida. Se invoca desde
el frontend al cargar el módulo (revisión automática) y también con un
botón manual "Enviar informe ahora" por cliente.

## Páginas y componentes nuevos

- **`src/pages/Logbook.tsx`** (ruta `/bitacora`, dentro de Negocios,
  `moduleKey="negocios"`, roles: admin, director_operativo,
  coordinador_rrhh, supervisor, empleado — el empleado solo ve/resuelve las
  bitácoras de su cargo responsable).
  - Lista de bitácoras con filtro por cliente/tipo/estado, badge de estado.
  - Al cargar, dispara silenciosamente la revisión de envíos vencidos
    (llama la backend function por cada cliente con bitácoras pendientes
    vencidas).
  - Botón "Nueva bitácora": cliente, tipo, título, descripción, captura de
    foto (`CameraCaptureButton`) o video (`video-capture-button.tsx` nuevo)
    como evidencia "antes".
  - Kebab por fila: Ver detalle / Resolver / Validar (según rol y estado) /
    Eliminar (`CAN_DELETE_RECORDS`).
- **`src/components/logbook/resolve-logbook-dialog.tsx`**: descripción de
  la solución, selector de materiales usados (tabla `inventory_items`
  activos, cantidad, valida contra `stock_quantity` disponible — mismo
  patrón de validación que `sign-delivery-dialog.tsx`), captura de
  foto/video "después" como soporte. Al guardar: inserta en
  `logbook_entry_materials` (dispara el trigger de descuento de stock),
  actualiza `logbook_entries` a `resuelta` (o `pendiente validación` si el
  tipo lo requiere).
- **`src/components/logbook/validate-logbook-dialog.tsx`**: para el cargo
  supervisor — comentarios de mejora/ajuste + botón "Dar visto bueno"
  (pasa a `validada`) o "Solicitar ajuste" (vuelve a `pendiente` con el
  comentario visible al responsable).
- **`src/components/master-data/logbook-types-panel.tsx`**: CRUD del tipo
  de bitácora (nombre, cargo responsable, checkbox "requiere validación de
  supervisor" + selector de cargo supervisor condicional, días de
  frecuencia del informe). Mismo patrón de formulario que paneles
  existentes de Tablas maestras.
- **`src/components/shared/video-capture-button.tsx`**: nuevo, espejo de
  `camera-capture-button.tsx` usando `MediaRecorder` (graba hasta que el
  usuario detiene, sube como `video/webm` al bucket de evidencia).

## PDF del reporte cronológico ("antes y después")

**`generateLogbookReportPdf`** en `src/lib/pdf.ts` (reutiliza
`resolveColors`/`addHeader`/`addFooter`/`ensureSpace`): encabezado con
cliente + fecha/hora de generación; por cada bitácora, en orden
cronológico: fecha/hora reportada, texto del pendiente, foto "antes" (si
es imagen; si es video se indica "Ver video: [enlace]" ya que jsPDF no
reproduce video), texto de la solución, foto "después", tabla de recursos
utilizados (material + cantidad), y el estado de validación del supervisor
con sus comentarios si aplica. Se ofrece por bitácora individual y como
resumen completo del cliente (mismo patrón de scope "individual/todos" ya
usado en Nómina).

## Storage

Nuevo bucket `logbook-evidence` (público de lectura, insert autenticado),
mismo patrón que `uniform-deliveries`/`contract-evidence`.

## Navegación y roles

`app-layout.tsx`: nuevo ítem "Bitácora" al final del grupo **Negocios**
(después de "Contratos"), ícono `NotebookPen` o `ClipboardList`. Ruta
`/bitacora` en `router.tsx`. Nuevo rol
`CAN_MANAGE_LOGBOOK_TYPES: AppRole[] = ["admin", "coordinador_rrhh"]` en
`src/lib/types.ts` (para el CRUD del tipo en Tablas maestras), más tipos
`LogbookType`, `LogbookEntry`, `LogbookEntryMaterial`,
`LogbookEntryStatus`, y entradas en `AUDIT_TABLE_LABELS`.

`MasterData.tsx`: nueva sub-pestaña "Tipos de bitácora" dentro del tab de
primer nivel "Clientes" (junto a fidelización/tipos de negocio), usando
`LogbookTypesPanel`.

## Implementation checklist
- [passed] Migración: `logbook_types` (tabla + RLS + auditoría), dentro de
      Tablas maestras → Clientes.
- [passed] Migración: `logbook_entries` (tabla + RLS con reglas de responsable
      por cargo + auditoría).
- [passed] Migración: `logbook_entry_materials` + trigger
      `trg_deduct_inventory_stock` que descuenta `inventory_items.stock_quantity`.
- [passed] Bucket `logbook-evidence` creado con política pública de lectura +
      insert autenticado.
- [passed] `video-capture-button.tsx`: grabación con `MediaRecorder`, mismo
      manejo de permisos/errores que `camera-capture-button.tsx`.
- [passed] `logbook-types-panel.tsx`: CRUD completo, integrado en MasterData →
      Clientes.
- [passed] `src/pages/Logbook.tsx`: listado, filtros, creación de bitácora con
      evidencia "antes" (foto o video).
- [passed] `resolve-logbook-dialog.tsx`: selector de materiales con validación
      de stock, evidencia "después", transición de estado según si
      requiere validación.
- [passed] `validate-logbook-dialog.tsx`: comentarios + visto bueno/ajuste,
      restringido al cargo supervisor definido en el tipo.
- [passed] Backend function `send-logbook-report-email`: arma el HTML
      cronológico y envía por Resend al `contact_email` del cliente;
      actualiza `last_report_sent_at`.
- [passed] `Logbook.tsx` dispara la revisión de envíos vencidos al cargar +
      botón manual "Enviar informe ahora" por cliente.
- [passed] `generateLogbookReportPdf` en `pdf.ts`: reporte cronológico
      antes/después con encabezado de cliente, recursos utilizados y
      estado de validación; individual y resumen por cliente.
- [passed] Nav: "Bitácora" al final del grupo Negocios + ruta `/bitacora`.
- [passed] `CAN_MANAGE_LOGBOOK_TYPES`, tipos (`LogbookType`, `LogbookEntry`,
      `LogbookEntryMaterial`) y `AUDIT_TABLE_LABELS` en `src/lib/types.ts`.
- [passed] Interruptor "WhatsApp (próximamente)" visible pero deshabilitado en
      la UI de envío del informe.

## Verification checklist
- [manual-required] Crear un tipo de bitácora con cargo responsable X y cargo supervisor
      Y, frecuencia 3 días; confirmar que aparece en Tablas maestras →
      Clientes → Tipos de bitácora.
- [manual-required] Reportar una bitácora nueva para un cliente con foto "antes";
      confirmar que queda en estado "pendiente" y visible para
      empleados con cargo X.
- [manual-required] Reportar otra bitácora con video "antes"; confirmar que se sube y se
      reproduce/enlaza correctamente.
- [manual-required] Resolver la bitácora seleccionando 2 materiales de inventario con
      cantidad; confirmar que `stock_quantity` de esos ítems disminuye
      exactamente en la cantidad usada, y que no se puede usar más
      cantidad de la disponible.
- [manual-required] Con "requiere validación" activado: confirmar que la bitácora queda
      en un estado intermedio hasta que el cargo supervisor la valide o
      pida ajuste con comentarios.
- [manual-required] Confirmar que un empleado sin el cargo responsable NO puede resolver
      la bitácora (verifica la política RLS, no solo el cliente).
- [manual-required] Simular que pasaron los días de frecuencia configurados; al recargar
      el módulo Bitácora, confirmar que se dispara el envío del correo al
      `contact_email` del cliente y se actualiza `last_report_sent_at`.
- [manual-required] Descargar el PDF de una bitácora resuelta y validada: confirmar
      orden cronológico, encabezado del cliente con fecha/hora, fotos
      antes/después, recursos utilizados y comentarios del supervisor.
- [passed] `pnpm lint` y build sin errores.
