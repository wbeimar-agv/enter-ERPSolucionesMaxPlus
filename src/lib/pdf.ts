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
  type Employee,
  type PayrollEvent,
  type UniformDelivery,
} from "@/lib/types";

const BRAND_COLOR: [number, number, number] = [18, 67, 63]; // matches --primary (green) in HSL->RGB approx

function addHeader(doc: jsPDF, title: string, subtitle?: string) {
  doc.setFillColor(...BRAND_COLOR);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 24, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.text(title, 14, 15);
  if (subtitle) {
    doc.setFontSize(9);
    doc.text(subtitle, 14, 21);
  }
  doc.setTextColor(20, 20, 20);
  return 32;
}

function dayLabel(value: string) {
  return DAYS_OF_WEEK.find((d) => d.value === value)?.label ?? value;
}

function saveDoc(doc: jsPDF, fileName: string) {
  doc.save(fileName);
}

export function generateContractPdf(
  contract: ClientContract,
  client: Client,
  addonNames: string[]
) {
  const doc = new jsPDF();
  let y = addHeader(doc, "Proforma de Contrato de Servicios", client.name);

  autoTable(doc, {
    startY: y,
    theme: "plain",
    styles: { fontSize: 10 },
    body: [
      ["Cliente", client.name],
      ["NIT", client.nit ?? "—"],
      ["Contacto directo", client.contact_name ?? "—"],
      ["Celular", client.contact_mobile ?? "—"],
      ["Correo", client.contact_email ?? "—"],
      ["Dirección", client.address ?? "—"],
      ["Número de contrato", contract.contract_number ?? "—"],
      ["Tipo de servicio", SPECIALTY_LABELS[contract.service_type]],
      ["Vigencia", `${contract.start_date} → ${contract.end_date ?? "indefinido"}`],
      ["Cantidad de personal pactado", contract.staff_count != null ? String(contract.staff_count) : "—"],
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
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 60 } },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  if (addonNames.length > 0) {
    doc.setFontSize(11);
    doc.text("Valores agregados incluidos:", 14, y);
    y += 6;
    doc.setFontSize(10);
    addonNames.forEach((name) => {
      doc.text(`• ${name}`, 18, y);
      y += 5;
    });
    y += 3;
  }

  if (contract.billing_terms) {
    doc.setFontSize(11);
    doc.text("Condiciones de facturación:", 14, y);
    y += 6;
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(contract.billing_terms, 180);
    doc.text(lines, 14, y);
    y += lines.length * 5 + 4;
  }

  if (contract.custom_clause_text) {
    doc.setFontSize(11);
    doc.text("Cláusulas particulares:", 14, y);
    y += 6;
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(contract.custom_clause_text, 180);
    doc.text(lines, 14, y);
  }

  saveDoc(doc, `contrato-${client.name.replace(/\s+/g, "_")}.pdf`);
}

export function generateDeliveryPdf(delivery: UniformDelivery, employee: Employee) {
  const doc = new jsPDF();
  let y = addHeader(doc, "Recibo de Entrega de Dotación", employee.full_name);

  autoTable(doc, {
    startY: y,
    theme: "plain",
    styles: { fontSize: 10 },
    body: [
      ["Empleado", employee.full_name],
      ["Documento", employee.document_id],
      ["Periodo", delivery.period_label],
      ["Fecha programada", delivery.scheduled_date],
      ["Fecha de entrega", delivery.delivered_date ?? "—"],
      ["Elementos entregados", delivery.items_description ?? "—"],
      ["Cantidad", String(delivery.quantity)],
      ["Estado", delivery.status],
    ],
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 60 } },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  if (delivery.signature_data) {
    doc.setFontSize(11);
    doc.text("Firma de recibido:", 14, y);
    try {
      doc.addImage(delivery.signature_data, "PNG", 14, y + 3, 60, 30);
    } catch {
      // ignore malformed signature image
    }
    doc.setFontSize(9);
    doc.text(delivery.signed_by_name ?? "", 14, y + 37);
  }

  if (delivery.photo_url) {
    doc.setFontSize(9);
    doc.text("Foto de la entrega disponible en el sistema.", 14, y + 46);
  }

  saveDoc(doc, `dotacion-${employee.full_name.replace(/\s+/g, "_")}-${delivery.period_label.replace(/\s+/g, "_")}.pdf`);
}

export function generateAssignmentsPdf(
  assignments: Assignment[],
  employeesMap: Map<string, Employee>,
  clientsMap: Map<string, Client>
) {
  const doc = new jsPDF({ orientation: "landscape" });
  const y = addHeader(doc, "Programación de Personal", `Generado el ${new Date().toLocaleDateString("es-CO")}`);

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
    headStyles: { fillColor: BRAND_COLOR },
    styles: { fontSize: 8 },
  });

  saveDoc(doc, `programacion-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function generatePayrollPdf(events: PayrollEvent[], employeesMap: Map<string, Employee>) {
  const doc = new jsPDF();
  const y = addHeader(doc, "Novedades de Nómina", `Generado el ${new Date().toLocaleDateString("es-CO")}`);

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
    headStyles: { fillColor: BRAND_COLOR },
    styles: { fontSize: 9 },
  });

  saveDoc(doc, `novedades-nomina-${new Date().toISOString().slice(0, 10)}.pdf`);
}
