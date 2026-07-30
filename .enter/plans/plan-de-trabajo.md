# Bitácora: evidencia del supervisor, informe horizontal, alertas en tablero y responsable de registro por cargo

## Contexto

El módulo Bitácora ya resuelve "quién resuelve" y "quién valida" por cargo
(`responsible_job_position_id`, `supervisor_job_position_id` en
`logbook_types`). Faltan 4 mejoras confirmadas con el usuario:

1. El supervisor debe poder adjuntar foto/video de soporte **al validar**,
   no solo comentario de texto.
2. El informe (PDF y el diálogo "Ver detalle" en pantalla) debe mostrarse en
   **3 columnas horizontales**: Novedad (con evidencia) | Solución (texto +
   soporte) | Validación (texto + evidencia), en vez de bloques apilados
   verticalmente.
3. El **tablero principal** (`Dashboard.tsx`) debe mostrar una alerta de
   bitácoras pendientes, siguiendo el patrón `ReminderCard` ya usado para
   contratos/novedades/permisos.
4. Se agrega un tercer campo `registrant_job_position_id` (cargo que puede
   **registrar**) en `logbook_types`, con el mismo mecanismo ya usado para
   responsable/supervisor: si se deja vacío, cualquier personal
   administrativo (`CAN_MANAGE_CLIENTS`) puede registrar (retrocompatible).
   El "Resumen PDF" existente se renombra dinámicamente a "Informe general
   del cliente" cuando hay un cliente filtrado (sin cambio funcional).

## Cambios de base de datos

- `logbook_entries`: agregar `validation_evidence_url text`,
  `validation_evidence_type text check (in ('foto','video'))` (mismo patrón
  que `evidence_before_url`/`evidence_after_url`).
- `logbook_types`: agregar `registrant_job_position_id uuid references
  job_positions(id) on delete set null` (nullable = "cualquier admin").
- RLS de `logbook_entries_insert`: ampliar el `with check` para permitir
  también al empleado cuyo cargo coincide con
  `registrant_job_position_id` del tipo seleccionado (vía `exists` a
  `logbook_types`, igual patrón que las políticas de resolver/validar).
- `guard_logbook_validation()`: agregar `validation_evidence_url`/
  `validation_evidence_type` a la lista de campos protegidos por
  "solo el cargo supervisor puede tocarlos".

## Frontend

**`validate-logbook-dialog.tsx`**: agrega `EvidenceCaptureField` (ya
existente, reutilizado tal cual de `resolve-logbook-dialog.tsx`) para subir
foto/video al bucket `logbook-evidence` antes de guardar; se envía junto con
`supervisor_comments` al marcar `validada`.

**`logbook-types-panel.tsx`**: nuevo selector "Cargo que puede registrar"
(opcional, con opción "Cualquier personal administrativo"), mismo patrón
visual que los selectores de responsable/supervisor ya existentes.

**`logbook-entry-form-dialog.tsx`**: si el tipo de bitácora seleccionado
tiene `registrant_job_position_id` distinto al cargo del usuario actual (y
el usuario no es staff), se deshabilita ese tipo en el selector con una nota
("Solo puede registrar: <cargo>"). La validación real de todos modos ocurre
en RLS.

**Informe horizontal — `src/pages/Logbook.tsx` (diálogo "Ver detalle") y
`src/lib/pdf.ts` (`drawLogbookEntryBlock`)**: reestructurar de 3 bloques
verticales a una rejilla de 3 columnas iguales:
- Columna 1 "Novedad": título, descripción, fecha/hora reportada, evidencia
  antes (foto/video).
- Columna 2 "Solución": descripción de resolución, fecha/hora resuelta,
  evidencia después.
- Columna 3 "Validación": comentarios del supervisor, fecha/hora validada,
  nueva evidencia de validación.
En pantalla se usa un grid de 3 columnas (`grid-cols-3` con `sm:grid-cols-1`
para responsive); en el PDF se calculan 3 anchos de columna fijos sobre el
ancho de página y se dibuja cada bloque con `doc.text`/`doc.addImage`
posicionado por `x` en vez de apilar en `y`, avanzando la fila completa
juntas (la fila avanza a la altura del bloque más alto de las 3).

**Botón de informe — `Logbook.tsx`**: el botón "Resumen PDF" cambia su
etiqueta a "Informe general del cliente" cuando `clientFilter !== ALL`
(mismo `onClick`/`generateLogbookReportSummaryPdf` existente, sin cambios
de lógica).

## Alertas en el tablero principal

**`src/pages/Dashboard.tsx`**: agregar una consulta a `logbook_entries`
(`select *` con `neq("status","validada")`) igual patrón que
`pendingPayrollEvents`, calcular bloques `logbookBlocks: ReminderBlock[]`
(Pendientes / Resueltas sin validar / Total activas) y renderizar un
`ReminderCard` adicional "Bitácora de clientes" con `viewAllPath="/bitacora"`,
insertado en la rejilla de "Otros recordatorios" junto a los demás.

## Implementation checklist
- [passed] Migración: `logbook_entries` gana `validation_evidence_url` + `validation_evidence_type`; `logbook_types` gana `registrant_job_position_id` (nullable).
- [passed] RLS: `logbook_entries_insert` permite también al cargo `registrant_job_position_id` del tipo, además de `CAN_MANAGE_CLIENTS`.
- [passed] `guard_logbook_validation()` protege también los 2 campos nuevos de evidencia de validación (solo cargo supervisor o staff).
- [passed] `validate-logbook-dialog.tsx`: captura y sube evidencia de validación junto con el comentario.
- [passed] `logbook-types-panel.tsx`: selector "Cargo que puede registrar" (opcional).
- [passed] `logbook-entry-form-dialog.tsx`: deshabilita en el selector los tipos cuyo cargo registrante no coincide con el del usuario (no-staff).
- [passed] `Logbook.tsx` (diálogo "Ver detalle"): rejilla de 3 columnas Novedad/Solución/Validación, incluye evidencia de validación.
- [passed] `pdf.ts` (`drawLogbookEntryBlock` y afines): rediseño a 3 columnas horizontales con evidencias por columna, sin romper el resumen por cliente (múltiples entradas apiladas en filas, cada una con sus 3 columnas).
- [passed] Botón "Resumen PDF" en `Logbook.tsx` cambia a "Informe general del cliente" cuando hay un cliente filtrado.
- [passed] `Dashboard.tsx`: nueva consulta + `ReminderCard` "Bitácora de clientes" con pendientes/resueltas sin validar/total, enlazando a `/bitacora`.

## Verification checklist
- [manual-required] El supervisor (cargo correcto) valida una bitácora adjuntando una foto; se guarda y se ve en el detalle y en el PDF.
- [manual-required] Un empleado sin el cargo supervisor no puede modificar los campos de validación ni su evidencia (RLS lo rechaza).
- [manual-required] Configurar "Cargo que puede registrar" en un tipo; un empleado con ese cargo puede crear bitácoras de ese tipo; uno sin él, no (RLS).
- [passed] Dejar "Cargo que puede registrar" vacío en otro tipo; confirmar que el personal administrativo sigue pudiendo crearlas igual que antes.
- [manual-required] Detalle en pantalla y PDF de una bitácora completa (reportada, resuelta, validada) muestran las 3 columnas lado a lado con su evidencia respectiva, no apiladas verticalmente.
- [manual-required] Filtrar por un cliente y confirmar que el botón dice "Informe general del cliente" y genera el PDF con todas sus bitácoras filtradas.
- [manual-required] Tablero principal muestra la tarjeta "Bitácora de clientes" con el conteo correcto de pendientes y enlaza a `/bitacora`.
- [passed] `pnpm lint` y build sin errores.
