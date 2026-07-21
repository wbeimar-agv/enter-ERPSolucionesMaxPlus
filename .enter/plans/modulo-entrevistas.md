# Plan: Módulo de Entrevistas/Evaluaciones parametrizadas

## Contexto
Nuevo módulo para aplicar entrevistas/evaluaciones (a aspirantes o a empleados activos) con un banco único de preguntas parametrizado por peso, respuestas de opción/escala con puntaje, evidencia fotográfica opcional por respuesta, cálculo automático de puntaje total, informe resumen graficado, y exportación a Excel/PDF. Sigue el mismo patrón multiempresa (`company_id` + RLS) y de UI ya usado en el resto del sistema.

Decisiones confirmadas:
- Aplica tanto a **aspirantes** (datos capturados libremente: nombre, documento, teléfono, cargo aspirado) como a **empleados activos** (vinculando opcionalmente el `employee_id` si ya existe en el sistema) — un único campo de aspirante que se puede o no linkear a un empleado existente.
- Preguntas de **opción múltiple/escala**: cada pregunta tiene un conjunto de opciones de respuesta, cada opción con su propio puntaje (ej. escala 1-5, o niveles "Bajo/Medio/Alto/Excelente" cada uno con un valor). Cada respuesta admite adjuntar una imagen de evidencia opcional.
- Banco de preguntas **único y reutilizable** (no plantillas por tipo de entrevista) — simplifica el modelo y es exactamente lo pedido.
- Solo roles de gestión (Admin, Director Operativo, Coordinador RRHH) pueden crear preguntas y aplicar/registrar entrevistas.

## 1. Base de datos

**Catálogo `interview_questions`** (banco único de preguntas):
- `id, company_id, question_text, category (text, opcional, ej. "Actitud", "Conocimiento técnico"), status, created_at`.

**Catálogo `interview_question_options`** (las opciones de respuesta + puntaje de cada pregunta):
- `id, company_id, question_id FK, option_label (ej. "Excelente", "5"), score numeric, sort_order int, created_at`.
- Administrado junto con la pregunta en el mismo formulario (al crear/editar una pregunta se editan sus opciones y puntajes en la misma pantalla, patrón similar a "valores agregados" de contrato).

**Tabla `interviews`** (una entrevista aplicada):
- `id, company_id, candidate_name, candidate_document, candidate_phone, position_applied, employee_id FK nullable (si ya es empleado), interview_date date default today, interviewer_id FK profiles, total_score numeric default 0, max_possible_score numeric default 0, status (en_progreso/completada), notes, created_at`.

**Tabla `interview_answers`** (respuesta por pregunta dentro de una entrevista):
- `id, interview_id FK, question_id FK, option_id FK (la opción/puntaje elegido), evidence_url text nullable (foto de evidencia), notes text nullable, created_at`. Único por `(interview_id, question_id)`.

**Trigger** `recalculate_interview_score`: al insertar/actualizar/borrar una `interview_answers`, recalcula `total_score` (suma de puntajes de las opciones elegidas) y `max_possible_score` (suma del mayor puntaje posible de cada pregunta respondida) en la fila `interviews` correspondiente — evita tener que sumar en el frontend y mantiene el dato consistente.

**Storage**: nuevo bucket `interview-evidence` (público lectura, escritura autenticados), mismo patrón que `uniform-deliveries`.

**RLS**: todo bajo `company_id`, con gestión restringida a `CAN_MANAGE_INTERVIEWS = ["admin", "director_operativo", "coordinador_rrhh"]`; lectura ampliada a todo el staff (para que un supervisor pueda consultar resultados aunque no cree entrevistas, igual que en otros módulos de solo-lectura ampliada).

## 2. Frontend

**Tablas Maestras → nueva pestaña "Preguntas de entrevista"**: panel dedicado `interview-questions-panel.tsx` (como `wage-rate-panel.tsx` pero con sub-gestión de opciones): listado de preguntas, al crear/editar una pregunta se listan sus opciones con `option_label` + `score`, permitiendo agregar/quitar opciones dinámicamente (mínimo 2 opciones).

**Nuevo módulo "Entrevistas"** (ítem de navegación nuevo en el sidebar, ícono `ClipboardCheck` o similar):
- Ruta `/entrevistas` — listado de entrevistas aplicadas (candidato, cargo aspirado, fecha, entrevistador, puntaje obtenido / puntaje máximo con % y barra de progreso, estado).
- Botón "Nueva entrevista": diálogo que primero captura datos del aspirante (nombre, documento, teléfono, cargo aspirado, y un selector opcional "¿Es un empleado existente?" que permite linkear un `employee_id`), luego pasa a una vista de aplicación de la entrevista.
- **Vista de aplicación de entrevista** (`/entrevistas/:id`): lista todas las preguntas activas del banco, cada una con su selector de opción (radio buttons con el puntaje visible) y un campo de carga de imagen de evidencia opcional (reutilizando el patrón de `sign-delivery-dialog.tsx`: input file con preview + subida a Storage al guardar). Se guarda pregunta por pregunta o al final en lote. Header con el puntaje acumulado en vivo (recalculado en frontend mientras se responde, más el trigger de BD como fuente de verdad tras guardar).
- Botón "Marcar como completada" cuando se han respondido todas las preguntas activas.

**Informe resumen graficado** (dentro de `/entrevistas/:id` o en una pestaña "Resultado"):
- Tarjeta de puntaje total con % (`total_score / max_possible_score`).
- Gráfico de barras (recharts + `ChartContainer`, mismo patrón que `Reports.tsx`) mostrando el puntaje obtenido por pregunta vs. el máximo posible — permite ver visualmente el "nivel de respuesta" por pregunta/prueba.
- Miniaturas de las imágenes de evidencia adjuntas por pregunta (si existen), con enlace para ampliar.

**Exportación**:
- Botón "Exportar a Excel" en el listado de entrevistas (`exportToExcel`): una fila por entrevista con candidato, cargo, entrevistador, fecha, puntaje/máximo/%, estado.
- Botón "Descargar PDF" por entrevista individual (nueva función `generateInterviewReportPdf` en `pdf.ts`, reutilizando `addHeader`/`drawMatrix`/`addSectionTitle`): datos del candidato, tabla de preguntas con opción elegida y puntaje, imágenes de evidencia incrustadas cuando existan, y puntaje total destacado.

## Archivos clave a crear/modificar
- Migración SQL: `interview_questions`, `interview_question_options`, `interviews`, `interview_answers`, trigger de recálculo, bucket `interview-evidence`, RLS de todo.
- `src/lib/types.ts` — nuevos tipos (`InterviewQuestion`, `InterviewQuestionOption`, `Interview`, `InterviewAnswer`) + labels + `CAN_MANAGE_INTERVIEWS`.
- `src/components/master-data/interview-questions-panel.tsx` (nuevo) + pestaña en `MasterData.tsx`.
- `src/pages/Interviews.tsx` (nuevo, listado).
- `src/pages/InterviewDetail.tsx` (nuevo, aplicar entrevista + ver resultado graficado).
- `src/components/interviews/interview-form-dialog.tsx` (nuevo, captura datos del aspirante/empleado).
- `src/components/interviews/interview-answer-row.tsx` (nuevo, opción de respuesta + carga de imagen).
- `src/lib/pdf.ts` — nueva función `generateInterviewReportPdf`.
- `src/router.tsx` y `src/components/layout/app-layout.tsx` — nueva ruta y entrada de navegación.

## Verificación
- Crear 3-4 preguntas con sus opciones y puntajes en Tablas Maestras.
- Registrar una entrevista para un aspirante nuevo (sin empleado existente) y para un caso vinculado a un empleado activo.
- Responder todas las preguntas, adjuntando imagen de evidencia en al menos una, y confirmar que el puntaje total se calcula correctamente.
- Ver el informe resumen graficado y confirmar que el gráfico de barras refleja el puntaje por pregunta.
- Exportar el listado a Excel y descargar el PDF de una entrevista individual, verificando que la imagen de evidencia aparece en el PDF.
