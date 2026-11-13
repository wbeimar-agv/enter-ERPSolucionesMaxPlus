import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Save } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type LegalParameter = Tables<"legal_parameters">;

const KEY_LABELS: Record<string, string> = {
  inicio_jornada_diurna: "Inicio jornada diurna",
  inicio_jornada_nocturna: "Inicio jornada nocturna",
  recargo_nocturno: "Recargo nocturno",
  recargo_dominical_festivo: "Recargo dominical/festivo",
  recargo_dominical_festivo_2027: "Recargo dominical/festivo (desde 2027-07-01)",
  max_horas_dia: "Máx. horas por día",
  max_horas_semana: "Máx. horas por semana",
  max_extra_dia: "Máx. horas extra por día",
};

const UNIT_LABELS: Record<string, string> = {
  time: "Hora",
  percent: "%",
  hours: "Horas",
  text: "Texto",
};

/** Pantalla de parámetros legales editables (vigencias, recargos, máx. horas). Solo administrador. */
export function LegalParametersPanel() {
  const [rows, setRows] = useState<LegalParameter[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Record<string, { value: string; effective_from: string }>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("legal_parameters")
      .select("*")
      .order("key")
      .order("effective_from");
    if (error) {
      toast.error("No se pudieron cargar los parámetros legales", { description: error.message });
    } else {
      setRows((data ?? []) as LegalParameter[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (row: LegalParameter) => {
    const edit = editing[row.id];
    if (!edit) return;
    setSavingId(row.id);
    const { error } = await supabase
      .from("legal_parameters")
      .update({ value: edit.value, effective_from: edit.effective_from })
      .eq("id", row.id);
    setSavingId(null);
    if (error) {
      toast.error("No se pudo guardar", { description: error.message });
      return;
    }
    toast.success("Parámetro actualizado");
    setEditing((prev) => {
      const next = { ...prev };
      delete next[row.id];
      return next;
    });
    load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-foreground">Parámetros legales</h2>
        <p className="text-sm text-muted-foreground">
          Recargos, jornadas y máximos legales por vigencia. Estos valores alimentan el cálculo de horas
          ordinarias, nocturnas, dominicales/festivas y extra del módulo de marcación.
        </p>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Parámetro</TableHead>
            <TableHead className="w-40">Valor</TableHead>
            <TableHead className="w-40">Vigente desde</TableHead>
            <TableHead className="w-24">Unidad</TableHead>
            <TableHead className="w-20" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const edit = editing[row.id] ?? { value: row.value, effective_from: row.effective_from };
            const isEditing = !!editing[row.id];
            return (
              <TableRow key={row.id}>
                <TableCell>
                  <div className="font-medium">{KEY_LABELS[row.key] ?? row.key}</div>
                  {row.description && (
                    <div className="text-xs text-muted-foreground">{row.description}</div>
                  )}
                </TableCell>
                <TableCell>
                  <Input
                    value={edit.value}
                    onChange={(e) =>
                      setEditing((prev) => ({
                        ...prev,
                        [row.id]: { ...edit, value: e.target.value },
                      }))
                    }
                    className="h-8"
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="date"
                    value={edit.effective_from}
                    onChange={(e) =>
                      setEditing((prev) => ({
                        ...prev,
                        [row.id]: { ...edit, effective_from: e.target.value },
                      }))
                    }
                    className="h-8"
                  />
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">{UNIT_LABELS[row.unit] ?? row.unit}</Badge>
                </TableCell>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={!isEditing || savingId === row.id}
                    onClick={() => save(row)}
                    title="Guardar"
                  >
                    {savingId === row.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {rows.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Sin parámetros legales configurados.
        </p>
      )}
    </div>
  );
}
