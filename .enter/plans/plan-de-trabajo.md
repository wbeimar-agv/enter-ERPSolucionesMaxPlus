# Botón "Importar Excel" en todas las tablas maestras que aún no lo tienen

## Contexto
El componente genérico `MasterCatalogPanel` ya trae importación Excel integrada (todo catálogo simple la hereda automáticamente). El patrón reutilizable (`ImportExcelDialog` + `downloadExcelTemplate` + `handleImportRows`) también ya está implementado en `job-positions-panel.tsx`, `wage-rate-panel.tsx`, `social-security-provider-panel.tsx`, `interview-types-panel.tsx``, `loyalty-types-panel.tsx` y `permission-types-panel.tsx`.

Faltan 5 paneles personalizados con datos en forma de lista simple (nombre + campos propios) que aún no lo tienen:
1. **`activities-panel.tsx`** (Actividades — Plan de trabajo) ← el ejemplo mencionado explícitamente por el usuario.
2. **`contract-types-panel.tsx`** (Tipos de contrato)
3. **`addon-options-panel.tsx`** (Valores agregados)
4. **`service-costing-panel.tsx`** (Costeo)
5. **`interview-questions-panel.tsx`** (Banco de preguntas)

**Quedan fuera de alcance** (confirmado en la auditoría, no son listas de registros simples):
- `schedule-panel.tsx` (Cronograma): es una matriz día/hora por cargo, no una lista de filas.
- `contract-templates-panel.tsx`: texto largo con variables, no datos tabulares.
- `access-profiles-panel.tsx` / `roles-panel.tsx`: matrices de permisos por módulo, no listas nombradas.
- `company-profile-panel.tsx`: registro único de configuración, no una lista.

## Diseño por panel (mismo patrón: `ImportExcelDialog` + `handleImportRows` + `downloadExcelTemplate` con `templateExampleRow`)

### 1. `activities-panel.tsx`
- Columnas: `nombre, cargo, descripcion`.
- `cargo` → lookup exacto en `positions` (ya cargado en el panel) por nombre → `job_position_id` (obligatorio, igual que en el formulario manual).
- El PDF de instrucciones **no** se importa por Excel (requiere subir archivo); se puede agregar después editando el registro.
- Ejemplo: `"Barrido de zonas comunes", "Auxiliar de Aseo", "Barrido y trapeado de pasillos y áreas comunes"`.
- Permiso: `CAN_MANAGE_ACTIVITIES`.

### 2. `contract-types-panel.tsx`
- Columnas: `nombre, aplica_a, cantidad_personal, horario, dias_semana, tarifa_mensual, condiciones_facturacion`.
- `aplica_a` → debe ser exactamente `cliente` o `empleado` (por defecto `cliente` si viene vacío o inválido).
- Las 5 columnas de alcance son booleanas (`parseBoolean`, ya usado en otros importadores), por defecto `true` si vienen vacías (igual que `EMPTY_SCOPE`).
- Ejemplo: `"Contrato civil por servicios", "cliente", "si", "si", "si", "si", "si"`.
- Permiso: `CAN_MANAGE_CONTRACT_TYPES`.

### 3. `addon-options-panel.tsx`
- Columnas: `nombre, tiempo_asignacion`.
- `tiempo_asignacion` → lookup opcional en `addon_durations` (ya cargado en el panel) por nombre → `duration_id`.
- Ejemplo: `"Turno adicional nocturno", "1 mes"`.
- Permiso: reutilizar el mismo rol ya usado por el panel (`CAN_MANAGE_CONTRACTS`, confirmado en la auditoría).

### 4. `service-costing-panel.tsx`
- Columnas: `tipo_servicio, tarifa_mensual`.
- `tipo_servicio` → lookup obligatorio en `service_types` por nombre → `service_type_id`.
- La vinculación con cargos (many-to-many) **no** se incluye en el import (se deja para edición manual posterior, ya que requiere selección múltiple); se documenta en la descripción del diálogo.
- Ejemplo: `"Aseo y cafetería", "1800000"`.
- Permiso: `CAN_MANAGE_SERVICE_COSTING`.

### 5. `interview-questions-panel.tsx`
- Columnas: `pregunta, categoria, tipo_entrevista, tipo_pregunta, opciones`.
- `tipo_entrevista` → lookup obligatorio en `interview_types` por nombre → `interview_type_id`.
- `tipo_pregunta` → debe ser `opcion_unica` u `abierta` (por defecto `abierta` si viene vacío/ inválido).
- `opciones` → solo aplica si `tipo_pregunta = opcion_unica`; formato `"Etiqueta:puntaje; Etiqueta:puntaje"` (se parsea dividiendo por `;` y luego por `:`), se insertan en `interview_question_options` tras crear la pregunta (mismo patrón ya usado en el alta manual).
- Ejemplo: `"¿Cómo calificaría el trato del personal?", "Servicio", "Encuesta de Percepción de Servicio", "opcion_unica", "Excelente:5; Bueno:3; Deficiente:1"`.
- Permiso: reutilizar el mismo rol ya usado por el panel de preguntas (`CAN_MANAGE_INTERVIEW_TYPES`, a confirmar en el archivo).

## Regla para tablas maestras nuevas (a futuro)
Se agrega una sección a `CodeGuideline.md` (Convenciones de Tablas maestras) indicando: todo panel nuevo de tabla maestra que muestre una lista simple de registros nombrados **debe** incluir el botón "Importar Excel" (`ImportExcelDialog` + `downloadExcelTemplate` + `handleImportRows`, con `templateExampleRow`), salvo que sea: (a) un registro único de configuración, (b) una matriz de permisos/horarios, o (c) contenido de texto largo/plantillas. Si se usa `MasterCatalogPanel`, la importación ya viene incluida automáticamente y no requiere nada adicional.

## Archivos a editar
- `src/components/master-data/activities-panel.tsx`
- `src/components/master-data/contract-types-panel.tsx`
- `src/components/master-data/addon-options-panel.tsx`
- `src/components/master-data/service-costing-panel.tsx`
- `src/components/master-data/interview-questions-panel.tsx`
- `CodeGuideline.md` (nueva sección de convención)

## Implementation checklist
- [passed] `activities-panel.tsx`: agregar `ImportExcelDialog` + `handleImportRows` (lookup de cargo, sin PDF) + botón "Importar Excel" junto a "Nueva actividad".
- [passed] `contract-types-panel.tsx`: agregar `ImportExcelDialog` + `handleImportRows` (enum `aplica_a` + 5 booleanos de alcance) + botón.
- [passed] `addon-options-panel.tsx`: agregar `ImportExcelDialog` + `handleImportRows` (lookup opcional de duración) + botón.
- [passed] `service-costing-panel.tsx`: agregar `ImportExcelDialog` + `handleImportRows` (lookup de tipo de servicio + tarifa numérica) + botón.
- [passed] `interview-questions-panel.tsx`: agregar `ImportExcelDialog` + `handleImportRows` (lookup de tipo de entrevista, enum tipo de pregunta, parseo de opciones "etiqueta:puntaje") + botón.
- [passed] `CodeGuideline.md`: agregar la sección de convención de importación para tablas maestras nuevas.

## Verification checklist
- [manual-required] Descargar y revisar la plantilla de cada uno de los 5 paneles: encabezados correctos y fila de ejemplo visible en gris/cursiva.
- [manual-required] Importar un archivo válido en cada panel y confirmar que los registros aparecen en la tabla tras el import.
- [manual-required] Probar un valor de lookup inexistente (ej. cargo/tipo de servicio/tipo de entrevista que no existe) → debe reportarse como error de fila sin romper el resto del import.
- [manual-required] En `interview-questions-panel.tsx`, importar una pregunta `opcion_unica` con 3 opciones y confirmar que las opciones y puntajes quedan guardados correctamente.
- [manual-required] Confirmar que un usuario sin el rol de gestión correspondiente no ve el botón "Importar Excel" en ninguno de los 5 paneles.
- [passed] Build/lint del proyecto sin errores tras los cambios.
