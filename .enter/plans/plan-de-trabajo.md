# Módulo de Turnos y Liquidación de Nómina (Colombia)

## Contexto

Hoy el sistema tiene programación semanal recurrente (`assignments`, para facturar al cliente) y
"Plan de trabajo" (`work_plans`/`work_plan_activities`, actividades por cargo en matriz día-de-semana,
con acciones masivas ya construidas: marcar todos los días / aplicar hora a todas). Ninguno de los dos
modela un mes calendario día-a-día con turnos (Mañana/Tarde/Noche/12h/24h/Descanso/Vacaciones/etc.), y
no existe ningún motor de cálculo de nómina: `wage_rate_parameters` solo almacena porcentajes/valores
de referencia, `payroll_events` es un enum fijo sin banderas legales, y no hay festivos colombianos,
liquidación, ni desprendible.

Decisión confirmada con el usuario:
1. Se crea un módulo **nuevo "Turnos"** (matriz mensual empleado × día) que es la **fuente de horas**
   para la nómina. Plan de trabajo y Asignaciones NO se tocan funcionalmente: siguen sirviendo para
   instrucciones operativas por cargo y programación/facturación por cliente, respectivamente.
2. Las novedades de nómina (`payroll_events.type`, hoy enum fijo) se migran a una **tabla maestra
   editable `payroll_event_types`** con banderas legales (afecta salario / prestacional / seguridad
   social, automática/manual), sin perder los 7 tipos ni los registros existentes.
3. La liquidación calcula horas (ordinarias/extra/recargos/dominical/festivo) **y** seguridad social
   del empleado (salud+pensión) **y** provisión de prestaciones (cesantías, intereses, prima,
   vacaciones), con todos los porcentajes/umbrales como parámetros editables por vigencia (año) —
   nunca "quemados" en código.

**Simplificación explícita (documentada, no oculta):** el umbral de horas ordinarias/día que dispara
"hora extra" es un parámetro editable por vigencia (no fijo en 8h), aplicado por día calendario (no
por promedio semanal móvil), lo cual cubre correctamente los patrones de turno 8h/12h/24h típicos de
vigilancia/aseo/mantenimiento. Incapacidades se tratan con las banderas de `payroll_event_types`
(afecta o no salario) sin modelar el escalonado EPS día 1-2/3-90; queda como parámetro editable
(`incapacidad_pct_empleador`) para que el usuario ajuste el % pagado por la empresa.

## Modelo de datos (nuevas migraciones)

Todas las tablas nuevas siguen el patrón existente: `company_id` con default
`get_current_company_id(auth.uid())`, RLS por compañía, `trg_set_company_id`, `trg_audit_log`, y se
agregan a `AUDIT_TABLE_LABELS`.

**1. Festivos / fechas especiales colombianas**
- Nuevo util puro `src/lib/colombian-holidays.ts`: `getColombianHolidays(year: number)` calcula los
  18 festivos oficiales (fijos + trasladados a lunes por Ley Emiliani), sin tabla en BD — un año
  bisiesto lo resuelve `Date` nativo de JS, no requiere lógica especial.
- Tabla maestra `special_dates` (company_id, date, name, status) para fechas propias de la empresa
  (no oficiales) editable vía panel similar a `MasterCatalogPanel` pero con campo fecha
  (`special-dates-panel.tsx` nuevo, reutilizando `ImportExcelDialog`).

**2. Parámetros por vigencia**
- `alter table wage_rate_parameters add column vigencia_year int not null default extract(year from now())`,
  cambiar unique constraint a `(company_id, code, vigencia_year)`. `WageRatePanel` gana selector de
  año (vigencia) y filtra/crea por año; se preservan filas existentes con el año actual.
- Nuevos códigos sembrados (unit `percent`/`cop`/`hora`): `jornada_maxima_diaria` (horas antes de
  extra), `salud_empleado` (4%), `pension_empleado` (4%), `cesantias` (8.33%), `intereses_cesantias`
  (1%), `prima` (8.33%), `vacaciones_prov` (4.17%), `incapacidad_pct_empleador` (66.67%).
- Nueva tabla `payroll_period_settings` (company_id, vigencia_year, day_start_time, day_end_time,
  night_start_time, night_end_time, unique(company_id, vigencia_year)) — jornada diurna/nocturna
  editable por vigencia, a nivel de empresa. Panel nuevo `payroll-period-settings-panel.tsx`.

**3. Tipos de novedad parametrizables**
- Tabla `payroll_event_types` (id, company_id, code, name, affects_salary bool, affects_prestacional
  bool, affects_ss bool, is_manual bool default true, status). Seed: migrar los 7 valores del enum
  actual (`ausencia_injustificada`, `incapacidad`, `permiso_remunerado`, `permiso_no_remunerado`,
  `vacaciones`, `tardanza`, `horas_extra`) + agregar `suspension`, `bonificacion`, `comision`,
  `embargo`, `prestamo`, `descuento`, `ajuste_nomina`.
- `payroll_events`: agregar `event_type_id uuid references payroll_event_types(id)`, backfill desde
  el enum textual existente por `code`, luego quitar el uso del enum en frontend (columna enum se dejar
  nullable/deprecated en BD para no romper histórico; frontend solo usa `event_type_id`).
- `Payroll.tsx` y `payroll-event-form-dialog.tsx`: cambian de `PAYROLL_TYPE_LABELS` estático a cargar
  `payroll_event_types` desde BD (mismo patrón que `WageRatePanel`).
- Nuevo panel maestro `payroll-event-types-panel.tsx` (tabla con checkboxes de banderas).

**4. Turnos (matriz mensual)**
- Tabla `shift_types` (id, company_id, code, name, color, start_time, end_time, counts_as_work bool,
  status). Seed: Mañana, Tarde, Noche, Turno 12h, Turno 24h, Descanso, Vacaciones, Incapacidad,
  Ausencia. Panel maestro `shift-types-panel.tsx`.
- Tabla `monthly_shift_schedules` (id, company_id, employee_id, year int, month int, status
  `borrador`/`aprobado`, created_by, approved_by, approved_at, unique(company_id, employee_id, year,
  month)).
- Tabla `monthly_shift_entries` (id, schedule_id, day date, shift_type_id, notes,
  unique(schedule_id, day)) — una fila por día, evita traslapes por construcción (un solo turno/día).
- Tabla `shift_schedule_templates` (id, company_id, name, description) +
  `shift_schedule_template_entries` (template_id, day_of_week text, shift_type_id) — patrón semanal
  reutilizable, "estampable" sobre cualquier mes.

**5. Liquidación**
- Tabla `payroll_runs` (id, company_id, year, month, status `borrador`/`liquidada`, created_by,
  created_at, closed_at, unique(company_id, year, month)).
- Tabla `payroll_run_lines` (id, run_id, employee_id, base_salary, transport_allowance,
  ordinary_hours, ordinary_pay, extra_diurna_hours/pay, extra_nocturna_hours/pay,
  recargo_nocturno_hours/pay, dominical_festivo_hours/pay, extra_dominical_diurna_hours/pay,
  extra_dominical_nocturna_hours/pay, novedades_bonuses, novedades_deductions, health_deduction,
  pension_deduction, cesantias_prov, intereses_cesantias_prov, prima_prov, vacaciones_prov,
  gross_total, net_total, detail jsonb, created_at). `detail` guarda el arreglo día a día
  (fecha, turno, horas diurnas/nocturnas, % recargo, valor) para la trazabilidad al clic.

## Motor de cálculo (nuevo `src/lib/payroll-engine.ts`)

Módulo TS puro (sin llamadas a BD) que recibe: turnos del mes del empleado, festivos, eventos
aprobados del mes, parámetros de vigencia (jornada, %s), salario base/auxilio del empleado; y
devuelve las líneas de `payroll_run_lines` + el `detail` día a día.
- `computeDaySplit(shift, periodSettings)`: separa horas diurnas/nocturnas de un turno (incluye
  turnos que cruzan medianoche).
- `classifyDay(date, hours, isHoliday, isSunday, thresholdHours)`: clasifica en ordinaria diurna,
  recargo nocturno, extra diurna, extra nocturna, dominical/festivo (diurna/nocturna), extra
  dominical/festiva (diurna/nocturna), aplicando los `wage_rate_parameters` vigentes del año.
- `applyPayrollEvent(day, event, eventType)`: si el día está cubierto por un evento aprobado, aplica
  sus banderas en vez del turno (incluye `incapacidad_pct_empleador` para incapacidad).
- `buildPayrollRunLine(...)`: agrega salud/pensión (4%+4% configurable) y provisión de prestaciones,
  arma `gross_total`/`net_total` y el `detail` trazable.
- Se invoca desde la página de Liquidación (orquestación de carga de datos + `supabase_insert`/
  `supabase_migration` vía llamadas normales de cliente, no backend function, igual que el resto del
  proyecto).

## Páginas y componentes nuevos

- **`src/pages/ShiftSchedule.tsx`** (ruta `/nomina/turnos`, dentro del grupo Nómina): matriz
  empleados × días del mes seleccionado. Filtros: sede/cliente (a través de `assignments.client_id`
  o `area_id`), cargo, empleado, buscador. Encabezado con mes/año y navegación. Colores por celda:
  domingo (rojo suave), festivo (naranja), turno nocturno (azul), descanso (gris), vacaciones
  (verde), incapacidad (amarillo) — usando `getColombianHolidays` + `shift_types.color`.
  - Click en celda: popover para elegir `shift_type` (reutiliza patrón de `MonthCalendar`/Popover).
  - Barra de acciones masivas (extiende el patrón de `BulkActionsBar` de
    `activity-schedule-matrix.tsx`): copiar semana, copiar mes completo a mes siguiente, aplicar
    plantilla guardada, marcar celdas seleccionadas.
  - Totales de horas por empleado (fila) y por semana (columna agrupada).
  - Botón "Imprimir programación calendarizada" → nueva función `generateMonthlyShiftSchedulePdf` en
    `src/lib/pdf.ts` (rejilla mensual tipo calendario, reutilizando `resolveColors`/`addHeader`/
    `addFooter`/`ensureSpace`), sin afectar `drawWeeklyScheduleGrid` existente (usado por Plan de
    trabajo).
  - Kebab por fila (`DropdownMenu`, mismo patrón que `WorkPlans.tsx`/`Assignments.tsx`): Ver/Editar
    mes, Reutilizar en mes siguiente, Guardar como plantilla, Imprimir, Eliminar programación del mes.
- **`src/pages/PayrollRuns.tsx`** (ruta `/nomina/liquidacion`): selector año/mes, botón "Liquidar"
  (ejecuta el motor y hace upsert de `payroll_runs`/`payroll_run_lines`, idempotente igual que
  "Generar programación en nómina" de `work-plan-editor-dialog.tsx`), tabla de resultados por
  empleado con columnas por concepto, badge de estado borrador/liquidada.
  - Click en un valor de la fila abre `PayrollTraceDialog` (nuevo) mostrando el `detail` jsonb en una
    tabla (Fecha, Turno, Horas diurnas, Horas nocturnas, Recargo %, Valor).
  - Botón "Desprendible" por empleado → nueva `generatePayslipPdf`.
  - Botón "Resumen de nómina" (mes completo) → nueva `generatePayrollRunSummaryPdf`.
  - Exportar Excel del run → nueva `exportPayrollRunExcel` en `src/lib/excel.ts` (o `excel-import.ts`
    si allí viven utilidades de exportación; se usa el patrón existente de `ExcelJS`).

## Tablas maestras (dentro de `MasterData.tsx`)

Se agrega un nuevo tab de primer nivel **"Nómina"** (antes de "Mi empresa"), con sub-tabs:
- Tarifas (panel `WageRatePanel` existente, ampliado con selector de vigencia/año).
- Jornadas (nuevo `payroll-period-settings-panel.tsx`).
- Tipos de novedad (nuevo `payroll-event-types-panel.tsx`).
- Tipos de turno (nuevo `shift-types-panel.tsx`).
- Plantillas de turno (nuevo `shift-schedule-templates-panel.tsx`).
- Días especiales (nuevo `special-dates-panel.tsx`).

`Tarifas` se retira del tab raíz actual y pasa a vivir dentro de "Nómina" (mejora de organización
pedida implícitamente al agrupar todo lo de nómina).

## Navegación y rutas

En `src/components/layout/app-layout.tsx`, grupo "Nómina" pasa a:
`Turnos` (`/nomina/turnos`, ícono `CalendarRange`) → `Programación` (`/programacion`, existente) →
`Novedades` (`/novedades`, existente) → `Liquidación` (`/nomina/liquidacion`, ícono `Calculator`).
En `src/router.tsx` se agregan las dos rutas nuevas con `moduleKey="nomina"` y roles
`CAN_MANAGE_ASSIGNMENTS`-equivalentes para Turnos y un nuevo `CAN_MANAGE_PAYROLL_RUNS = ["admin",
"coordinador_rrhh"]` para Liquidación.

## Reportes (`src/pages/Reports.tsx`)

Nuevas descargas dentro de la sección Nómina (nueva subsección en la página, junto a Personal/
Negocios): "Programación mensual por empleado" (Excel), "Horas trabajadas y extra" (Excel),
"Dominicales y festivos" (Excel), "Resumen de nómina" (PDF, `generatePayrollRunSummaryPdf`),
"Desprendibles del mes" (PDF batch, nueva `generateAllPayslipsPdf`). Reutiliza el patrón de botones y
`downloadExcelTemplate`/`ExcelJS` ya usado por los demás reportes de esa página.

## Roles y auditoría

- Nuevo `CAN_MANAGE_PAYROLL_RUNS: AppRole[] = ["admin", "coordinador_rrhh"]` en `src/lib/types.ts`.
- Turnos usa `CAN_MANAGE_ASSIGNMENTS` (admin, director_operativo, supervisor) para edición, todos los
  roles de nómina para lectura (mismo patrón de `Assignments.tsx`).
- `AUDIT_TABLE_LABELS` gana entradas para `special_dates`, `payroll_event_types`, `shift_types`,
  `monthly_shift_schedules`, `shift_schedule_templates`, `payroll_runs` (módulo "Nómina").
- Todas las tablas nuevas llevan `trg_audit_log` igual que el resto del esquema.

## Implementation checklist
- [passed] Migración: `special_dates` (tabla + RLS + auditoría) y `src/lib/colombian-holidays.ts`.
- [passed] Migración: `wage_rate_parameters.vigencia_year` + nuevos códigos sembrados + `WageRatePanel`
      con selector de año.
- [passed] Migración: `payroll_period_settings` (tabla + RLS + auditoría) + panel de jornadas.
- [passed] Migración: `payroll_event_types` (tabla + seed 7+7 tipos) + `payroll_events.event_type_id` +
      backfill + panel maestro.
- [passed] Actualizar `Payroll.tsx` y `payroll-event-form-dialog.tsx` para usar `payroll_event_types`
      dinámico en vez de `PAYROLL_TYPE_LABELS`.
- [passed] Migración: `shift_types` (tabla + seed) + panel maestro.
- [passed] Migración: `monthly_shift_schedules` + `monthly_shift_entries` (tablas + RLS + auditoría).
- [passed] Migración: `shift_schedule_templates` + `shift_schedule_template_entries`.
- [passed] Componente `src/pages/ShiftSchedule.tsx`: matriz mensual, colores festivo/domingo/turno,
      edición por celda, totales por empleado/semana.
- [passed] Acciones masivas en Turnos: copiar semana, copiar mes a mes siguiente, aplicar plantilla,
      guardar como plantilla.
- [passed] `generateMonthlyShiftSchedulePdf` en `src/lib/pdf.ts` (rejilla mensual calendarizada).
- [passed] Kebab CRUD por fila en `ShiftSchedule.tsx` (ver/editar, reutilizar, plantilla, imprimir,
      eliminar).
- [passed] `src/lib/payroll-engine.ts`: `computeDaySplit`, `classifyDay`, `applyPayrollEvent`,
      `buildPayrollRunLine`.
- [passed] Migración: `payroll_runs` + `payroll_run_lines` (tablas + RLS + auditoría).
- [passed] `src/pages/PayrollRuns.tsx`: liquidar (idempotente), tabla de resultados, `PayrollTraceDialog`.
- [passed] `generatePayslipPdf` y `generatePayrollRunSummaryPdf` en `src/lib/pdf.ts`.
- [passed] `exportPayrollRunExcel` (Excel del run) reutilizando `ExcelJS`.
- [passed] Nuevo tab "Nómina" en `MasterData.tsx` agrupando Tarifas/Jornadas/Tipos de novedad/Tipos de
      turno/Plantillas de turno/Días especiales; retirar "Tarifas" del tab raíz.
- [passed] Nav: agregar "Turnos" y "Liquidación" al grupo Nómina en `app-layout.tsx`; rutas en
      `router.tsx` con `moduleKey="nomina"`.
- [passed] `CAN_MANAGE_PAYROLL_RUNS` en `src/lib/types.ts` + entradas nuevas en `AUDIT_TABLE_LABELS`.
- [passed] Reportes: 5 nuevas descargas de nómina en `Reports.tsx`.

## Verification checklist
- [manual-required] Crear turnos para 3+ empleados en un mes, confirmar coloreado correcto de domingos y festivos
      (incluye un festivo trasladado por Ley Emiliani) sin tocar el pie de página del PDF.
- [manual-required] Copiar una semana y copiar el mes completo a mes siguiente; confirmar que no se generan
      duplicados ni traslapes (un solo turno por día por construcción de `monthly_shift_entries`).
- [manual-required] Guardar una plantilla y aplicarla a un mes distinto; confirmar que respeta los días de semana.
- [manual-required] Registrar una novedad (ej. incapacidad) desde `Payroll.tsx` usando un tipo de
      `payroll_event_types`; confirmar que sigue apareciendo con badge de estado y aprobación.
- [manual-required] Editar `wage_rate_parameters` para el año en curso (ej. subir `hora_extra_diurna`) y confirmar
      que la liquidación de ese mes usa el valor de esa vigencia, no uno anterior.
- [manual-required] Liquidar un mes con turnos + un festivo + una incapacidad aprobada; abrir el detalle de un
      empleado y confirmar que el desglose día a día coincide con horas/():% mostrados.
- [manual-required] Volver a liquidar el mismo mes (reliquidar) y confirmar que no duplica líneas (upsert
      idempotente sobre `payroll_runs`/`payroll_run_lines`).
- [manual-required] Descargar desprendible PDF y resumen de nómina; confirmar encabezado/pie de página de la
      empresa correctos.
- [manual-required] Confirmar que Plan de trabajo y Asignaciones siguen funcionando sin cambios de comportamiento.
- [manual-required] Revisar `pnpm lint` y build sin errores tras todos los cambios.
