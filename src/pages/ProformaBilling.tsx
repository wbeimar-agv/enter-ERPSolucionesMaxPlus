import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import ExcelJS from "exceljs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, FileSpreadsheet, FileDown, Receipt, Eye } from "lucide-react";
import { generateProformaPdf, runPdfAction, type ProformaLine } from "@/lib/pdf";
import type { Client } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type EntryWithRelations = {
  id: string;
  title: string;
  reported_at: string;
  status: string;
  proforma_downloaded_at: string | null;
  logbook_types: { name: string } | null;
  inventory_item_types: { name: string; sale_price: number; installation_price: number } | null;
  logbook_entry_materials: { quantity_used: number }[];
};

const ALL = "all";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - 2 + i);

const ProformaBilling = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [clientId, setClientId] = useState<string>(ALL);
  const [year, setYear] = useState(String(CURRENT_YEAR));
  const [month, setMonth] = useState(String(new Date().getMonth()));
  const [downloadFilter, setDownloadFilter] = useState<string>(ALL);
  const [lines, setLines] = useState<ProformaLine[]>([]);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [viewTarget, setViewTarget] = useState<ProformaLine | null>(null);

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);

  useEffect(() => {
    supabase
      .from("clients")
      .select("id, name, contact_email, photo_url")
      .order("name")
      .then(({ data, error }) => {
        if (error) toast.error("No se pudieron cargar los clientes");
        setClients((data as Client[] | null) ?? []);
        setLoading(false);
      });
  }, []);

  const monthLabel = `${MONTHS[Number(month)]} ${year}`;

  const generate = useCallback(async () => {
    if (clientId === ALL) {
      toast.error("Selecciona un cliente");
      return;
    }
    setGenerating(true);
    const m = Number(month);
    const firstDay = `${year}-${String(m + 1).padStart(2, "0")}-01`;
    const lastDay = new Date(Number(year), m + 1, 0).getDate();
    const endDate = `${year}-${String(m + 1).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}T23:59:59`;

    const { data, error } = await supabase
      .from("logbook_entries")
      .select(
        "id, title, reported_at, status, proforma_downloaded_at, logbook_types(name), inventory_item_types(name, sale_price, installation_price), logbook_entry_materials(quantity_used)"
      )
      .eq("client_id", clientId)
      .in("status", ["resuelta", "validada"])
      .gte("reported_at", firstDay)
      .lte("reported_at", endDate)
      .order("reported_at");

    if (error) {
      toast.error("No se pudo generar la prefacturación", { description: error.message });
      setGenerating(false);
      return;
    }

    const entries = (data as EntryWithRelations[] | null) ?? [];
    const computed: ProformaLine[] = entries.map((e) => {
      const totalQty = e.logbook_entry_materials?.reduce(
        (sum, m) => sum + Number(m.quantity_used),
        0
      ) ?? 0;
      const quantity = totalQty > 0 ? totalQty : 1;
      const salePrice = e.inventory_item_types?.sale_price ?? 0;
      const installationPrice = e.inventory_item_types?.installation_price ?? 0;
      const subtotal = quantity * salePrice + installationPrice;
      return {
        entryId: e.id,
        date: e.reported_at,
        title: e.title || e.description || "Novedad",
        status: e.status,
        logbookTypeName: e.logbook_types?.name ?? "—",
        inventoryTypeName: e.inventory_item_types?.name ?? "—",
        quantity,
        salePrice,
        installationPrice,
        subtotal,
        downloaded: !!e.proforma_downloaded_at,
      };
    });
    setLines(computed);
    setGenerating(false);
    if (computed.length === 0) {
      toast.info(`No hay bitácoras resueltas/validadas en ${monthLabel}`);
    }
  }, [clientId, year, month, monthLabel]);

  const filteredLines = useMemo(() => {
    if (downloadFilter === ALL) return lines;
    if (downloadFilter === "descargada") return lines.filter((l) => l.downloaded);
    return lines.filter((l) => !l.downloaded);
  }, [lines, downloadFilter]);

  const grandTotal = filteredLines.reduce((sum, l) => sum + l.subtotal, 0);

  // Marca los registros como visualizados en la base de datos al ver o exportar.
  const markAsViewed = async (items: ProformaLine[]) => {
    const ids = items.map((l) => l.entryId);
    if (ids.length === 0) return;
    const now = new Date().toISOString();
    await supabase
      .from("logbook_entries")
      .update({ proforma_downloaded_at: now })
      .in("id", ids);
    setLines((prev) =>
      prev.map((l) => (ids.includes(l.entryId) ? { ...l, downloaded: true } : l))
    );
  };

  // Ver un registro: abre el diálogo de detalle y lo marca como visualizado.
  const viewLine = async (line: ProformaLine) => {
    setViewTarget(line);
    if (!line.downloaded) {
      await markAsViewed([line]);
    }
  };

  const exportExcel = async () => {
    if (filteredLines.length === 0) return;
    setExporting(true);
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = companyProfile?.legal_name ?? "Personal en Misión";
      const ws = wb.addWorksheet("Prefacturación", {
        properties: { defaultColWidth: 18 },
      });

      ws.mergeCells("A1:I1");
      ws.getCell("A1").value = "PREFACTURACIÓN";
      ws.getCell("A1").font = { size: 16, bold: true };
      ws.getCell("A1").alignment = { horizontal: "center" };

      ws.mergeCells("A2:I2");
      ws.getCell("A2").value = companyProfile?.legal_name ?? "";
      ws.getCell("A2").alignment = { horizontal: "center" };

      ws.getCell("A4").value = "Cliente:";
      ws.getCell("B4").value = clientsMap.get(clientId) ?? "—";
      ws.getCell("A5").value = "Mes:";
      ws.getCell("B5").value = monthLabel;
      ws.getCell("A6").value = "Generado:";
      ws.getCell("B6").value = new Date().toLocaleString("es-CO");

      const headerRow = ws.getRow(8);
      const headers = ["Fecha", "Novedad", "Tipo bitácora", "Tipo inventario", "Cant.", "Venta", "Instal.", "Visualizado", "Subtotal"];
      headers.forEach((h, i) => {
        const cell = headerRow.getCell(i + 1);
        cell.value = h;
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF124343" } };
        cell.alignment = { horizontal: "center" };
      });

      filteredLines.forEach((l, idx) => {
        const r = ws.getRow(9 + idx);
        r.getCell(1).value = new Date(l.date).toLocaleDateString("es-CO");
        r.getCell(2).value = l.title;
        r.getCell(3).value = l.logbookTypeName;
        r.getCell(4).value = l.inventoryTypeName;
        r.getCell(5).value = l.quantity;
        r.getCell(6).value = l.salePrice;
        r.getCell(6).numFmt = '"$"#,##0';
        r.getCell(7).value = l.installationPrice;
        r.getCell(7).numFmt = '"$"#,##0';
        r.getCell(8).value = l.downloaded ? "Visualizado" : "Pendiente";
        r.getCell(9).value = l.subtotal;
        r.getCell(9).numFmt = '"$"#,##0';
        // Color de descarga: verde si descargada, ámbar si pendiente
        if (l.downloaded) {
          r.getCell(8).font = { color: { argb: "FF16653F" }, bold: true };
          r.getCell(8).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
        } else {
          r.getCell(8).font = { color: { argb: "FFA16207" } };
          r.getCell(8).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF9C3" } };
        }
      });

      const totalRow = ws.getRow(9 + filteredLines.length);
      totalRow.getCell(8).value = "TOTAL";
      totalRow.getCell(8).font = { bold: true };
      totalRow.getCell(9).value = grandTotal;
      totalRow.getCell(9).font = { bold: true };
      totalRow.getCell(9).numFmt = '"$"#,##0';

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `prefacturacion-${clientsMap.get(clientId) ?? "cliente"}-${monthLabel.replace(/\s+/g, "_")}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Excel generado");
      await markAsViewed(filteredLines);
    } catch (err) {
      toast.error("No se pudo generar el Excel", { description: (err as Error).message });
    }
    setExporting(false);
  };

  const exportPdf = async (preview = false) => {
    if (filteredLines.length === 0) return;
    setExporting(true);
    try {
      await runPdfAction(() => generateProformaPdf(
        {
          clientName: clientsMap.get(clientId) ?? "—",
          clientPhotoUrl: clients.find((c) => c.id === clientId)?.photo_url ?? null,
          monthLabel,
          generatedAt: new Date().toISOString(),
          lines: filteredLines,
          total: grandTotal,
        },
        companyProfile
      ), preview);
      toast.success("PDF generado");
      if (!preview) await markAsViewed(filteredLines);
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: (err as Error).message });
    }
    setExporting(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
          <Receipt className="h-6 w-6 text-module" />
          Prefacturación
        </h1>
        <p className="text-sm text-muted-foreground">
          Genera una prefactura por cliente y mes, calculando los conceptos a partir de
          las bitácoras resueltas o validadas, el valor de venta e instalación del tipo de inventario asociado.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4">
        <div className="space-y-1">
          <Label className="text-xs">Cliente (copropiedad)</Label>
          <Select value={clientId} onValueChange={setClientId}>
            <SelectTrigger className="h-9 w-56">
              <SelectValue placeholder="Selecciona un cliente" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Selecciona un cliente</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Mes</Label>
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger className="h-9 w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m, i) => (
                <SelectItem key={i} value={String(i)}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Año</Label>
          <Select value={year} onValueChange={setYear}>
            <SelectTrigger className="h-9 w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {YEAR_OPTIONS.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={generate} disabled={generating || loading}>
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Receipt className="h-4 w-4" />}
          Generar
        </Button>
        {lines.length > 0 && (
          <>
            <Button variant="outline" onClick={exportExcel} disabled={exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
              Excel
            </Button>
            <Button variant="outline" onClick={() => exportPdf()} disabled={exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              PDF
            </Button>
            <Button variant="outline" onClick={() => exportPdf(true)} disabled={exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
              Ver
            </Button>
          </>
        )}
      </div>

      {lines.length > 0 && (
        <>
          {/* Filtro por visualización con colores */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Filtrar por estado:</span>
            <Select value={downloadFilter} onValueChange={setDownloadFilter}>
              <SelectTrigger className="h-8 w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="descargada">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-success" /> Visualizado
                  </span>
                </SelectItem>
                <SelectItem value="pendiente">
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-warning" /> Pendiente
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Tabla organizada por mes */}
          <div className="rounded-lg border border-border">
            <div className="flex items-center justify-between border-b border-border bg-module-soft px-4 py-2">
              <span className="font-display text-sm font-semibold text-foreground">
                {monthLabel}
              </span>
              <span className="text-xs text-muted-foreground">
                {filteredLines.length} concepto(s) · {clientsMap.get(clientId) ?? "—"}
              </span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Novedad</TableHead>
                  <TableHead>Tipo bitácora</TableHead>
                  <TableHead>Tipo inventario</TableHead>
                  <TableHead className="text-right">Cant.</TableHead>
                  <TableHead className="text-right">Venta</TableHead>
                  <TableHead className="text-right">Instal.</TableHead>
                  <TableHead>Visualizado</TableHead>
                  <TableHead className="text-right">Subtotal</TableHead>
                  <TableHead className="w-10">Ver</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLines.map((l, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(l.date).toLocaleDateString("es-CO")}
                    </TableCell>
                    <TableCell className="font-medium">{l.title}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{l.logbookTypeName}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{l.inventoryTypeName}</TableCell>
                    <TableCell className="text-right">{l.quantity}</TableCell>
                    <TableCell className="text-right">$ {l.salePrice.toLocaleString("es-CO")}</TableCell>
                    <TableCell className="text-right">$ {l.installationPrice.toLocaleString("es-CO")}</TableCell>
                    <TableCell>
                      <Badge variant={l.downloaded ? "success" : "warning"} className="text-xs">
                        {l.downloaded ? "Visualizado" : "Pendiente"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      $ {l.subtotal.toLocaleString("es-CO")}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => viewLine(l)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell colSpan={9} className="text-right font-semibold">
                    TOTAL {monthLabel}
                  </TableCell>
                  <TableCell className="text-right font-bold">
                    <Badge variant="success" className="text-sm">
                      $ {grandTotal.toLocaleString("es-CO")}
                    </Badge>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {/* Diálogo de detalle del registro */}
      <Dialog open={!!viewTarget} onOpenChange={(open) => !open && setViewTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-module" />
              {viewTarget?.title}
            </DialogTitle>
            <DialogDescription>
              {viewTarget
                ? `${clientsMap.get(clientId) ?? "—"} · ${new Date(viewTarget.date).toLocaleDateString("es-CO")}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {viewTarget && (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Tipo de bitácora</span>
                <span className="font-medium">{viewTarget.logbookTypeName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Tipo de inventario</span>
                <span className="font-medium">{viewTarget.inventoryTypeName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Cantidad</span>
                <span className="font-medium">{viewTarget.quantity}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Valor venta</span>
                <span className="font-medium">$ {viewTarget.salePrice.toLocaleString("es-CO")}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Valor instalación</span>
                <span className="font-medium">$ {viewTarget.installationPrice.toLocaleString("es-CO")}</span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <span className="font-semibold">Subtotal</span>
                <Badge variant="success" className="text-sm">
                  $ {viewTarget.subtotal.toLocaleString("es-CO")}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Estado</span>
                <Badge variant={viewTarget.downloaded ? "success" : "warning"} className="text-xs">
                  {viewTarget.downloaded ? "Visualizado" : "Pendiente"}
                </Badge>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ProformaBilling;
