import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import type { CompanyProfile, CompanyBankAccount, Client, Invoice, InvoiceLine, DianResolution } from "@/lib/types";
import { formatCOP, amountToWords } from "@/lib/billing";

interface InvoicePdfInput {
  invoice: Invoice;
  lines: InvoiceLine[];
  client: Client | undefined;
  company: CompanyProfile | null;
  resolution: DianResolution | undefined;
  bankAccounts: CompanyBankAccount[];
}

/** Genera la representación gráfica de la factura electrónica (PDF) con CUFE, QR y resolución. */
export async function generateInvoicePdf(input: InvoicePdfInput, preview = false): Promise<void> {
  const { invoice, lines, client, company, resolution, bankAccounts } = input;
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

  // ---- Pie de página: datos de la empresa ----
  const pageHeight = doc.internal.pageSize.getHeight();
  const footerBlockH = 170;
  let py = ty + 30;
  if (py + footerBlockH > pageHeight - margin) {
    doc.addPage();
    py = margin;
  }

  // Separador
  doc.setDrawColor(18, 67, 63);
  doc.setLineWidth(0.8);
  doc.line(margin, py, W - margin, py);
  py += 14;

  // Título de sección
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(18, 67, 63);
  doc.text(`INFORMACIÓN DE LA EMPRESA · ${company?.legal_name ?? ""}`.trim(), margin, py);
  doc.setTextColor(0, 0, 0);
  py += 14;

  const colGap = 16;
  const leftX = margin;
  const rightX = W / 2 + colGap;
  const colW = W / 2 - margin - colGap;

  // Renderiza "etiqueta: valor" con la etiqueta en negrita.
  const drawLabelValue = (label: string, value: string, x: number, y: number, maxW: number): number => {
    if (!value) return y;
    doc.setFont("helvetica", "bold");
    doc.text(label, x, y);
    const lw = doc.getTextWidth(label);
    doc.setFont("helvetica", "normal");
    doc.text(value, x + lw, y, { maxWidth: maxW - lw });
    return y + 11;
  };

  // Columna izquierda: cuentas bancarias, dirección, correos y teléfonos
  let ly = py;
  const payAccounts = bankAccounts.filter((a) => a.is_payment_account);
  const accounts = payAccounts.length > 0 ? payAccounts : bankAccounts;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text("Cuentas bancarias para pago", leftX, ly);
  ly += 11;
  doc.setFont("helvetica", "normal");
  if (accounts.length === 0) {
    doc.text("Sin cuentas registradas", leftX, ly);
    ly += 10;
  } else {
    for (const a of accounts) {
      doc.text(`${a.bank_name} · ${a.account_type} N.° ${a.account_number}`, leftX, ly, { maxWidth: colW });
      ly += 10;
    }
  }
  ly += 4;
  if (company?.address) ly = drawLabelValue("Dirección: ", company.address, leftX, ly, colW);
  if (company?.email) ly = drawLabelValue("Correo: ", company.email, leftX, ly, colW);

  const phones: string[] = [];
  if (company?.hr_phone) phones.push(`Recursos Humanos: ${company.hr_phone}`);
  if (company?.operations_phone) phones.push(`Operativa: ${company.operations_phone}`);
  if (company?.office_phone) phones.push(`Oficina: ${company.office_phone}`);
  if (phones.length > 0) {
    ly += 2;
    doc.setFont("helvetica", "bold");
    doc.text("Teléfonos:", leftX, ly);
    ly += 11;
    doc.setFont("helvetica", "normal");
    for (const p of phones) {
      doc.text(p, leftX, ly, { maxWidth: colW });
      ly += 10;
    }
  }

  // Columna derecha: firma del representante legal
  let ry = py + 6;
  let sigOk = false;
  if (company?.legal_rep_signature_url) {
    for (const fmt of ["PNG", "JPEG"] as const) {
      try {
        doc.addImage(company.legal_rep_signature_url, fmt, rightX, ry, 150, 40);
        sigOk = true;
        break;
      } catch { /* formato no compatible, se intenta el siguiente */ }
    }
  }
  ry += sigOk ? 46 : 30;
  // Línea de firma
  doc.setDrawColor(120);
  doc.setLineWidth(0.4);
  doc.line(rightX, ry, rightX + 170, ry);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(company?.legal_rep_name ?? "Representante legal", rightX, ry + 9, { maxWidth: 170 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6);
  doc.setTextColor(110);
  doc.text("Representante Legal", rightX, ry + 18);
  if (company?.website_url) {
    doc.text(company.website_url, rightX + 170, ry + 18, { align: "right" });
  }
  doc.setTextColor(0, 0, 0);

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
