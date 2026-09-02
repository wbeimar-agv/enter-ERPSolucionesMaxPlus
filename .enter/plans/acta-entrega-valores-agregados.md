# Módulo SGSST — Motor de encuestas (empleados y clientes)

## Contexto
Se necesita un nuevo módulo **SGSST** (Sistema de Gestión de Seguridad y Salud en el Trabajo) dentro de **Operación**, con un motor de encuestas parametrizable dirigido a empleados y/o clientes. El motor debe permitir: configurar preguntas (opción múltiple, única o abierta, cada opción con un valor), adjuntar imagen o documento a cada pregunta, seleccionar destinatarios (todos o algunos empleados/clientes), generar un enlace único por destinatario que se valida con el número de documento (empleado) o NIT (cliente), almacenar las respuestas y generar un reporte de resultados por encuesta.

Decisiones confirmadas con el usuario:
- **Distribución de enlaces:** generar enlace único por destinatario + botón "Copiar enlace" (el admin lo envía por su canal). No se implementa envío automático por email.
- **Tipos de pregunta:** opción múltiple, opción única y abierta (las dos primeras con valor por opción).

## Modelo de datos (migración vía `supabase_migration`)

Enums nuevos:
- `sgsst_audience`: `'empleado' | 'cliente'`
- `sgsst_survey_status`: `'borrador' | 'abierta' | 'cerrada'`
- `sgsst_question_type`: `'opcion_unica' | 'opcion_multiple' | 'abierta'`

Tablas (todas con `company_id`, trigger `set_company_id` y RLS con `company_id = public.get_current_company_id(auth.uid())`, igual que `client_contracts`/`interview_questions`):
1. **sgsst_surveys** — `id, company_id, title, description, audience(sgsst_audience), status(sgsst_survey_status), created_by(profiles), created_at, updated_at`
2. **sgsst_survey_questions** — `id, company_id, survey_id (fk→surveys cascade), question_text, question_type, attachment_url, attachment_name, sort_order, required(bool default false), created_at`
3. **sgsst_survey_options** — `id, company_id, question_id (fk→questions cascade), option_label, option_value(numeric), sort_order, created_at`
4. **sgsst_survey_respondents** — `id, company_id, survey_id (fk→surveys cascade), audience, employee_id(fk nullable), client_id(fk nullable), identifier(text — documento o NIT snapshot), respondent_name(text), public_token(text unique), link_disabled(bool default false), submitted_at(timestamptz nullable), created_at`
5. **sgsst_survey_answers** — `id, company_id, respondent_id(fk→respondents cascade), survey_id, question_id, option_id(nullable), answer_text(nullable), option_value(numeric nullable), created_at`
   - Una fila por opción seleccionada (múltiple → N filas; única → 1 fila; abierta → 1 fila con `answer_text`).

Bucket público `sgsst-attachments` para adjuntos de preguntas: `insert into storage.buckets (id,name,public) values ('sgsst-attachments','sgsst-attachments',true) on conflict do nothing;` (mismo patrón que `migration_20260821_232558000`).

## Backend functions (service role, patrón `get-public-quote`/`sign-public-quote`)
1. **get-public-sgsst-survey** `{ token, identifier }` — busca respondent por `public_token`; 404 si no existe; si `link_disabled` → `{ alreadyAnswered:true, surveyTitle, respondentName, submittedAt }`; valida `identifier` (trim, case-insensitive) vs `respondent.identifier` → error si no coincide; devuelve `{ survey, respondentName, questions, optionsByQuestion }` (preguntas activas ordenadas, opciones ordenadas).
2. **submit-public-sgsst-survey** `{ token, identifier, answers }` — valida token+identifier, rechaza si `link_disabled`; arma filas de respuesta (snapshot `option_value` desde las opciones), inserta en `sgsst_survey_answers`, pone `link_disabled=true` y `submitted_at=now`; devuelve `{ success:true }`.

## Acceso / navegación / rutas
- `src/lib/access.ts` → añadir `{ key:"sgsst", label:"SGSST" }` a submódulos de `operacion` en `ACCESS_TREE`.
- `src/components/layout/app-layout.tsx` → grupo `operacion`: añadir link `{ key:"sgsst", to:"/sgsst", label:"SGSST", icon: HardHat, roles:["admin","director_operativo","coordinador_rrhh","supervisor"] }`.
- `src/router.tsx` → rutas hijas de app: `/sgsst` (lista) y `/sgsst/:id` (detalle) con `RoleGuard allow={["admin","director_operativo","coordinador_rrhh","supervisor"]} moduleKey="operacion" submoduleKey="sgsst"`; ruta pública `/encuesta-sgsst/:token` → `PublicSGSTSurveyAnswer`.
- `src/lib/types.ts` → tipos (`SgsstSurvey`, `SgsstSurveyQuestion`, `SgsstSurveyOption`, `SgsstSurveyRespondent`, `SgsstSurveyAnswer`), `CAN_MANAGE_SGSST = ["admin","director_operativo","coordinador_rrhh"]`, labels de enums.

## UI de administración
- **`src/pages/SGSST.tsx`** (lista) — tabla de encuestas (título, público, estado, #preguntas, #respondidos/total), botón "Nueva encuesta" → `SurveyFormDialog`; click en fila → `/sgsst/:id`; filtros por estado/público.
- **`src/components/sgsst/survey-form-dialog.tsx`** — crear/editar encuesta (título, descripción, audience, status).
- **`src/pages/SGSSTSurveyDetail.tsx`** (detalle) — `Tabs` con 3 pestañas:
  - **Preguntas** → `survey-question-editor.tsx`: lista de preguntas; cada una con texto, tipo (Select), obligatoria (Checkbox), adjunto (upload a `sgsst-attachments` con previsualización/eliminar) y editor de opciones (label + valor numérico, añadir/eliminar). Botón "Añadir pregunta". Guardado por pregunta (upsert) + eliminar.
  - **Destinatarios** → `survey-respondents-tab.tsx`: selector según `survey.audience` (empleados o clientes) con buscador, multi-select y botón "Seleccionar todos". Botón "Generar enlaces" → crea un `sgsst_survey_respondents` por seleccionado (snapshot `identifier` = `employee.document_id` / `client.nit`, `respondent_name` = nombre, `public_token` = uuid). Tabla de destinatarios: nombre, identificación, estado (pendiente/respondido), botón "Copiar enlace" (`${origin}/encuesta-sgsst/${token}`) y badge "Respondido" si `link_disabled`.
  - **Resultados** → `survey-results-tab.tsx`: tarjetas por pregunta con tabla (opción, valor, #respuestas, %), total respondidos/invitados, y botones "Exportar Excel" y "Generar PDF".
- **`src/pages/PublicSGSTSurveyAnswer.tsx`** (pública) — paso 1: título/descripción + input de identificación (label "Número de documento" si empleado, "NIT" si cliente) → "Continuar"; paso 2: preguntas con adjunto visible, `RadioGroup` (única), `Checkbox` group (múltiple), `Textarea` (abierta) → "Enviar respuestas"; estados de ya-respondido/error. Reusa `RadioGroup`, `Checkbox`, `Textarea`, `Card`.

## Reportes
- **Excel** (`src/lib/excel.ts`): añadir `exportSgsstSurveyExcel(survey, questions, optionsByQuestion, answers, respondents, company)` — hoja "Resumen" (Pregunta, Opción, Valor, Respuestas, %) y hoja "Detalle" (respondent × pregunta). Reusa `exportToExcel` o arma workbook directo con `ExcelJS`.
- **PDF** (`src/lib/pdf.ts`): añadir `generateSgsstSurveyReportPdf(...)` con `addHeader` + `autoTable` por pregunta (opción, valor, cuenta, %). Reusa helpers existentes.

## Archivos a crear/modificar
- Migración (1 script vía `supabase_migration`).
- `supabase/functions/get-public-sgsst-survey/index.ts`, `supabase/functions/submit-public-sgsst-survey/index.ts` (+ deploy).
- `src/lib/types.ts`, `src/lib/access.ts`, `src/components/layout/app-layout.tsx`, `src/router.tsx`.
- `src/pages/SGSST.tsx`, `src/pages/SGSSTSurveyDetail.tsx`, `src/pages/PublicSGSTSurveyAnswer.tsx`.
- `src/components/sgsst/survey-form-dialog.tsx`, `survey-question-editor.tsx`, `survey-respondents-tab.tsx`, `survey-results-tab.tsx`.
- `src/lib/excel.ts`, `src/lib/pdf.ts` (funciones de reporte).

## Implementation checklist
- [ ] Migración: crear enums `sgsst_audience`, `sgsst_survey_status`, `sgsst_question_type`.
- [ ] Migración: crear 5 tablas (`sgsst_surveys`, `sgsst_survey_questions`, `sgsst_survey_options`, `sgsst_survey_respondents`, `sgsst_survey_answers`) con `company_id`, trigger `set_company_id` y RLS company-scoped (select/insert/update/delete).
- [ ] Migración: crear bucket público `sgsst-attachments`.
- [ ] `src/lib/types.ts`: añadir tipos `SgsstSurvey*`, `CAN_MANAGE_SGSST`, labels de enums.
- [ ] `src/lib/access.ts`: añadir submódulo `sgsst` a `operacion`.
- [ ] `src/components/layout/app-layout.tsx`: añadir link SGSST al grupo operación.
- [ ] `src/router.tsx`: rutas `/sgsst`, `/sgsst/:id` (con RoleGuard operacion/sgsst) y pública `/encuesta-sgsst/:token`.
- [ ] Backend `get-public-sgsst-survey` (valida token+identificador, devuelve preguntas/opciones) + deploy.
- [ ] Backend `submit-public-sgsst-survey` (inserta respuestas, deshabilita enlace) + deploy.
- [ ] `src/components/sgsst/survey-form-dialog.tsx`: crear/editar encuesta (título, descripción, audiencia, estado).
- [ ] `src/pages/SGSST.tsx`: lista de encuestas + filtros + "Nueva encuesta".
- [ ] `src/components/sgsst/survey-question-editor.tsx`: preguntas (texto, tipo, obligatoria, adjunto) + opciones (label, valor).
- [ ] `src/components/sgsst/survey-respondents-tab.tsx`: selector empleado/cliente (todos/algunos), generar enlaces, copiar enlace, estado.
- [ ] `src/pages/SGSSTSurveyDetail.tsx`: detalle con Tabs (Preguntas, Destinatarios, Resultados).
- [ ] `src/pages/PublicSGSTSurveyAnswer.tsx`: gate por documento/NIT → preguntas → submit → confirmación.
- [ ] `src/lib/excel.ts`: `exportSgsstSurveyExcel` (hoja resumen + detalle).
- [ ] `src/lib/pdf.ts`: `generateSgsstSurveyReportPdf`.
- [ ] `src/components/sgsst/survey-results-tab.tsx`: conteos/% por pregunta + botones Excel/PDF.

## Verification checklist
- [ ] `pnpm exec tsc --noEmit` y `pnpm lint` sin errores.
- [ ] `pnpm run build` exitoso.
- [ ] `supabase_get_table_schema` confirma RLS habilitado y políticas presentes en las 5 tablas.
- [ ] Flujo admin: crear encuesta (audiencia empleado), añadir 2 preguntas (una múltiple con 3 opciones+valores, una abierta) con un adjunto, seleccionar 2 empleados, generar enlaces, copiar uno.
- [ ] Flujo público: abrir enlace, ingresar documento correcto → ver preguntas y adjunto; responder → confirmación; reabrir enlace → "ya respondida".
- [ ] Validación: documento/NIT incorrecto → error; enlace inexistente → 404.
- [ ] Resultados: tras responder, la pestaña Resultados muestra conteos/% y exporta Excel y PDF.
- [ ] Misma verificación con audiencia cliente (validación por NIT).
- [ ] Permisos: `supervisor` ve la lista; solo `admin`/`director_operativo`/`coordinador_rrhh` pueden crear/editar.
