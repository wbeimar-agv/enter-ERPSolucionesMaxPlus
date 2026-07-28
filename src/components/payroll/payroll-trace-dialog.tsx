import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Badge } from "@/components/ui/badge";

export interface PayrollTraceDay {
  date: string;
  shift: string;
  day_hours: number;
  night_hours: number;
  recargo_pct: number;
  value: number;
  note: string;
}

interface PayrollTraceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeName: string;
  concept: string;
  detail: PayrollTraceDay[];
}

const money = (n: number) => `$ ${Number(n || 0).toLocaleString("es-CO")}`;

export function PayrollTraceDialog({
  open,
  onOpenChange,
  employeeName,
  concept,
  detail,
}: PayrollTraceDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Detalle de liquidación — {employeeName}</DialogTitle>
          <DialogDescription>
            Desglose día a día del concepto <span className="font-medium text-foreground">{concept}</span>.
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Turno</TableHead>
                <TableHead className="text-right">Horas diurnas</TableHead>
                <TableHead className="text-right">Horas nocturnas</TableHead>
                <TableHead className="text-right">Recargo %</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Nota</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-6 text-center text-sm text-muted-foreground">
                    Sin detalle disponible.
                  </TableCell>
                </TableRow>
              ) : (
                detail.map((d, i) => (
                  <TableRow key={i}>
                    <TableCell className="whitespace-nowrap font-medium">{d.date}</TableCell>
                    <TableCell>{d.shift}</TableCell>
                    <TableCell className="text-right">{d.day_hours || "—"}</TableCell>
                    <TableCell className="text-right">{d.night_hours || "—"}</TableCell>
                    <TableCell className="text-right">
                      {d.recargo_pct ? <Badge variant="secondary">{d.recargo_pct}%</Badge> : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium">{money(d.value)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{d.note}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
