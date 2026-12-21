import { useEffect, useState } from "react";
import { Save, Settings2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import type { IndicatorTarget } from "@/lib/gerencial-types";
import { DEFAULT_TARGETS, loadTargets, saveTargets } from "@/lib/gerencial-types";

interface TargetsDialogProps {
  canEdit: boolean;
  onSaved?: (targets: IndicatorTarget[]) => void;
}

const PERSPECTIVE_LABELS: Record<string, string> = {
  negocios: "Negocios",
  personal: "Personal",
  sgsst: "SGSST",
  operacion: "Operación",
  nomina: "Nómina",
  financiero: "Financiero",
};

export default function TargetsDialog({ canEdit, onSaved }: TargetsDialogProps) {
  const [open, setOpen] = useState(false);
  const [targets, setTargets] = useState<IndicatorTarget[]>(DEFAULT_TARGETS);
  const [draft, setDraft] = useState<Record<string, number>>({});

  useEffect(() => {
    if (open) {
      const loaded = loadTargets();
      setTargets(loaded);
      setDraft(Object.fromEntries(loaded.map((t) => [t.key, t.target])));
    }
  }, [open]);

  const handleSave = () => {
    const updated = targets.map((t) => ({ ...t, target: draft[t.key] ?? t.target }));
    saveTargets(updated);
    setTargets(updated);
    onSaved?.(updated);
    setOpen(false);
  };

  const handleReset = () => {
    setDraft(Object.fromEntries(DEFAULT_TARGETS.map((t) => [t.key, t.target])));
  };

  if (!canEdit) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Settings2 className="h-4 w-4" />
          Configurar metas
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Metas y umbrales de indicadores</DialogTitle>
          <DialogDescription>
            Define la meta de cada indicador. Verde = cumple, amarillo = a menos del 10% de la meta, rojo = incumple.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[55vh] overflow-y-auto rounded-md border">
          <Table>
            <TableHeader className="sticky top-0 bg-card">
              <TableRow>
                <TableHead>Indicador</TableHead>
                <TableHead className="w-28">Perspectiva</TableHead>
                <TableHead className="w-24 text-right">Meta</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {targets.map((t) => (
                <TableRow key={t.key}>
                  <TableCell className="text-sm">{t.label}</TableCell>
                  <TableCell><Badge variant="secondary" className="text-xs">{PERSPECTIVE_LABELS[t.perspective] ?? t.perspective}</Badge></TableCell>
                  <TableCell>
                    <Input
                      type="number"
                      step="0.1"
                      value={draft[t.key] ?? t.target}
                      onChange={(e) => setDraft({ ...draft, [t.key]: parseFloat(e.target.value) || 0 })}
                      className="h-8 text-right"
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <DialogFooter className="justify-between">
          <Button variant="ghost" size="sm" onClick={handleReset}>
            <RotateCcw className="h-4 w-4" />
            Restablecer
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button size="sm" onClick={handleSave}>
              <Save className="h-4 w-4" />
              Guardar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
