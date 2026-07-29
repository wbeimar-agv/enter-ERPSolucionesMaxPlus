# Bonos extralegales no constitutivos de salario en la ficha de empleado

## Contexto

Se piden 4 campos numéricos nuevos en la ficha de empleado, cargados por
teclado: bono de alimentación, bono de cumplimiento de metas, bono de
fechas especiales, y auxilios/subsidio extralegal. Son valores mensuales
fijos (se repiten cada mes mientras no se editen) que:
- **Sí** se suman al total devengado y al neto a pagar de la liquidación
  de nómina.
- **No** son constitutivos de salario: no generan descuento de seguridad
  social (salud/pensión) al empleado.
- **No** hacen parte de la base de cesantías, prima, ni provisión de
  vacaciones.
- **No** deben afectar una liquidación final de contrato (no existe ese
  módulo hoy en el proyecto — investigado y confirmado; no se construye en
  este alcance, solo se deja documentado que estos campos no deben
  incluirse si se construye en el futuro).

El motor de nómina (`payroll-engine.ts`) ya separa claramente
`salariedGross` (base de todo lo legal: SS + provisiones) de `gross_total`
(lo que efectivamente se paga). El patrón correcto y ya usado en el motor es
sumar estos bonos **después** de calcular `salariedGross`, directamente a
`gross_total`/`net_total`, sin tocar `salariedGross`. Esto es exactamente
análogo a cómo `transport_allowance` (auxilio de transporte, tampoco
salarial) ya se maneja hoy.

## Modelo de datos

Migración `alter table public.employees add column` con 4 columnas
`numeric default 0`: `food_allowance`, `performance_bonus`,
`special_dates_bonus`, `extralegal_allowance`. Mismo patrón que
`bank_account_number` (migración simple con `if not exists`, sin RLS nueva
porque `employees` ya tiene RLS).

`payroll_run_lines` gana 4 columnas espejo `numeric not null default 0`
(mismo patrón que `novedades_bonuses`) para dejar trazabilidad de lo que se
liquidó ese mes específico, más una columna `non_salary_bonuses_total
numeric not null default 0` (suma de las 4, para no repetir el cálculo en
cada consumidor).

## Motor de cálculo (`src/lib/payroll-engine.ts`)

`buildPayrollRunLine` recibe un nuevo parámetro `nonSalaryBonuses: {
food_allowance, performance_bonus, special_dates_bonus,
extralegal_allowance }` (con defaults 0). Se agregan como campos nuevos en
`PayrollRunLineResult`, se suman entre sí, y esa suma se agrega a
`gross_total` y a `net_total` **después** de calcular `salariedGross`,
`health_deduction`, `pension_deduction`, `cesantias_prov`, `prima_prov`,
`vacaciones_prov`, `intereses_cesantias_prov` — exactamente igual que ya se
hace con `transport_allowance`, sin modificar el orden ni la fórmula de
esos cálculos legales existentes (se verifica explícitamente en el
checklist de verificación).

## Consumidores a actualizar

- **`employee-form-dialog.tsx`**: 4 nuevos inputs numéricos (mismo patrón
  que `base_salary`: `type="number"`, sin `disabled`, agrupados en una
  nueva sección "Bonos y auxilios no salariales" con nota aclaratoria breve
  de que no afectan seguridad social ni prestaciones). Zod schema, `values`,
  y payload de insert/update actualizados.
- **`src/lib/types.ts`**: `Employee` sigue siendo `Tables<"employees">`
  (se actualiza solo al regenerarse los tipos tras la migración).
- **`src/pages/PayrollRuns.tsx`** (`handleLiquidate`): al construir cada
  línea, se pasa `nonSalaryBonuses` leído directamente de
  `emp.food_allowance` etc. (valores actuales de la ficha del empleado en
  el momento de liquidar, coherente con "se repiten cada mes mientras no se
  editen").
- **`src/lib/pdf.ts`** (`drawPayslip`): nueva fila de detalle en
  "Devengados" — sub-bloque "Bonos y auxilios no salariales" (mostrando
  cada uno de los 4 con su nombre) **antes** de la fila "Total devengado",
  para que quede claro visualmente que no llevan recargo/hora asociada. No
  se tocan las secciones "Deducciones" ni "Provisión de prestaciones".
- **`src/lib/excel.ts`** (`exportPayrollRunExcel`): 4 columnas nuevas antes
  de `total_devengado`.
- **`src/pages/Reports.tsx`**: no requiere cambios (no desglosa por
  concepto individual, solo usa el resumen ya existente).

## Implementation checklist
- [passed] Migración: `employees` gana `food_allowance`, `performance_bonus`,
      `special_dates_bonus`, `extralegal_allowance` (`numeric default 0`).
- [passed] Migración: `payroll_run_lines` gana las mismas 4 columnas +
      `non_salary_bonuses_total` (`numeric not null default 0`).
- [passed] `employee-form-dialog.tsx`: 4 inputs nuevos en sección "Bonos y
      auxilios no salariales", zod schema, `values`, payload de
      insert/update.
- [passed] `payroll-engine.ts`: `buildPayrollRunLine` recibe `nonSalaryBonuses`,
      lo suma a `gross_total`/`net_total` después de los cálculos legales,
      sin alterar `salariedGross`, `health_deduction`, `pension_deduction`,
      `cesantias_prov`, `intereses_cesantias_prov`, `prima_prov`,
      `vacaciones_prov`.
- [passed] `PayrollRuns.tsx`: pasa los 4 valores del empleado a
      `buildPayrollRunLine` al liquidar.
- [passed] `pdf.ts` (`drawPayslip`): nuevo bloque "Bonos y auxilios no
      salariales" en Devengados, antes de "Total devengado".
- [passed] `excel.ts` (`exportPayrollRunExcel`): 4 columnas nuevas antes de
      `total_devengado`.

## Verification checklist
- [manual-required] Cargar los 4 bonos en un empleado de prueba y confirmar que se
      guardan y se recargan correctamente al reabrir su ficha.
- [passed] Liquidar un mes para ese empleado: confirmar que `health_deduction` y
      `pension_deduction` NO cambian frente a un cálculo sin los bonos
      (deben depender solo de `salariedGross`).
- [passed] Confirmar que `cesantias_prov`, `intereses_cesantias_prov`,
      `prima_prov`, `vacaciones_prov` tampoco cambian al agregar los bonos.
- [passed] Confirmar que `gross_total` y `net_total` SÍ aumentan exactamente en
      la suma de los 4 bonos.
- [manual-required] Desprendible de pago (PDF) muestra los 4 bonos en su propio bloque,
      antes del total devengado, y el Excel de liquidación incluye las 4
      columnas nuevas con los mismos valores.
- [passed] `pnpm lint` y build sin errores.
