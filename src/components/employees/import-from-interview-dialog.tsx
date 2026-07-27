import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Search } from "lucide-react";
import { type Interview, type JobPosition } from "@/lib/types";

interface ImportFromInterviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (interview: Interview) => void;
}

/**
 * Lista entrevistas en estado "completada" que aún no tienen un empleado asociado,
 * para precargar el formulario de nuevo empleado desde el candidato entrevistado.
 */
export function ImportFromInterviewDialog({ open, onOpenChange, onSelect }: ImportFromInterviewDialogProps) {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setLoading(true);
    const load = async () => {
      const [interviewsRes, jobPositionsRes] = await Promise.all([
        supabase
          .from("interviews")
          .select("*")
          .eq("status", "completada")
          .is("employee_id", null)
          .order("interview_date", { ascending: false }),
        supabase.from("job_positions").select("*").order("name"),
      ]);
      if (interviewsRes.error) {
        toast.error("No se pudieron cargar las entrevistas", { description: interviewsRes.error.message });
        setInterviews([]);
      } else {
        setInterviews(interviewsRes.data ?? []);
      }
      setJobPositions(jobPositionsRes.data ?? []);
      setLoading(false);
    };
    load();
  }, [open]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return interviews;
    return interviews.filter(
      (i) =>
        i.candidate_name.toLowerCase().includes(term) ||
        (i.candidate_document ?? "").toLowerCase().includes(term)
    );
  }, [interviews, search]);

  const positionLabel = (i: Interview) =>
    (i.job_position_id && jobPositionsMap.get(i.job_position_id)) || i.position_applied || "—";

  const handleSelect = (interview: Interview) => {
    onSelect(interview);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar candidato desde entrevista</DialogTitle>
          <DialogDescription>
            Selecciona una entrevista completada para precargar los datos del nuevo empleado.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por nombre o documento"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No hay entrevistas completadas pendientes por importar.
          </p>
        ) : (
          <div className="max-h-[55vh] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Candidato</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Cargo aspirado</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="font-medium">{i.candidate_name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {i.candidate_document || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{positionLabel(i)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{i.interview_date}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="outline" onClick={() => handleSelect(i)}>
                        Seleccionar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
