import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import type { CompanyProfile, Client, Invoice, InvoiceLine, DianResolution } from "@/lib/types";
import { formatCOP, amountToWords } from "@/lib/billing";

interface InvoicePdfInput {
  invoice: Invoice;
  lines: InvoiceLine[];
  client: Client | undefined;
  company: CompanyProfile | null;
  resolution: DianResolution | undefined;
}

/** Genera la representación gráfica de la factura electrónica (PDF) con CUFE, QR y resolución. */
export async function generateInvoicePdf(input: InvoicePdfInput, preview = false): Promise<void> {
  const { invoice, lines, client, company, resolution } = input;
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth();
  const margin = 40;

  // Encabezado emisor
  if (company?.logo_url) {
    try {
      doc.addImage(company.logo_url, "PNG", margin, margin, 60, 30);
    } catch { /* ignore logo errors */ }
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(company?.legal_name ?? "—", margin + 70, margin + 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(`NIT: ${company?.nit ?? "—"}`, margin + 70, margin + 24);
  doc.text(company?.address ?? "", margin + 70, margin + 34);
  doc.text(`Software propio · ${company?.legal_name ?? ""}`, margin + 70, margin + 44);

  // Título
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("FACTURA ELECTRÓNICA DE VENTA", W - margin, margin + 12, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`N° ${invoice.number ?? "—"}`, W - margin, margin + 26, { align: "right" });
  doc.text(`Fecha: ${invoice.issue_date}`, W - margin, margin + 38, { align: "right" });
  if (invoice.due_date) doc.text(`Vence: ${invoice.due_date}`, W - margin, margin + 50, { align: "right" });

  // Resolución
  if (resolution) {
    doc.setFontSize(7);
    doc.text(
      `Res. DIAN ${resolution.resolution_number} de ${resolution.resolution_date ?? ""} · prefijo ${resolution.prefix} · rango ${resolution.range_from}-${resolution.range_to}`,
      margin, margin + 60
    );
  }

  // Adquirente
  let y = margin + 80;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("ADQUIRENTE", margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(client?.name ?? "—", margin, y + 12);
  doc.text(`Identificación: ${client?.nit ?? "—"}`, margin, y + 22);
  if (client?.contact_email) doc.text(`Correo: ${client.contact_email}`, margin, y + 32);

  // CUFE + QR
  if (invoice.cufe) {
    const qrData = invoice.cufe;
    const qrDataUrl = await QRCode.toDataURL(qrData, { margin: 0, width: 90 });
    doc.addImage(qrDataUrl, "PNG", W - margin - 70, y, 70, 70);
    doc.setFontSize(6);
    doc.text(`CUFE: ${invoice.cufe.slice(0, 32)}…`, W - margin - 70, y + 78, { maxWidth: 90 });
  }

  // Líneas
  y += 50;
  autoTable(doc, {
    startY: y,
    head: [["Código", "Descripción", "Cant.", "Vr. unitario", "Desc.", "Total"]],
    body: lines.map((l) => [
      l.standard_item_code ?? "—",
      l.concept_name,
      String(l.quantity),
      formatCOP(l.unit_price),
      formatCOP(l.discount),
      formatCOP(l.line_extension),
    ]),
    headStyles: { fillColor: [18, 67, 63], fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    margin: { left: margin, right: margin },
  });

  // @ts-expect-error lastAutoTable is added by the plugin
  let ty = (doc as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;
  const totals: [string, string][] = [
    ["Subtotal", formatCOP(invoice.subtotal)],
    ["Base gravable", formatCOP(invoice.base_gravable)],
    ["IVA", formatCOP(invoice.total_iva)],
    ["ReteFuente", formatCOP(invoice.total_retefuente)],
    ["ReteIVA", formatCOP(invoice.total_reteiva)],
    ["ReteICA", formatCOP(invoice.total_reteica)],
  ];
  doc.setFontSize(8);
  for (const [k, v] of totals) {
    doc.text(k, W - margin - 160, ty);
    doc.text(v, W - margin, ty, { align: "right" });
    ty += 13;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("TOTAL A PAGAR", W - margin - 160, ty + 2);
  doc.text(formatCOP(invoice.total_pagar), W - margin, ty + 2, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.text(amountToWords(invoice.total_pagar), margin, ty + 2);

  // Leyenda título valor
  ty += 28;
  doc.setFontSize(7);
  doc.text(
    "Esta factura electrónica de venta se expide como título valor de conformidad con los arts. 772 a 779 del Código de Comercio.",
    margin, ty, { maxWidth: W - margin * 2 }
  );

  if (invoice.notes) {
    ty += 16;
    doc.text(`Observaciones: ${invoice.notes}`, margin, ty, { maxWidth: W - margin * 2 });
  }

  if (preview) {
    window.open(doc.output("bloburl"), "_blank");
  } else {
    doc.save(`factura-${invoice.number ?? invoice.id.slice(0, 8)}.pdf`);
  }
}

/** Genera un paz y salvo / certificado de deuda en PDF para un cliente. */
export async function generatePazYSalvoPdf(
  client: Client,
  saldo: number,
  company: CompanyProfile | null,
  preview = false
): Promise<void> {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth();
  const margin = 56;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(saldo <= 0 ? "PAZ Y SALVO" : "CERTIFICADO DE DEUDA", W / 2, margin, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const lines = [
    `${company?.legal_name ?? ""} (NIT ${company?.nit ?? ""}) certifica que el cliente:`,
    `${client.name} (identificación ${client.nit ?? "—"})`,
    saldo <= 0
      ? "se encuentra a PAZ Y SALVO con todas sus obligaciones pendientes."
      : `presenta un saldo pendiente de ${formatCOP(saldo)}.`,
    "",
    `Emitido el ${new Date().toLocaleDateString("es-CO")}.`,
  ];
  let y = margin + 40;
  for (const l of lines) {
    doc.text(l, W / 2, y, { align: "center" });
    y += 18;
  }
  if (preview) window.open(doc.output("bloburl"), "_blank");
  else doc.save(`paz-y-salvo-${client.nit ?? client.id.slice(0, 8)}.pdf`);
}
