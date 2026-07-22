# Módulo "Fidelización" (dentro de Negocios)

## Resumen
Nuevo submódulo **Fidelización** en el grupo **Negocios**, con:
1. Plan de atención/seguimiento (cuidado del cliente) con trazabilidad y cronología.
2. Tabla maestra **Tipo de fidelización** (conceptos + días de ejecución + configuración de encuesta).
3. Reutilización del banco de preguntas existente (`interview_questions`), extendido con:
   - Tabla maestra nueva **Tipo de entrevista** (clasifica si el banco de preguntas es para "empleado", "cliente", etc.)
   - Campo **Tipo de pregunta** en `interview_questions` (opción única con puntaje / abierta).
4. Encuesta pública de percepción del cliente vía enlace con token (mismo patrón que la firma pública de cotizaciones).
5. Gráfico de análisis de percepción de clientes + reportes Excel (seguimiento y percepción, agrupados por cliente/pregunta/calificación/fecha).
6. Recordatorios de vencimiento en el Panel principal (Dashboard).

No se modifica el flujo actual de entrevistas de selección de personal (candidatos); solo se extiende su banco de preguntas para poder reutilizarlo, quedando 100% retrocompatible.

---

## 1. Base de datos (nueva migración)

### 1.1 Extensión del banco de preguntas (retrocompatible)
```sql
-- Tipo de entrevista/encuesta (clasifica el banco de preguntas)
create table public.interview_types (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  name text not null,                 -- ej. "Entrevista de selección de personal", "Encuesta de percepción del cliente"
  applies_to text not null check (applies_to in ('empleado','cliente','otro')),
  status public.employee_status not null default 'activo',
  created_at timestamptz not null default now()
);
-- RLS: select por compañía; write admin/director_operativo/coordinador_rrhh (igual patrón que contract_types)

alter table public.interview_questions
  add column interview_type_id uuid references public.interview_types(id) on delete set null,
  add column question_type text not null default 'opcion_unica' check (question_type in ('opcion_unica','abierta'));

alter table public.interview_answers
  alter column option_id drop not null,
  add column answer_text text,
  add constraint interview_answers_option_or_text check (option_id is not null or answer_text is not null);

-- Seed: crear "Entrevista de selección de personal" (empleado) y "Encuesta de percepción del servicio" (cliente) por compañía,
-- y backfillear interview_type_id de las preguntas existentes hacia el tipo "empleado".
```
- `question_type = 'opcion_unica'` mantiene el comportamiento actual (opciones con puntaje, gráfico de barras).
- `question_type = 'abierta'` no requiere opciones; se responde con texto libre (`answer_text`).
- El motor de puntaje (`recalculate_interview_score`) no se toca; sigue sumando solo respuestas con `option_id`.

### 1.2 Tabla maestra "Tipo de fidelización"
```sql
create table public.loyalty_types (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  name text not null,                        -- ej. "Llamada de bienvenida", "Visita de cortesía trimestral"
  description text,
  execution_days integer not null default 0, -- plazo (días) para ejecutar la acción desde que se crea el plan
  send_survey boolean not null default true,
  survey_days_after integer,                 -- días desde el inicio del plan para enviar la encuesta
  interview_type_id uuid references public.interview_types(id) on delete set null, -- banco de preguntas a usar (tipo "cliente")
  status public.employee_status not null default 'activo',
  created_at timestamptz not null default now()
);
-- RLS: select por compañía; write admin/director_operativo/coordinador_rrhh
```

### 1.3 Plan de atención/seguimiento + cronología
```sql
create table public.client_loyalty_plans (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  loyalty_type_id uuid not null references public.loyalty_types(id) on delete restrict,
  assigned_to uuid references public.profiles(id) on delete set null,
  start_date date not null default current_date,
  due_date date not null,                    -- calculado: start_date + execution_days
  status text not null default 'pendiente' check (status in ('pendiente','en_progreso','completado')),
  completed_at timestamptz,
  notes text,
  survey_token uuid not null unique default gen_random_uuid(),
  survey_link_disabled boolean not null default false,
  survey_sent_at timestamptz,
  survey_completed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.client_loyalty_events (
  id uuid primary key default gen_random_uuid(),
  loyalty_plan_id uuid not null references public.client_loyalty_plans(id) on delete cascade,
  event_type text not null check (event_type in ('nota','llamada','visita','cambio_estado','encuesta_enviada','encuesta_respondida')),
  description text not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
```
- `status = 'vencido'` **no se almacena**: se calcula en pantalla comparando `due_date` con la fecha actual (igual patrón que "Vencimientos de dotación" en Reports.tsx), evitando depender de tareas programadas (pg_cron).
- Cada cambio relevante (creación, cambio de estado, nota manual, envío de encuesta, respuesta recibida) inserta una fila en `client_loyalty_events`, dando la trazabilidad/cronología solicitada.

### 1.4 Respuestas de la encuesta de percepción
```sql
create table public.client_survey_responses (
  id uuid primary key default gen_random_uuid(),
  loyalty_plan_id uuid not null references public.client_loyalty_plans(id) on delete cascade,
  question_id uuid not null references public.interview_questions(id) on delete cascade,
  option_id uuid references public.interview_question_options(id) on delete set null,
  answer_text text,
  score numeric,                              -- copiado del puntaje de la opción al momento de responder (para reportes estables)
  created_at timestamptz not null default now(),
  unique (loyalty_plan_id, question_id)
);
```

### 1.5 RLS (resumen)
- `interview_types`, `loyalty_types`: select por compañía; escritura `admin`/`director_operativo`/`coordinador_rrhh`.
- `client_loyalty_plans`: select para todo el staff (`is_staff`); insert/update `admin`/`director_operativo`/`coordinador_rrhh`.
- `client_loyalty_events`: select para todo el staff; insert además permitido a `supervisor` (registra visitas/llamadas en campo); update/delete solo roles de gestión.
- `client_survey_responses`: select para el staff; sin policy de insert directa (se escribe solo desde la Edge Function con `service_role`, igual que `sign-public-quote`).

No se requiere nuevo bucket de storage (la encuesta es solo texto/opciones, sin fotos).

---

## 2. Backend (Edge Functions, patrón igual a cotizaciones)

1. **`get-public-survey`**: recibe `{ token }`, busca el plan por `survey_token` (con `service_role`), valida `survey_link_disabled`, y retorna: datos básicos del cliente, nombre de la empresa, y las preguntas activas del `interview_type_id` configurado en el `loyalty_type` del plan (con sus opciones si aplica).
2. **`submit-public-survey`**: recibe `{ token, answers: [{question_id, option_id?, answer_text?}] }`, inserta en `client_survey_responses` (copiando `score` desde la opción), marca `survey_completed_at`, `survey_link_disabled = true` y agrega evento `encuesta_respondida` a `client_loyalty_events`.
3. **`send-loyalty-survey-email`**: recibe `{ loyalty_plan_id }`, valida auth de usuario staff, arma el enlace `${origin}/encuesta/:token`, envía correo vía Resend (mismo patrón que `send-contract-copy-email`) al `contact_email` del cliente, marca `survey_sent_at` y agrega evento `encuesta_enviada`.

---

## 3. Frontend

### 3.1 Tablas maestras (`src/pages/MasterData.tsx`)
Nueva pestaña **"Fidelización"** con sub-tabs:
- **Tipo de entrevista** (`InterviewTypesPanel` nuevo, similar a `ContractTypesPanel`: nombre + `applies_to` + estado).
- **Preguntas de entrevista** (se reutiliza/extiende `InterviewQuestionsPanel`: se agrega selector de "Tipo de entrevista" y "Tipo de pregunta" [opción única / abierta]; si es abierta se ocultan las opciones/puntaje).
- **Tipos de fidelización** (`LoyaltyTypesPanel` nuevo: nombre, descripción, días de ejecución, checkbox "enviar encuesta" + días para enviarla, selector de tipo de entrevista a usar, estado).

### 3.2 Navegación
- `src/components/layout/app-layout.tsx`: nuevo link **"Fidelización"** (icono `HeartHandshake`) dentro del grupo `negocios`, roles `["admin","director_operativo","coordinador_rrhh","supervisor"]`.
- `src/router.tsx`: rutas `/fidelizacion` (lista), `/fidelizacion/:id` (detalle) protegidas con `RoleGuard moduleKey="negocios"`; ruta pública `/encuesta/:token` (sin layout, como `/cotizacion/:token`).

### 3.3 Páginas nuevas
- **`src/pages/Loyalty.tsx`**: listado de planes de fidelización (tabla: cliente, tipo de fidelización, fecha inicio, vencimiento con badge Vencido/Por vencer/Al día, estado, encuesta). Botón "Nuevo plan de seguimiento" abre `LoyaltyPlanFormDialog` (selecciona cliente + tipo de fidelización + responsable + fecha inicio; calcula `due_date` automáticamente).
- **`src/pages/LoyaltyPlanDetail.tsx`**:
  - Encabezado con cliente, tipo, estado, vencimiento.
  - **Cronología**: timeline vertical con los `client_loyalty_events` (ordenados por fecha), formulario para agregar nota/llamada/visita manual y botón "Marcar como completado" (agrega evento `cambio_estado`).
  - **Encuesta de percepción**: botón "Enviar encuesta" (llama `send-loyalty-survey-email`) o "Copiar enlace"; una vez respondida, muestra las respuestas y un gráfico de barras (Recharts, mismo patrón que `InterviewDetail.tsx`) con el puntaje por pregunta.
- **`src/pages/PublicSurveyAnswer.tsx`**: página pública (sin autenticación) que carga con `get-public-survey`, renderiza cada pregunta (radio con puntaje si es opción única, textarea si es abierta) y un botón "Enviar respuestas" que llama `submit-public-survey`.

### 3.4 Dashboard (`src/pages/Dashboard.tsx`)
Nueva tarjeta **"Fidelización — seguimiento"** (solo para roles staff) con conteos: Vencidos, Por vencer (7 días), Encuestas pendientes de respuesta; lista compacta de los próximos/vencidos con enlace a `/fidelizacion`.

### 3.5 Reportes (`src/pages/Reports.tsx`)
Nueva sección **"Fidelización"**:
- Gráfico de barras: calificación promedio por pregunta (percepción general).
- Tabla: calificación promedio por cliente (para detectar clientes insatisfechos).
- Botón Excel **"Seguimiento de cuidado al cliente"**: una fila por plan (cliente, tipo, fecha inicio, vencimiento, estado, responsable, última actividad).
- Botón Excel **"Percepción de clientes"**: una fila por respuesta — cliente, pregunta, calificación/respuesta, fecha de respuesta (ordenado por cliente y pregunta, tal como se pidió).

### 3.6 Tipos y constantes (`src/lib/types.ts`)
Se agregan: `InterviewType`, `LoyaltyType`, `ClientLoyaltyPlan`, `ClientLoyaltyEvent`, `ClientSurveyResponse`, labels de estado, y constantes de roles `CAN_MANAGE_LOYALTY`, `CAN_MANAGE_LOYALTY_TYPES`, `CAN_MANAGE_INTERVIEW_TYPES`.

---

## Archivos que se crean
- `supabase/migrations/migration_<timestamp>` (todo el esquema anterior en un solo script)
- `supabase/functions/get-public-survey/index.ts`
- `supabase/functions/submit-public-survey/index.ts`
- `supabase/functions/send-loyalty-survey-email/index.ts`
- `src/pages/Loyalty.tsx`
- `src/pages/LoyaltyPlanDetail.tsx`
- `src/pages/PublicSurveyAnswer.tsx`
- `src/components/loyalty/loyalty-plan-form-dialog.tsx`
- `src/components/loyalty/loyalty-timeline.tsx`
- `src/components/master-data/interview-types-panel.tsx`
- `src/components/master-data/loyalty-types-panel.tsx`

## Archivos que se modifican
- `src/router.tsx`, `src/components/layout/app-layout.tsx`, `src/pages/MasterData.tsx`, `src/pages/Dashboard.tsx`, `src/pages/Reports.tsx`, `src/lib/types.ts`, `src/components/master-data/interview-questions-panel.tsx` (agregar tipo de entrevista/pregunta), `src/pages/ClientRecord.tsx` (opcional: pestaña "Fidelización" con los planes del cliente).
