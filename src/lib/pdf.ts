import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  DAYS_OF_WEEK,
  PAYROLL_STATUS_LABELS,
  PAYROLL_TYPE_LABELS,
  SPECIALTY_LABELS,
  type Assignment,
  type Client,
  type ClientContract,
  type CompanyProfile,
  type Employee,
  type PayrollEvent,
  type UniformDelivery,
} from "@/lib/types";

const BRAND_COLOR: [number, number, number] = [18, 67, 63]; // matches --primary (green) in HSL->RGB approx
const BRAND_SOFT: [number, number, number] = [235, 242, 240];
const ZEBRA_COLOR: [number, number, number] = [246, 248, 247];

function dayLabel(value: string) {
  return DAYS_OF_WEEK.find((d) => d.value === value)?.label ?? value;
}

function saveDoc(doc: jsPDF, fileName: string) {
  doc.save(fileName);
}

/** Loads an image URL (Supabase Storage public URL, etc.) into a base64 data URL usable by jsPDF. */
async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Draws the shared branded header. When a CompanyProfile is provided, renders the real company
 * name/NIT/logo instead of the generic document title only, so every generated document looks
 * like it belongs to the client's own company.
 */
function addHeader(
  doc: jsPDF,
  title: string,
  subtitle: string | undefined,
  company?: CompanyProfile | null,
  logoDataUrl?: string | null
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...BRAND_COLOR);
  doc.rect(0, 0, pageWidth, 30, "F");

  let textX = 14;
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, "PNG", 14, 5, 20, 20);
      textX = 38;
    } catch {
      // ignore malformed logo
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.text(company?.legal_name || title, textX, 12);
  doc.setFontSize(9);
  doc.text(company?.legal_name ? title : subtitle ?? "", textX, 18);
  if (company?.nit) {
    doc.text(`NIT: ${company.nit}`, textX, 24);
  } else if (subtitle && company?.legal_name) {
    doc.text(subtitle, textX, 24);
  }

  doc.setTextColor(20, 20, 20);
  return 38;
}

function addFooter(doc: jsPDF, company?: CompanyProfile | null) {
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setDrawColor(220, 220, 220);
    doc.line(14, pageHeight - 14, pageWidth - 14, pageHeight - 14);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    const left = company?.website_url || company?.email || "";
    doc.text(left, 14, pageHeight - 9);
    doc.text(
      `Generado el ${new Date().toLocaleDateString("es-CO")} · Página ${i} de ${pageCount}`,
      pageWidth - 14,
      pageHeight - 9,
      { align: "right" }
    );
  }
}

/** Renders a list of [label, value] pairs as a tidy 2-column-per-row matrix (grid theme). */
function drawMatrix(doc: jsPDF, startY: number, pairs: [string, string][]) {
  const body: string[][] = [];
  for (let i = 0; i < pairs.length; i += 2) {
    const [l1, v1] = pairs[i];
    const [l2, v2] = pairs[i + 1] ?? ["", ""];
    body.push([l1, v1, l2, v2]);
  }
  autoTable(doc, {
    startY,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 3, lineColor: [225, 225, 225], lineWidth: 0.2 },
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 42, fillColor: BRAND_SOFT },
      1: { cellWidth: 53 },
      2: { fontStyle: "bold", cellWidth: 42, fillColor: BRAND_SOFT },
      3: { cellWidth: 53 },
    },
    didParseCell: (data) => {
      if (data.column.index === 2 && data.cell.raw === "") {
        data.cell.styles.fillColor = [255, 255, 255];
      }
    },
  });
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

function addSectionTitle(doc: jsPDF, text: string, y: number) {
  doc.setFontSize(11);
  doc.setTextColor(...BRAND_COLOR);
  doc.text(text, 14, y);
  doc.setTextColor(20, 20, 20);
  return y + 5;
}

export async function generateContractPdf(
  contract: ClientContract,
  client: Client,
  addonNames: string[],
  company?: CompanyProfile | null
) {
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Proforma de Contrato de Servicios", client.name, company, logo);

  y = addSectionTitle(doc, "Datos del cliente", y + 2);
  y = drawMatrix(doc, y, [
    ["Cliente", client.name],
    ["NIT", client.nit ?? "—"],
    ["Contacto directo", client.contact_name ?? "—"],
    ["Celular", client.contact_mobile ?? "—"],
    ["Correo", client.contact_email ?? "—"],
    ["Dirección", client.address ?? "—"],
  ]);

  y = addSectionTitle(doc, "Condiciones del contrato", y + 8);
  y = drawMatrix(doc, y, [
    ["N.º de contrato", contract.contract_number ?? "—"],
    ["Tipo de servicio", SPECIALTY_LABELS[contract.service_type]],
    ["Vigencia", `${contract.start_date} → ${contract.end_date ?? "indefinido"}`],
    ["Personal pactado", contract.staff_count != null ? String(contract.staff_count) : "—"],
    [
      "Horario",
      contract.shift_start_time && contract.shift_end_time
        ? `${contract.shift_start_time.slice(0, 5)} - ${contract.shift_end_time.slice(0, 5)}`
        : "—",
    ],
    ["Días pactados", contract.days_of_week.length ? contract.days_of_week.map(dayLabel).join(", ") : "—"],
    [
      "Tarifa mensual",
      contract.monthly_rate != null ? `$ ${contract.monthly_rate.toLocaleString("es-CO")} COP` : "—",
    ],
    ["Estado", contract.status],
  ]);

  y += 8;
  if (addonNames.length > 0) {
    y = addSectionTitle(doc, "Valores agregados incluidos", y);
    autoTable(doc, {
      startY: y,
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 2.5 },
      body: addonNames.map((n) => [`• ${n}`]),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  if (contract.billing_terms) {
    y = addSectionTitle(doc, "Condiciones de facturación", y);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(contract.billing_terms, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 8;
  }

  if (contract.custom_clause_text) {
    y = addSectionTitle(doc, "Cláusulas particulares", y);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(contract.custom_clause_text, 180);
    doc.text(lines, 14, y);
  }

  addFooter(doc, company);
  saveDoc(doc, `contrato-${client.name.replace(/\s+/g, "_")}.pdf`);
}

export async function generateDeliveryPdf(
  delivery: UniformDelivery,
  employee: Employee,
  company?: CompanyProfile | null
) {
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Recibo de Entrega de Dotación", employee.full_name, company, logo);

  y = addSectionTitle(doc, "Datos de la entrega", y + 2);
  y = drawMatrix(doc, y, [
    ["Empleado", employee.full_name],
    ["Documento", employee.document_id],
    ["Periodo", delivery.period_label],
    ["Fecha programada", delivery.scheduled_date],
    ["Fecha de entrega", delivery.delivered_date ?? "—"],
    ["Cantidad", String(delivery.quantity)],
    ["Elementos entregados", delivery.items_description ?? "—"],
    ["Estado", delivery.status],
  ]);

  y += 10;
  y = addSectionTitle(doc, "Constancia de recibido", y);

  const [signatureData, photoData] = await Promise.all([
    delivery.signature_data,
    delivery.photo_url ? loadImageAsDataUrl(delivery.photo_url) : Promise.resolve(null),
  ]);

  const colWidth = 85;
  if (signatureData) {
    doc.setFontSize(9);
    doc.text("Firma de recibido:", 14, y);
    try {
      doc.addImage(signatureData, "PNG", 14, y + 3, colWidth, 40);
      doc.setDrawColor(200, 200, 200);
      doc.rect(14, y + 3, colWidth, 40);
    } catch {
      // ignore malformed signature image
    }
    doc.setFontSize(8);
    doc.text(delivery.signed_by_name ?? "", 14, y + 47);
    if (delivery.signed_at) {
      doc.text(new Date(delivery.signed_at).toLocaleString("es-CO"), 14, y + 52);
    }
  }

  if (photoData) {
    const photoX = 14 + colWidth + 8;
    doc.setFontSize(9);
    doc.text("Foto de la entrega:", photoX, y);
    try {
      doc.addImage(photoData, "JPEG", photoX, y + 3, colWidth, 40);
      doc.setDrawColor(200, 200, 200);
      doc.rect(photoX, y + 3, colWidth, 40);
    } catch {
      doc.setFontSize(8);
      doc.text("No se pudo cargar la imagen.", photoX, y + 20);
    }
  } else if (delivery.photo_url) {
    doc.setFontSize(8);
    doc.text("Foto de la entrega disponible en el sistema.", 14 + colWidth + 8, y + 20);
  }

  addFooter(doc, company);
  saveDoc(doc, `dotacion-${employee.full_name.replace(/\s+/g, "_")}-${delivery.period_label.replace(/\s+/g, "_")}.pdf`);
}

export function generateAssignmentsPdf(
  assignments: Assignment[],
  employeesMap: Map<string, Employee>,
  clientsMap: Map<string, Client>,
  company?: CompanyProfile | null
) {
  const doc = new jsPDF({ orientation: "landscape" });
  const y = addHeader(
    doc,
    "Programación de Personal",
    `Generado el ${new Date().toLocaleDateString("es-CO")}`,
    company
  );

  autoTable(doc, {
    startY: y,
    head: [["Empleado", "Cliente", "Servicio", "Horario", "Días", "Vigencia", "Estado"]],
    body: assignments.map((a) => [
      employeesMap.get(a.employee_id)?.full_name ?? "—",
      clientsMap.get(a.client_id)?.name ?? "—",
      SPECIALTY_LABELS[a.service_type],
      a.shift_start_time && a.shift_end_time
        ? `${a.shift_start_time.slice(0, 5)} - ${a.shift_end_time.slice(0, 5)}`
        : "—",
      a.days_of_week.length ? a.days_of_week.map(dayLabel).join(", ") : "—",
      `${a.start_date} → ${a.end_date ?? "indefinido"}`,
      a.status,
    ]),
    theme: "grid",
    headStyles: { fillColor: BRAND_COLOR, textColor: 255 },
    alternateRowStyles: { fillColor: ZEBRA_COLOR },
    styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
  });

  addFooter(doc, company);
  saveDoc(doc, `programacion-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function generatePayrollPdf(
  events: PayrollEvent[],
  employeesMap: Map<string, Employee>,
  company?: CompanyProfile | null
) {
  const doc = new jsPDF();
  const y = addHeader(
    doc,
    "Novedades de Nómina",
    `Generado el ${new Date().toLocaleDateString("es-CO")}`,
    company
  );

  autoTable(doc, {
    startY: y,
    head: [["Empleado", "Tipo", "Periodo", "Horas", "Estado"]],
    body: events.map((e) => [
      employeesMap.get(e.employee_id)?.full_name ?? "—",
      PAYROLL_TYPE_LABELS[e.type],
      `${e.start_date}${e.end_date ? ` → ${e.end_date}` : ""}`,
      e.hours != null ? String(e.hours) : "—",
      PAYROLL_STATUS_LABELS[e.status],
    ]),
    theme: "grid",
    headStyles: { fillColor: BRAND_COLOR, textColor: 255 },
    alternateRowStyles: { fillColor: ZEBRA_COLOR },
    styles: { fontSize: 9, lineColor: [225, 225, 225], lineWidth: 0.2 },
  });

  addFooter(doc, company);
  saveDoc(doc, `novedades-nomina-${new Date().toISOString().slice(0, 10)}.pdf`);
}
