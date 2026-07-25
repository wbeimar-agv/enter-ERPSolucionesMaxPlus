import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Upload, Download, CheckCircle2, AlertTriangle } from "lucide-react";
import { parseExcelFile, downloadExcelTemplate } from "@/lib/excel-import";

export interface ImportResult {
  success: number;
  errors: string[];
}

interface ImportExcelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  templateHeaders: string[];
  templateFileName: string;
  templateExampleRow?: (string | number)[];
  onImport: (rows: Record<string, string>[]) => Promise<ImportResult>;
  onImported: () => void;
}

/** Generic "upload .xlsx to bulk-create records" dialog, reused across all master-data panels. */
export function ImportExcelDialog({
  open,
  onOpenChange,
  title,
  description,
  templateHeaders,
  templateFileName,
  templateExampleRow,
  onImport,
  onImported,
}: ImportExcelDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [rowCount, setRowCount] = useState<number | null>(null);
  const [pendingRows, setPendingRows] = useState<Record<string, string>[]>([]);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  const reset = () => {
    setFile(null);
    setRowCount(null);
    setPendingRows([]);
    setResult(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setResult(null);
    try {
      const rows = await parseExcelFile(selected);
      setFile(selected);
      setPendingRows(rows);
      setRowCount(rows.length);
    } catch (err) {
      toast.error("No se pudo leer el archivo", { description: (err as Error).message });
    }
  };

  const handleImport = async () => {
    if (pendingRows.length === 0) {
      toast.error("El archivo no tiene filas para importar");
      return;
    }
    setImporting(true);
    try {
      const res = await onImport(pendingRows);
      setResult(res);
      if (res.success > 0) {
        toast.success(`${res.success} registro(s) importado(s) correctamente`);
        onImported();
      }
      if (res.errors.length > 0) {
        toast.warning(`${res.errors.length} fila(s) con error`);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => downloadExcelTemplate(templateHeaders, templateFileName, templateExampleRow)}
          >
            <Download className="h-3.5 w-3.5" />
            Descargar plantilla
          </Button>
          {templateExampleRow && (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
              La plantilla incluye una fila de ejemplo en gris — elimínala antes de subir tu archivo.
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="import-excel-file">Archivo Excel (.xlsx)</Label>
            <input
              id="import-excel-file"
              type="file"
              accept=".xlsx"
              onChange={handleFileChange}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-2 file:py-1 file:text-xs file:font-medium file:text-primary-foreground"
            />
            {file && rowCount != null && (
              <p className="text-xs text-muted-foreground">
                Se detectaron {rowCount} fila(s) en "{file.name}".
              </p>
            )}
          </div>

          {result && (
            <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
              <div className="flex items-center gap-2 text-success">
                <CheckCircle2 className="h-4 w-4" />
                {result.success} registro(s) importado(s)
              </div>
              {result.errors.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-destructive">
                    <AlertTriangle className="h-4 w-4" />
                    {result.errors.length} fila(s) con error
                  </div>
                  <ul className="ml-6 list-disc space-y-0.5 text-xs text-muted-foreground">
                    {result.errors.slice(0, 10).map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button type="button" onClick={handleImport} disabled={!file || importing}>
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Importar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
