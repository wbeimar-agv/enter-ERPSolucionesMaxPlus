# Nómina: liquidación por quincena + reportes individuales y consolidado mensual

## Contexto

La liquidación de nómina hoy es **mensual**: una sola corrida por mes (`payroll_runs` con `unique(company_id, year, month)`) que procesa los 31 días del mes. El usuario necesita liquidar **por quincena** (1–15 y 16–fin de mes), cada una de forma individual, con sus propios reportes, y un **reporte consolidado** que sume las dos quincenas para validar la liquidación total del mes.

El motor (`src/lib/payroll-engine.ts`) ya itera día por día (`eachDayOfMonth`) y lee turnos/novedades por fecha exacta, así que acotarlo a un rango de días es directo. El escollo principal es el `unique(company_id, year, month)` de `payroll_runs` (impide dos corridas por mes) y los montos fijos mensuales (auxilio de transporte y bonos no salariales) que hoy se pagan completos y, sin prorrateo, duplicarían el consolidado.

Acordado con el usuario:
- Mantener las **tres opciones**: Primera quincena, Segunda quincena y Mes completo.
- Los montos fijos mensuales se **prorratean 50/50** entre las dos quincenas (cada quincena paga la mitad; el consolidado = mes completo). Las horas/recargos/extras y novedades ya son por día, así que al acotar el rango suman correctamente.

## Enfoque

### 1. Base de datos (migración, vía `supabase_migration`)
- `alter table public.payroll_runs add column pay_period text not null default 'mensual' check (pay_period in ('mensual','primera','segunda'));` (las corridas existentes quedan como `'mensual'` por el default).
- `drop constraint payroll_runs_company_id_year_month_key` y crear `unique (company_id, year, month, pay_period)` → permite hasta 3 corridas por mes (mensual, primera, segunda).
- RLS sin cambios (es por `company_id`; la columna nueva no altera las políticas).

### 2. Motor — `src/lib/payroll-engine.ts`
- `eachDayOfMonth(year, month, startDay = 1, endDay?)`: `endDay` por defecto = días del mes.
- `buildPayrollRunLine` input: agregar `dayRange?: { start: number; end: number }` y `periodFraction?: number` (default 1).
  - Día-loop: iterar solo `eachDayOfMonth(year, month, dayRange?.start, dayRange?.end)`. Las novedades de rango (incapacidad/vacaciones) se aplican por cobertura dentro de esos días (sin cambio extra).
  - Loops de eventos de monto único y por horas (`AMOUNT_EVENT_CODES`/`HOUR_EVENT_CODES`): cuando `dayRange` está definido, saltar eventos cuyo `start_date` caiga fuera de `[rangeStartIso, rangeEndIso]` (evita duplicar un bono/préstamo en ambas quincenas).
  - Prorratear por `periodFraction`: `transport_allowance`, `food_allowance`, `performance_bonus`, `special_dates_bonus`, `extralegal_allowance` y `non_salary_bonuses_total`. (`base_salary` queda sin prorratear — es referencial mensual; `gross_total`/`net_total`/deducciones/provisiones derivan de los prorrateados y fluyen solos.)
- Sin cambios en `classifyDay`/`computeDaySplit`/`applyPayrollEvent`.

### 3. Consolidación — `src/lib/payroll-consolidation.ts` (NUEVO)
- `export function consolidatePayrollLines(lines: PayrollRunLine[]): PayrollRunLine[]`: agrupa por `employee_id`; **suma** todos los campos numéricos de pago/horas/deducciones/provisiones (`ordinary_*`, `extra_*`, `recargo_*`, `dominical_*`, `novedades_*`, `health_deduction`, `pension_deduction`, cesantías/intereses/prima/vacaciones, `gross_total`, `net_total`, `transport_allowance`, los 4 bonos no salariales, `non_salary_bonuses_total`); **toma una sola vez** `base_salary` (y `run_id`/`id`/`created_at` de la primera línea); **concatena** `detail`. Usado por PayrollRuns (reporte consolidado) y Reports (vista mensual).

### 4. Reportes PDF/Excel — `src/lib/pdf.ts`, `src/lib/excel.ts`
- Agregar `periodLabel?: string` a `PayslipPdfInput`, `PayrollRunSummaryPdfInput`, `AllPayslipsPdfInput` y a `exportPayrollRunExcel`.
- En títulos: `monthLabel${periodLabel ? ` — ${periodLabel}` : ""}` (desprendible, resumen). Hilvanar `periodLabel` a `drawPayslip`. El `periodLabel` es opcional → Reports.tsx y otros llamadores actuales no se rompen.

### 5. Página de nómina — `src/pages/PayrollRuns.tsx`
- Estado `payPeriod: 'primera' | 'segunda' | 'mensual'` (default `'primera'`); Select (Primera quincena / Segunda quincena / Mes completo) junto a Mes/Año.
- Derivar por `payPeriod`: `daysInMonth`, `dayRange` ({1,15} | {16,daysInMonth} | undefined), `periodFraction` (0.5 | 0.5 | 1), `periodLabel`.
- `fetchRun`: `.eq("year").eq("month").eq("pay_period", payPeriod).maybeSingle()` + líneas. `useEffect` deps `[year, month, payPeriod]`.
- `handleLiquidate`: upsert del run con `pay_period`; pasar `dayRange` + `periodFraction` a `buildPayrollRunLine` (los eventos se siguen filtrando por solape de mes; el motor acota al rango).
- `handlePayslip`/`handleSummary`/`handleExport`: pasar `periodLabel`.
- **NUEVO** `handleConsolidatedSummary` + botón "Resumen consolidado del mes": lee las corridas `primera` + `segunda` del mes, sus líneas, `consolidatePayrollLines`, y `generatePayrollRunSummaryPdf` con `periodLabel: "Mes completo (consolidado)"`. Toast si no hay quincenas liquidadas.

### 6. Página de reportes — `src/pages/Reports.tsx`
- `fetchNomLines`: en vez de `.maybeSingle()` por mes (que rompería con varias corridas), leer **todas** las corridas del mes (`.eq("year").eq("month")`, sin maybeSingle), recolectar sus líneas y pasarlas por `consolidatePayrollLines`. Así los reportes de nómina de Reports muestran el mes consolidado (suma de quincenas o la única `mensual`).

## Archivos críticos
- `supabase/migrations/...` (nueva, vía `supabase_migration`)
- `src/lib/payroll-engine.ts` — `eachDayOfMonth`, `buildPayrollRunLine`
- `src/lib/payroll-consolidation.ts` — NUEVO
- `src/lib/pdf.ts` — `periodLabel` en 3 inputs + `drawPayslip`
- `src/lib/excel.ts` — `periodLabel` en `exportPayrollRunExcel`
- `src/pages/PayrollRuns.tsx` — selector de periodo, liquidación por rango, reportes, consolidado
- `src/pages/Reports.tsx` — `fetchNomLines` consolidado

## Patrones a reutilizar
- `eachDayOfMonth`/`buildPayrollRunLine` ya día-por-día (solo se acota el rango).
- `generatePayrollRunSummaryPdf`/`generatePayslipPdf`/`exportPayrollRunExcel` ya generan reportes (solo se añade etiqueta de periodo).
- Selectores Mes/Año existentes en `PayrollRuns.tsx` y `Reports.tsx`.

## Implementation checklist
- [done] Migración: `payroll_runs.pay_period` (text, default 'mensual', check 'mensual'/'primera'/'segunda').
- [done] Migración: drop `payroll_runs_company_id_year_month_key` + unique `(company_id, year, month, pay_period)`.
- [done] `payroll-engine.ts`: `eachDayOfMonth` con rango start/end.
- [done] `payroll-engine.ts`: `buildPayrollRunLine` con `dayRange` (acota día-loop y filtra eventos de monto/horas por `start_date` en rango) y `periodFraction` (prorratea auxilio + 4 bonos no salariales).
- [done] `src/lib/payroll-consolidation.ts`: `consolidatePayrollLines` (suma campos, base_salary una sola vez, concatena `detail`).
- [done] `pdf.ts`: `periodLabel` en `PayslipPdfInput`/`PayrollRunSummaryPdfInput`/`AllPayslipsPdfInput` y en `drawPayslip`/títulos.
- [done] `excel.ts`: `periodLabel` en `exportPayrollRunExcel`.
- [done] `PayrollRuns.tsx`: estado `payPeriod` + Select; derivación de `dayRange`/`periodFraction`/`periodLabel`.
- [done] `PayrollRuns.tsx`: `fetchRun` con `.eq("pay_period")` y `useEffect` con `payPeriod`.
- [done] `PayrollRuns.tsx`: `handleLiquidate` con `pay_period`, `dayRange`, `periodFraction`.
- [done] `PayrollRuns.tsx`: `handlePayslip`/`handleSummary`/`handleExport` con `periodLabel`.
- [done] `PayrollRuns.tsx`: botón + handler "Resumen consolidado del mes" usando `consolidatePayrollLines`.
- [done] `Reports.tsx`: `fetchNomLines` lee todas las corridas del mes y consolida.

## Verification checklist
- [manual] Liquidar Primera quincena: procesa solo días 1–15; el neto es ~la mitad del mes (auxilio/bonos al 50%).
- [manual] Liquidar Segunda quincena: procesa días 16–fin (en febrero llega al 28; en julio al 31).
- [manual] Liquidar Mes completo: idéntico al comportamiento actual (31 días, montos completos).
- [manual] Cada quincena se puede relicuidar/eliminar de forma independiente sin tocar la otra.
- [manual] Desprendible y resumen de cada quincena muestran "Primera quincena"/"Segunda quincena" en el título.
- [manual] El "Resumen consolidado del mes" suma primera+segunda por empleado; sus totales coinciden con una liquidación de Mes completo del mismo mes.
- [manual] Una novedad de monto único con fecha en la 2ª quincena aparece solo en la segunda y una sola vez en el consolidado.
- [manual] Una incapacidad que cubre todo el mes se reparte entre las dos quincenas y el consolidado la muestra completa.
- [manual] Reports › Nómina muestra el mes consolidado (no rompe con varias corridas por mes).
- [pending-build] `pnpm run build` y lint sin errores.
