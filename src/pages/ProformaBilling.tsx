import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import ExcelJS from "exceljs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Loader2, FileSpreadsheet, FileDown, Receipt } from "lucide-react";
import { generateProformaPdf, type ProformaLine } from "@/lib/pdf";
import type { Client } from "@/lib/types";

type EntryWithRelations = {
  id: string;
  title: string;
  reported_at: string;
  status: string;
  logbook_types: { name: string } | null;
  inventory_item_types: { name: string; sale_price: number } | null;
  logbook_entry_materials: { quantity_used: number }[];
};

const ALL = "all";

const ProformaBilling = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [clientId, setClientId] = useState<string>(ALL);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [lines, setLines] = useState<ProformaLine[]>([]);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);

  const clientsMap = new Map(clients.map((c) => [c.id, c.name]));

  useEffect(() => {
    supabase
      .from("clients")
      .select("id, name, contact_email")
      .order("name")
      .then(({ data, error }) => {
        if (error) toast.error("No se pudieron cargar los clientes");
        setClients((data as Client[] | null) ?? []);
        setLoading(false);
      });
  }, []);

  const generate = useCallback(async () => {
    if (clientId === ALL) {
      toast.error("Selecciona un cliente");
      return;
    }
    if (!dateFrom || !dateTo) {
      toast.error("Selecciona el rango de fechas");
      return;
    }
    setGenerating(true);
    const { data, error } = await supabase
      .from("logbook_entries")
      .select(
        "id, title, reported_at, status, logbook_types(name), inventory_item_types(name, sale_price), logbook_entry_materials(quantity_used)"
      )
      .eq("client_id", clientId)
      .in("status", ["resuelta", "validada"])
      .gte("reported_at", dateFrom)
      .lte("reported_at", `${dateTo}T23:59:59`)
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
      const unitPrice = e.inventory_item_types?.sale_price ?? 0;
      return {
        entryId: e.id,
        date: e.reported_at,
        title: e.title,
        logbookTypeName: e.logbook_types?.name ?? "—",
        inventoryTypeName: e.inventory_item_types?.name ?? "—",
        quantity,
        unitPrice,
        subtotal: quantity * unitPrice,
      };
    });
    setLines(computed);
    setGenerating(false);
    if (computed.length === 0) {
      toast.info("No hay bitácoras resueltas/validadas en el rango seleccionado");
    }
  }, [clientId, dateFrom, dateTo]);

  const grandTotal = lines.reduce((sum, l) => sum + l.subtotal, 0);

  const exportExcel = async () => {
    if (lines.length === 0) return;
    setExporting(true);
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = companyProfile?.legal_name ?? "Personal en Misión";
      const ws = wb.addWorksheet("Prefacturación", {
        properties: { defaultColWidth: 22 },
      });

      // Cabecera
      ws.mergeCells("A1:G1");
      ws.getCell("A1").value = "PREFACTURACIÓN";
      ws.getCell("A1").font = { size: 16, bold: true };
      ws.getCell("A1").alignment = { horizontal: "center" };

      ws.mergeCells("A2:G2");
      ws.getCell("A2").value = companyProfile?.legal_name ?? "";
      ws.getCell("A2").alignment = { horizontal: "center" };

      ws.getCell("A4").value = "Cliente:";
      ws.getCell("B4").value = clientsMap.get(clientId) ?? "—";
      ws.getCell("A5").value = "Desde:";
      ws.getCell("B5").value = dateFrom;
      ws.getCell("D5").value = "Hasta:";
      ws.getCell("E5").value = dateTo;
      ws.getCell("A6").value = "Generado:";
      ws.getCell("B6").value = new Date().toLocaleString("es-CO");

      // Tabla
      const headerRow = ws.getRow(8);
      const headers = ["Fecha", "Novedad", "Tipo bitácora", "Tipo inventario", "Cantidad", "Valor unit.", "Subtotal"];
      headers.forEach((h, i) => {
        const cell = headerRow.getCell(i + 1);
        cell.value = h;
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF124343" } };
        cell.alignment = { horizontal: "center" };
      });

      lines.forEach((l, idx) => {
        const r = ws.getRow(9 + idx);
        r.getCell(1).value = new Date(l.date).toLocaleDateString("es-CO");
        r.getCell(2).value = l.title;
        r.getCell(3).value = l.logbookTypeName;
        r.getCell(4).value = l.inventoryTypeName;
        r.getCell(5).value = l.quantity;
        r.getCell(6).value = l.unitPrice;
        r.getCell(6).numFmt = '"$"#,##0';
        r.getCell(7).value = l.subtotal;
        r.getCell(7).numFmt = '"$"#,##0';
      });

      // Total
      const totalRow = ws.getRow(9 + lines.length);
      totalRow.getCell(6).value = "TOTAL";
      totalRow.getCell(6).font = { bold: true };
      totalRow.getCell(7).value = grandTotal;
      totalRow.getCell(7).font = { bold: true };
      totalRow.getCell(7).numFmt = '"$"#,##0';

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `prefacturacion-${clientsMap.get(clientId) ?? "cliente"}-${dateFrom}_${dateTo}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Excel generado");
    } catch (err) {
      toast.error("No se pudo generar el Excel", { description: (err as Error).message });
    }
    setExporting(false);
  };

  const exportPdf = async () => {
    if (lines.length === 0) return;
    setExporting(true);
    try {
      await generateProformaPdf(
        {
          clientName: clientsMap.get(clientId) ?? "—",
          dateFrom,
          dateTo,
          generatedAt: new Date().toISOString(),
          lines,
          total: grandTotal,
        },
        companyProfile
      );
      toast.success("PDF generado");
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
          Genera una prefactura por cliente y rango de fechas, calculando los conceptos a partir de
          las bitácoras resueltas o validadas y el valor de venta del tipo de inventario asociado.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4">
        <div className="space-y-1">
          <Label className="text-xs">Cliente</Label>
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
          <Label className="text-xs">Desde</Label>
          <Input
            type="date"
            className="h-9 w-40"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Hasta</Label>
          <Input
            type="date"
            className="h-9 w-40"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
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
            <Button variant="outline" onClick={exportPdf} disabled={exporting}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              PDF
            </Button>
          </>
        )}
      </div>

      {lines.length > 0 && (
        <div className="rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Novedad</TableHead>
                <TableHead>Tipo bitácora</TableHead>
                <TableHead>Tipo inventario</TableHead>
                <TableHead className="text-right">Cant.</TableHead>
                <TableHead className="text-right">Valor unit.</TableHead>
                <TableHead className="text-right">Subtotal</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((l, i) => (
                <TableRow key={i}>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(l.date).toLocaleDateString("es-CO")}
                  </TableCell>
                  <TableCell className="font-medium">{l.title}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{l.logbookTypeName}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{l.inventoryTypeName}</TableCell>
                  <TableCell className="text-right">{l.quantity}</TableCell>
                  <TableCell className="text-right">$ {l.unitPrice.toLocaleString("es-CO")}</TableCell>
                  <TableCell className="text-right font-medium">
                    $ {l.subtotal.toLocaleString("es-CO")}
                  </TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell colSpan={6} className="text-right font-semibold">
                  TOTAL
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
      )}
    </div>
  );
};

export default ProformaBilling;
