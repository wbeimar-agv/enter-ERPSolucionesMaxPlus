import type { PayrollRunLine } from "@/lib/types";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Consolida las líneas de varias corridas (p. ej. primera + segunda quincena)
 * en una línea por empleado. Suma los campos de pago/horas/deducciones,
 * mantiene `base_salary` una sola vez (es el salario mensual de referencia,
 * igual en ambas quincenas) y concatena el detalle día a día.
 */
export function consolidatePayrollLines(lines: PayrollRunLine[]): PayrollRunLine[] {
  const byEmp = new Map<string, PayrollRunLine[]>();
  for (const l of lines) {
    const list = byEmp.get(l.employee_id) ?? [];
    list.push(l);
    byEmp.set(l.employee_id, list);
  }

  const out: PayrollRunLine[] = [];
  for (const group of byEmp.values()) {
    const base = group[0];
    const sum = (sel: (l: PayrollRunLine) => number | null | undefined) =>
      round2(group.reduce((acc, l) => acc + Number(sel(l) ?? 0), 0));

    const detail = group.flatMap((l) =>
      Array.isArray(l.detail) ? (l.detail as unknown[]) : []
    ) as PayrollRunLine["detail"];

    out.push({
      ...base,
      transport_allowance: sum((l) => l.transport_allowance),
      food_allowance: sum((l) => l.food_allowance),
      performance_bonus: sum((l) => l.performance_bonus),
      special_dates_bonus: sum((l) => l.special_dates_bonus),
      extralegal_allowance: sum((l) => l.extralegal_allowance),
      non_salary_bonuses_total: sum((l) => l.non_salary_bonuses_total),
      ordinary_hours: sum((l) => l.ordinary_hours),
      ordinary_pay: sum((l) => l.ordinary_pay),
      extra_diurna_hours: sum((l) => l.extra_diurna_hours),
      extra_diurna_pay: sum((l) => l.extra_diurna_pay),
      extra_nocturna_hours: sum((l) => l.extra_nocturna_hours),
      extra_nocturna_pay: sum((l) => l.extra_nocturna_pay),
      recargo_nocturno_hours: sum((l) => l.recargo_nocturno_hours),
      recargo_nocturno_pay: sum((l) => l.recargo_nocturno_pay),
      dominical_festivo_hours: sum((l) => l.dominical_festivo_hours),
      dominical_festivo_pay: sum((l) => l.dominical_festivo_pay),
      extra_dominical_diurna_hours: sum((l) => l.extra_dominical_diurna_hours),
      extra_dominical_diurna_pay: sum((l) => l.extra_dominical_diurna_pay),
      extra_dominical_nocturna_hours: sum((l) => l.extra_dominical_nocturna_hours),
      extra_dominical_nocturna_pay: sum((l) => l.extra_dominical_nocturna_pay),
      novedades_bonuses: sum((l) => l.novedades_bonuses),
      incapacidad_pay: sum((l) => l.incapacidad_pay),
      novedades_deductions: sum((l) => l.novedades_deductions),
      health_deduction: sum((l) => l.health_deduction),
      pension_deduction: sum((l) => l.pension_deduction),
      cesantias_prov: sum((l) => l.cesantias_prov),
      intereses_cesantias_prov: sum((l) => l.intereses_cesantias_prov),
      prima_prov: sum((l) => l.prima_prov),
      vacaciones_prov: sum((l) => l.vacaciones_prov),
      gross_total: sum((l) => l.gross_total),
      net_total: sum((l) => l.net_total),
      detail,
    });
  }
  return out;
}
