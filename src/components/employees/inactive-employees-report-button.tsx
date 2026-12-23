import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import { exportInactiveEmployeesReport } from "@/lib/employee-status";
import type { Area, CompanyProfile, Employee, JobPosition } from "@/lib/types";

interface InactiveEmployeesReportButtonProps {
  company?: CompanyProfile | null;
  /** Identifica el reporte desde el que se genera (ej. "nomina", "asistencia"). */
  scopeLabel?: string;
  label?: string;
  className?: string;
}

/**
 * Botón reutilizable para generar el "Informe de empleados inactivos" (Excel)
 * desde cualquier reporte o módulo, cuando se requiera consultar el histórico
 * de los empleados retirados. Consulta los empleados inactivos del módulo
 * actual (empresa principal o empresa especial) al momento de hacer clic.
 */
export function InactiveEmployeesReportButton({
  company,
  scopeLabel,
  label = "Informe de inactivos",
  className,
}: InactiveEmployeesReportButtonProps) {
  const isSpecial = useSpecialMode();
  const [exporting, setExporting] = useState(false);

  const handleClick = async () => {
    setExporting(true);
    try {
      const [empRes, posRes, areaRes] = await Promise.all([
        supabase
          .from("employees")
          .select("*")
          .eq("is_special", isSpecial)
          .neq("status", "activo")
          .order("full_name"),
        supabase.from("job_positions").select("id, name"),
        supabase.from("areas").select("id, name"),
      ]);
      if (empRes.error) {
        toast.error("No se pudo generar el informe de inactivos", {
          description: empRes.error.message,
        });
        return;
      }
      const count = await exportInactiveEmployeesReport({
        employees: (empRes.data ?? []) as Employee[],
        jobPositions: (posRes.data ?? []) as Pick<JobPosition, "id" | "name">[],
        areas: (areaRes.data ?? []) as Pick<Area, "id" | "name">[],
        company,
        scopeLabel,
      });
      if (count === 0) {
        toast.info("No hay empleados inactivos para generar el informe.");
      } else {
        toast.success(
          `Informe de inactivos generado (${count} empleado${count === 1 ? "" : "s"}).`
        );
      }
    } catch (err) {
      toast.error("No se pudo generar el informe de inactivos", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      className={className}
      onClick={handleClick}
      disabled={exporting}
    >
      {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      {label}
    </Button>
  );
}
