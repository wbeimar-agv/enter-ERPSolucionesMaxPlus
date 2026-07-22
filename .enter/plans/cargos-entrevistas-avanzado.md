# Plan: Tabla maestra de Cargos + campos ampliados en Entrevistas + PDF individual/agrupado + Excel

## Alcance y decisiones confirmadas
- **Cargos**: nuevo catálogo configurable independiente (tabla `job_positions`), NO reemplaza la "Especialidad" existente (que sigue igual en Asignaciones/Contratos). Se usa como campo adicional en **Empleados** y en **Entrevistas** (reemplaza el campo de texto libre "Cargo aspirado" por un selector del catálogo).
- **Experiencia**: campo numérico (años de experiencia) en Entrevistas.
- **Educación**: listbox con Ninguno, Bachiller, Técnico, Tecnólogo, Profesional, Especialista, Magíster, Doctorado.
- **Aspiración salarial**: campo numérico (COP) en Entrevistas.
- **Residencia**: Departamento → Ciudad → Barrio (cascada, igual patrón que `client-form-dialog.tsx`), usando las tablas maestras de Ubicación ya existentes.
- **PDF individual**: ya existe (`generateInterviewReportPdf`) — se amplía la sección de "Datos del candidato" con los nuevos campos.
- **PDF agrupado**: nuevo botón "Imprimir PDF general" en la lista de Entrevistas, genera un PDF combinado con todas las entrevistas (o las filtradas visibles), una sección/página por entrevista, mismo patrón que `generateEmployeeRecordsBatchPdf`.
- **Excel**: se amplía el Excel ya existente en `Interviews.tsx` con las nuevas columnas (cargo del catálogo, experiencia, educación, aspiración salarial, departamento/ciudad/barrio).

## 1. Base de datos
**Nueva tabla `job_positions`** (catálogo de cargos, mismo patrón que `client_business_types`):
```sql
create table public.job_positions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default get_current_company_id(auth.uid()) references companies(id) on delete cascade,
  name text not null,
  status employee_status not null default 'activo',
  created_at timestamptz not null default now(),
  unique (company_id, name)
);
```
RLS: lectura por `company_id`; escritura `admin`/`coordinador_rrhh` (mismo patrón que `CAN_MANAGE_MASTER_DATA`).

**`employees`**: agregar `job_position_id uuid null references job_positions(id) on delete set null`.

**`interviews`**: agregar:
- `job_position_id uuid null references job_positions(id) on delete set null` (sustituye el uso del texto libre `position_applied` como cargo aspirado; `position_applied` se mantiene tal cual por compatibilidad pero el formulario usará el nuevo selector).
- `experience_years numeric null`
- `education_level text null` (enum de aplicación, no de Postgres, para simplicidad — se valida en frontend con un union type)
- `salary_expectation numeric null`
- `residence_department_id uuid null references departments(id) on delete set null`
- `residence_city_id uuid null references cities(id) on delete set null`
- `residence_neighborhood_id uuid null references neighborhoods(id) on delete set null`

## 2. Frontend — tipos y catálogo
**`src/lib/types.ts`**: agregar `JobPosition = Tables<"job_positions">`, `EducationLevel` union type + `EDUCATION_LEVEL_LABELS` (Ninguno/Bachiller/Técnico/Tecnólogo/Profesional/Especialista/Magíster/Doctorado), actualizar `Interview`/`Employee` (ya vendrán con las nuevas columnas vía tipos regenerados), `CAN_MANAGE_JOB_POSITIONS`.

**`src/components/master-data/master-catalog-panel.tsx`**: agregar `"job_positions"` al union `CatalogTable`.

**`src/pages/MasterData.tsx`**: nueva pestaña "Cargos" (dentro de una sección general o junto a "Clientes"), usando `<MasterCatalogPanel table="job_positions" .../>`.

## 3. Frontend — Empleados
**`src/components/employees/employee-form-dialog.tsx`**: agrega selector "Cargo" (opcional, catálogo `job_positions`) junto a "Especialidad", sin quitar el campo existente. Actualiza el payload de insert/update.

## 4. Frontend — Entrevistas
**`src/components/interviews/interview-form-dialog.tsx`**:
- Reemplaza el input de texto "Cargo aspirado" por un `<Select>` poblado desde `job_positions` (guarda en `job_position_id`; se sigue guardando el nombre en `position_applied` como snapshot de texto para no romper reportes existentes que ya lo usan).
- Agrega: "Años de experiencia" (number input), "Nivel educativo" (Select con las 8 opciones), "Aspiración salarial" (number input, formato COP), y cascada "Departamento/Ciudad/Barrio de residencia" (mismo patrón que `client-form-dialog.tsx`: 3 selects encadenados, reseteo de hijos al cambiar el padre).

## 5. Frontend — PDF
**`src/lib/pdf.ts`**:
- `generateInterviewReportPdf`: se amplía el `InterviewReportInput` para recibir mapas de apoyo (`jobPositionsMap`, `departmentsMap`, `citiesMap`, `neighborhoodsMap`) y agrega filas a la matriz "Datos del candidato": Cargo aspirado, Experiencia, Nivel educativo, Aspiración salarial, Residencia (Departamento, Ciudad, Barrio).
- Nueva función `generateInterviewsBatchPdf(inputs: InterviewReportInput[])`: mismo patrón que `generateEmployeeRecordsBatchPdf` — refactoriza el cuerpo de `generateInterviewReportPdf` en una función interna `drawInterviewReportSection` reutilizable, y genera un PDF con una sección por entrevista (salto de página entre cada una).

## 6. Frontend — página Interviews (lista)
**`src/pages/Interviews.tsx`**:
- Carga adicional de `job_positions`, `departments`, `cities`, `neighborhoods` para construir los mapas usados tanto en el Excel como en el PDF agrupado.
- Nuevo botón "Imprimir PDF general" (ícono Printer) junto a "Exportar Excel", deshabilitado si no hay entrevistas; para generarlo, por cada entrevista visible (filtrada) hace fetch de sus preguntas/opciones/respuestas (igual que hace `InterviewDetail.tsx`) y llama `generateInterviewsBatchPdf`.
- Excel: agrega columnas `cargo` (nombre del `job_position`), `experiencia_anios`, `nivel_educativo`, `aspiracion_salarial`, `departamento`, `ciudad`, `barrio`.

## Archivos a crear/modificar
- Migración SQL: tabla `job_positions` + RLS; columnas nuevas en `employees` e `interviews`.
- `src/lib/types.ts` — nuevos tipos/labels.
- `src/components/master-data/master-catalog-panel.tsx` — nueva entrada en `CatalogTable`.
- `src/pages/MasterData.tsx` — nueva pestaña "Cargos".
- `src/components/employees/employee-form-dialog.tsx` — selector de Cargo.
- `src/components/interviews/interview-form-dialog.tsx` — selector de Cargo + Experiencia + Educación + Aspiración salarial + cascada de residencia.
- `src/lib/pdf.ts` — ampliar `generateInterviewReportPdf` + nueva `generateInterviewsBatchPdf`.
- `src/pages/Interviews.tsx` — botón PDF general + columnas Excel ampliadas.

## Verificación
- Crear un Cargo nuevo en Tablas maestras → Cargos y asignarlo a un empleado al crearlo/editarlo.
- Crear una entrevista completa con Cargo, Experiencia, Educación, Aspiración salarial y Residencia (Departamento→Ciudad→Barrio en cascada) y confirmar que se guarda correctamente.
- Descargar el PDF individual de esa entrevista y confirmar que aparecen los nuevos campos.
- Desde la lista de Entrevistas, generar el PDF general y confirmar que incluye todas las entrevistas, una por sección/página.
- Exportar a Excel y confirmar que las nuevas columnas aparecen con los datos correctos.
