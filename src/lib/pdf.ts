import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import {
  DAYS_OF_WEEK,
  MEMO_STATUS_LABELS,
  PAYROLL_STATUS_LABELS,
  PAYROLL_TYPE_LABELS,
  SPECIALTY_LABELS,
  CONTRACT_STATUS_LABELS,
  DELIVERY_STATUS_LABELS,
  INTERVIEW_STATUS_LABELS,
  EDUCATION_LEVEL_LABELS,
  QUOTE_STATUS_LABELS,
  PERMISSION_REQUEST_STATUS_LABELS,
  AUDIT_ACTION_LABELS,
  AUDIT_TABLE_LABELS,
  type Assignment,
  type AuditLog,
  type Client,
  type ClientContract,
  type CompanyBankAccount,
  type CompanyProfile,
  type Employee,
  type EmployeeContract,
  type Interview,
  type InterviewAnswer,
  type InterviewQuestion,
  type InterviewQuestionOption,
  type EducationLevel,
  type LogbookEntry,
  type Memo,
  type MemoCommitment,
  type PayrollEvent,
  type PayrollRunLine,
  type PermissionRequest,
  type PermissionType,
  type Quote,
  type ShiftType,
  type UniformDelivery,
  type ClientDeliveryAct,
  type ItemCondition,
  DELIVERY_MODE_LABELS,
  ITEM_CONDITION_LABELS,
  type SgsstSurvey,
  type SgsstSurveyQuestion,
  type SgsstSurveyOption,
  type SgsstSurveyAnswer,
  type SgsstRespondentReportRow,
  type SgsstEmployeeSurveySummary,
  SGSST_QUESTION_TYPE_LABELS,
} from "@/lib/types";
import { computeAge, computeTenure } from "@/lib/date-utils";

/** Traduce el valor interno de education_level a su etiqueta legible. */
function educationLevelLabel(level: string | null | undefined): string {
  if (!level) return "—";
  return EDUCATION_LEVEL_LABELS[level as keyof typeof EDUCATION_LEVEL_LABELS] ?? level;
}

type RGB = [number, number, number];

const DEFAULT_BRAND_COLOR: RGB = [18, 67, 63]; // matches --primary (green) in HSL->RGB approx

/** Valor agregado (addon) con foto opcional, pasado a los PDF de cotización y contrato. */
export type PdfAddon = { name: string; photo_url?: string | null };

function dayLabel(value: string) {
  return DAYS_OF_WEEK.find((d) => d.value === value)?.label ?? value;
}

/**
 * Cuando es true, las funciones generate*Pdf abren el PDF en una pestaña nueva
 * (vista previa) en lugar de descargarlo. Se gestiona mediante runPdfAction().
 */
let pdfPreviewMode = false;

/** Abre un documento jsPDF en una pestaña nueva del navegador (vista previa). */
export function previewDoc(doc: jsPDF) {
  const url = doc.output("bloburl") as unknown as string;
  window.open(url, "_blank", "noopener,noreferrer");
}

/**
 * Ejecuta una acción de PDF (generate* / save) en modo vista previa o descarga.
 * Aisla el modo para que acciones concurrentes no interfieran entre sí: usar
 * `runPdfAction(() => generateX(...), true)` para el botón "Ver" y `false` (o
 * llamar directamente a generateX) para "Descargar".
 */
export async function runPdfAction<T>(fn: () => Promise<T>, preview: boolean): Promise<T> {
  const previous = pdfPreviewMode;
  pdfPreviewMode = preview;
  try {
    return await fn();
  } finally {
    pdfPreviewMode = previous;
  }
}

function saveDoc(doc: jsPDF, fileName: string) {
  if (pdfPreviewMode) {
    previewDoc(doc);
  } else {
    doc.save(fileName);
  }
}

function hexToRgb(hex: string): RGB | null {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!match) return null;
  return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}

function lighten([r, g, b]: RGB, amount: number): RGB {
  return [
    Math.round(r + (255 - r) * amount),
    Math.round(g + (255 - g) * amount),
    Math.round(b + (255 - b) * amount),
  ];
}

interface DocColors {
  brand: RGB;
  soft: RGB;
  zebra: RGB;
}

/** Resolves the document color palette from the company's configured header color, if any. */
function resolveColors(company?: CompanyProfile | null): DocColors {
  const brand = (company?.header_color && hexToRgb(company.header_color)) || DEFAULT_BRAND_COLOR;
  return {
    brand,
    soft: lighten(brand, 0.9),
    zebra: lighten(brand, 0.95),
  };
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

/** Picks the jsPDF image format from a data URL's MIME prefix (PNG vs JPEG). */
function imageFormatFromDataUrl(dataUrl: string): "PNG" | "JPEG" {
  return dataUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
}

/**
 * Resuelve un valor de firma almacenado en el contrato a una data URL base64
 * renderizable por jsPDF. El valor puede ser ya una data URL (firma dibujada en
 * el pad) o una URL pública (la firma registrada en "Mi empresa", capturada al
 * momento de firmar). Al cargar la URL al generar el PDF, se preserva la firma
 * del representante legal que firmó el contrato en su momento, aunque la firma
 * registrada de la empresa cambie después (cada carga de firma genera una ruta
 * única en storage, así que los contratos viejos conservan su firma original).
 */
async function resolveSignatureImage(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;
  if (value.startsWith("data:")) return value;
  if (/^https?:\/\//.test(value)) return await loadImageAsDataUrl(value);
  return value;
}

/**
 * Obtiene las dimensiones naturales de una imagen a partir de su data URL, para
 * poder escalarla preservando el aspect ratio y evitar que se recorte ("moche").
 */
function getImageNaturalSize(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || img.width, h: img.naturalHeight || img.height });
    img.onerror = () => resolve({ w: 0, h: 0 });
    img.src = dataUrl;
  });
}

/**
 * Calcula el ancho y alto que una imagen debe ocupar para caber dentro de un
 * recuadro de máximo `maxW` x `maxH`, preservando el aspect ratio (sin recortar).
 */
function fitWithin(naturalW: number, naturalH: number, maxW: number, maxH: number): { w: number; h: number } {
  if (!naturalW || !naturalH) return { w: maxW, h: maxH };
  const ratio = Math.min(maxW / naturalW, maxH / naturalH);
  return { w: Math.round(naturalW * ratio), h: Math.round(naturalH * ratio) };
}

/**
 * Draws the "Valores agregados incluidos" grid with a small photo per row. Mirrors the
 * services table style; the first column holds the thumbnail (drawn via didDrawCell) and
 * the second the addon name, so every value-added service shows its reference image.
 */
async function drawAddonsTable(
  doc: jsPDF,
  startY: number,
  addons: PdfAddon[],
  colors: DocColors
): Promise<number> {
  const photos = await Promise.all(
    addons.map((a) => (a.photo_url ? loadImageAsDataUrl(a.photo_url) : Promise.resolve(null)))
  );
  autoTable(doc, {
    startY,
    theme: "grid",
    head: [["Foto", "Valor agregado"]],
    headStyles: { fillColor: colors.brand, textColor: 255, halign: "left" },
    styles: { fontSize: 9, cellPadding: 2.5, minCellHeight: 14, valign: "middle" },
    columnStyles: { 0: { cellWidth: 18, halign: "center" }, 1: { cellWidth: "auto" } },
    body: addons.map((a) => ["", a.name]),
    didDrawCell: (data) => {
      if (data.section !== "body" || data.column.index !== 0) return;
      const imgData = photos[data.row.index];
      if (!imgData) return;
      const imgW = 12;
      const imgH = 12;
      const x = data.cell.x + (data.cell.width - imgW) / 2;
      const cellY = data.cell.y + (data.cell.height - imgH) / 2;
      try {
        doc.addImage(imgData, imageFormatFromDataUrl(imgData), x, cellY, imgW, imgH, undefined, "FAST");
      } catch {
        // ignore malformed addon image
      }
    },
  });
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

/**
 * Draws the shared branded header. When a CompanyProfile is provided, renders the real company
 * name/NIT/logo instead of the generic document title only, so every generated document looks
 * like it belongs to the client's own company. The header background uses the company's
 * configured color when set.
 */
function addHeader(
  doc: jsPDF,
  title: string,
  subtitle: string | undefined,
  colors: DocColors,
  company?: CompanyProfile | null,
  logoDataUrl?: string | null
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...colors.brand);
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
function drawMatrix(doc: jsPDF, startY: number, pairs: [string, string][], colors: DocColors) {
  const body: string[][] = [];
  for (let i = 0; i < pairs.length; i += 2) {
    const [l1, v1] = pairs[i];
    const [l2, v2] = pairs[i + 1] ?? ["", ""];
    body.push([l1, v1, l2, v2]);
  }
  autoTable(doc, {
    startY,
    body,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 3, lineColor: [225, 225, 225], lineWidth: 0.2 },
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 40, fillColor: colors.soft },
      1: { cellWidth: 51 },
      2: { fontStyle: "bold", cellWidth: 40, fillColor: colors.soft },
      3: { cellWidth: 51 },
    },
    didParseCell: (data) => {
      if (data.column.index === 2 && data.cell.raw === "") {
        data.cell.styles.fillColor = [255, 255, 255];
      }
    },
  });
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

function addSectionTitle(doc: jsPDF, text: string, y: number, colors: DocColors) {
  doc.setFontSize(11);
  doc.setTextColor(...colors.brand);
  doc.text(text, 14, y);
  doc.setTextColor(20, 20, 20);
  return y + 5;
}

/** Prints the "Datos para el pago" section: company legal name/NIT + bank accounts table. */
function drawPaymentInfoSection(
  doc: jsPDF,
  y: number,
  colors: DocColors,
  company: CompanyProfile | null | undefined,
  bankAccounts: CompanyBankAccount[]
): number {
  const hasCompanyData = !!(company?.legal_name || company?.nit);
  const hasAccounts = (bankAccounts ?? []).length > 0;
  if (!hasCompanyData && !hasAccounts) return y;
  y = ensureSpace(doc, y, 40);
  y = addSectionTitle(doc, "Datos para el pago", y, colors);
  if (hasCompanyData) {
    const pairs: [string, string][] = [];
    if (company?.legal_name) pairs.push(["Razón social", company.legal_name]);
    if (company?.nit) pairs.push(["NIT", company.nit]);
    y = drawMatrix(doc, y, pairs, colors);
  }
  if (hasAccounts) {
    autoTable(doc, {
      startY: y,
      head: [["Banco", "Tipo de cuenta", "Número de cuenta"]],
      body: bankAccounts.map((a) => [a.bank_name, a.account_type || "—", a.account_number]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  }
  return y + 8;
}

/** Draws two signature blocks side by side (left = rep/first signer, right = counterpart/second signer). */
async function drawContractSignatures(
  doc: jsPDF,
  y: number,
  counterpartLabel: string,
  repSignature: string | null,
  repName: string | null,
  repSignedAt: string | null,
  counterpartSignature: string | null,
  counterpartName: string | null,
  counterpartSignedAt: string | null,
  colors: DocColors,
  repLabel = "Representante legal de la empresa:"
) {
  y = addSectionTitle(doc, "Firmas", y, colors);
  const colWidth = 85;
  const boxHeight = 32;

  doc.setFontSize(9);
  doc.text(repLabel, 14, y);
  doc.setDrawColor(200, 200, 200);
  doc.rect(14, y + 3, colWidth, boxHeight);
  const repSigData = await resolveSignatureImage(repSignature);
  if (repSigData) {
    try {
      doc.addImage(repSigData, imageFormatFromDataUrl(repSigData), 16, y + 5, colWidth - 4, boxHeight - 4);
    } catch {
      // ignore malformed signature image
    }
  }
  doc.setFontSize(8);
  doc.text(repName ?? "", 14, y + boxHeight + 8);
  if (repSignedAt) {
    doc.text(new Date(repSignedAt).toLocaleString("es-CO"), 14, y + boxHeight + 13);
  }

  const counterpartX = 14 + colWidth + 8;
  doc.setFontSize(9);
  doc.text(`Firma de ${counterpartLabel.toLowerCase()}:`, counterpartX, y);
  doc.rect(counterpartX, y + 3, colWidth, boxHeight);
  const counterSigData = await resolveSignatureImage(counterpartSignature);
  if (counterSigData) {
    try {
      doc.addImage(counterSigData, imageFormatFromDataUrl(counterSigData), counterpartX + 2, y + 5, colWidth - 4, boxHeight - 4);
    } catch {
      // ignore malformed signature image
    }
  }
  doc.setFontSize(8);
  doc.text(counterpartName ?? "", counterpartX, y + boxHeight + 8);
  if (counterpartSignedAt) {
    doc.text(new Date(counterpartSignedAt).toLocaleString("es-CO"), counterpartX, y + boxHeight + 13);
  }

  return y + boxHeight + 20;
}

/**
 * Bloque de firmas del contrato de cliente: recuadros de firma lado a lado
 * (empresa | cliente) con los datos del firmante DEBAJO de cada firma (rol,
 * nombre, cédula del representante legal del cliente y fecha) y la selfie de
 * protocolización del cliente debajo, centrada. Pagina automáticamente para
 * evitar cortes al final de la página.
 */
async function drawClientContractSignatures(
  doc: jsPDF,
  y: number,
  contract: ClientContract,
  client: Client,
  company: CompanyProfile | null | undefined,
  colors: DocColors
): Promise<number> {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const estimated = 18 + 30 + 26 + 42;
  if (y + estimated > pageHeight - 18) {
    doc.addPage();
    y = 20;
  }

  y = addSectionTitle(doc, "Firmas", y, colors);
  const colWidth = 85;
  const boxHeight = 30;
  const gap = 8;
  const leftX = 14;
  const rightX = leftX + colWidth + gap;

  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.3);
  doc.rect(leftX, y, colWidth, boxHeight);
  doc.rect(rightX, y, colWidth, boxHeight);
  doc.setFontSize(7);
  doc.setTextColor(170, 170, 170);
  doc.text("Firma", leftX + colWidth / 2, y + 4, { align: "center" });
  doc.text("Firma", rightX + colWidth / 2, y + 4, { align: "center" });

  const repSigData = await resolveSignatureImage(contract.company_rep_signature_data);
  if (repSigData) {
    try {
      doc.addImage(repSigData, imageFormatFromDataUrl(repSigData), leftX + 2, y + 6, colWidth - 4, boxHeight - 8);
    } catch {
      /* firma malformada */
    }
  }
  const counterSigData = await resolveSignatureImage(contract.counterpart_signature_data);
  if (counterSigData) {
    try {
      doc.addImage(counterSigData, imageFormatFromDataUrl(counterSigData), rightX + 2, y + 6, colWidth - 4, boxHeight - 8);
    } catch {
      /* firma malformada */
    }
  }

  // Datos del firmante DEBAJO de cada recuadro.
  const dy = y + boxHeight + 5;
  doc.setTextColor(70, 70, 70);
  doc.setFontSize(8);

  // Empresa (izquierda)
  doc.setFont("helvetica", "bold");
  doc.text("Representante legal de la empresa", leftX, dy);
  doc.setFont("helvetica", "normal");
  doc.text(contract.company_rep_signed_by_name ?? company?.legal_rep_name ?? "—", leftX, dy + 5);
  if (contract.company_rep_signed_at) {
    doc.text(`Fecha: ${new Date(contract.company_rep_signed_at).toLocaleString("es-CO")}`, leftX, dy + 10);
  }

  // Cliente (derecha)
  doc.setFont("helvetica", "bold");
  doc.text("Representante legal del cliente", rightX, dy);
  doc.setFont("helvetica", "normal");
  const clientName = contract.counterpart_signed_by_name ?? client.legal_rep_name ?? client.contact_name ?? "—";
  doc.text(clientName, rightX, dy + 5);
  let lineOff = 10;
  if (client.legal_rep_document_id) {
    doc.text(`C.C.: ${client.legal_rep_document_id}`, rightX, dy + lineOff);
    lineOff += 5;
  }
  if (contract.counterpart_signed_at) {
    doc.text(`Fecha: ${new Date(contract.counterpart_signed_at).toLocaleString("es-CO")}`, rightX, dy + lineOff);
    lineOff += 5;
  }

  doc.setTextColor(20, 20, 20);
  let afterY = dy + Math.max(15, lineOff);

  // Selfie de protocolización del cliente (debajo, centrada).
  const photoData = contract.counterpart_photo_url ? await loadImageAsDataUrl(contract.counterpart_photo_url) : null;
  if (photoData) {
    if (afterY + 42 > pageHeight - 15) {
      doc.addPage();
      afterY = 20;
    }
    const pw = 30;
    const ph = 36;
    const px = (pageWidth - pw) / 2;
    try {
      const natural = await getImageNaturalSize(photoData);
      const fitted = fitWithin(natural.w, natural.h, pw - 2, ph - 2);
      doc.setDrawColor(210, 210, 210);
      doc.rect(px, afterY, pw, ph);
      doc.addImage(
        photoData,
        imageFormatFromDataUrl(photoData),
        px + (pw - fitted.w) / 2,
        afterY + (ph - fitted.h) / 2,
        fitted.w,
        fitted.h
      );
    } catch {
      /* foto malformada */
    }
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text("Foto de protocolización — representante legal del cliente", pageWidth / 2, afterY + ph + 4, { align: "center" });
    doc.setTextColor(20, 20, 20);
    afterY += ph + 10;
  }

  return afterY;
}

interface CommitmentSigner {
  label: string;
  signature: string | null;
  name: string | null;
  signedAt: string | null;
}

/**
 * Draws the signature block for a memo commitment act. Renders two columns
 * (employee + employer) when there is no witness, or three narrower columns
 * when a witness is present, so the layout never leaves a broken empty gap.
 */
function drawCommitmentSignatures(
  doc: jsPDF,
  y: number,
  signers: CommitmentSigner[],
  colors: DocColors
) {
  const active = signers.filter((s) => s.name || s.signature);
  if (active.length === 0) return y;
  y = addSectionTitle(doc, "Firmas", y, colors);

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const gap = 6;
  const usableWidth = pageWidth - margin * 2;
  const colWidth = (usableWidth - gap * (active.length - 1)) / active.length;
  const boxHeight = 30;

  doc.setFontSize(8.5);
  let x = margin;
  for (const signer of active) {
    doc.text(signer.label, x, y);
    doc.setDrawColor(200, 200, 200);
    doc.rect(x, y + 3, colWidth, boxHeight);
    if (signer.signature) {
      try {
        doc.addImage(signer.signature, "PNG", x + 2, y + 5, colWidth - 4, boxHeight - 4);
      } catch {
        // ignore malformed signature image
      }
    }
    doc.setFontSize(7.5);
    doc.text(signer.name ?? "", x, y + boxHeight + 7);
    if (signer.signedAt) {
      doc.text(new Date(signer.signedAt).toLocaleString("es-CO"), x, y + boxHeight + 12);
    }
    doc.setFontSize(8.5);
    x += colWidth + gap;
  }

  return y + boxHeight + 18;
}

/** Draws a signature box and, when present, a photo box side by side (used by deliveries). */
async function drawSignatureAndPhotoRow(doc: jsPDF, y: number, delivery: UniformDelivery): Promise<number> {
  if (!delivery.signature_data && !delivery.photo_url) return y;
  const photoData = delivery.photo_url ? await loadImageAsDataUrl(delivery.photo_url) : null;
  const boxW = 60;
  const boxH = 28;
  if (delivery.signature_data) {
    doc.setFontSize(7.5);
    doc.text("Firma:", 14, y);
    doc.setDrawColor(210, 210, 210);
    doc.rect(14, y + 2, boxW, boxH);
    try {
      doc.addImage(delivery.signature_data, "PNG", 15, y + 3, boxW - 2, boxH - 2);
    } catch {
      // ignore
    }
  }
  if (photoData) {
    const photoX = 14 + boxW + 6;
    doc.setFontSize(7.5);
    doc.text("Foto de entrega:", photoX, y);
    doc.rect(photoX, y + 2, boxW, boxH);
    try {
      doc.addImage(photoData, "JPEG", photoX + 1, y + 3, boxW - 2, boxH - 2);
    } catch {
      // ignore
    }
  }
  return y + boxH + 8;
}

function ensureSpace(doc: jsPDF, y: number, needed = 50) {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + needed > pageHeight - 22) {
    doc.addPage();
    return 20;
  }
  return y;
}

/**
 * Dibuja la firma del Coordinador de Recursos Humanos al final de un PDF de empleado.
 * Se usa en todos los documentos de empleados (certificado laboral, aceptación de
 * renuncia, hoja de vida, carta de presentación, carta de apertura de nómina, acta
 * de compromiso, recibo de nómina, acta de entrega de dotación), excepto en el
 * contrato y sus otrosíes (anexos).
 *
 * - Carga la imagen desde `company.rrhh_coordinator_signature_url`.
 * - Debajo dibuja la línea de firma y el rótulo "Coordinador(a) de Recursos Humanos".
 * - Garantiza el espacio mínimo (60pt) antes de dibujar, agregando una nueva página si hace falta.
 * - Devuelve la posición Y después del bloque.
 */
async function drawRrhhCoordinatorSignature(
  doc: jsPDF,
  y: number,
  company?: CompanyProfile | null,
  align: "left" | "center" = "left"
): Promise<number> {
  const sigUrl = company?.rrhh_coordinator_signature_url;
  if (!sigUrl) return y;
  const signatureData = await loadImageAsDataUrl(sigUrl);
  if (!signatureData) return y;

  y = ensureSpace(doc, y, 60);
  const sigW = 70;
  const sigH = 24;
  const pageWidth = doc.internal.pageSize.getWidth();
  const sigX = align === "center" ? (pageWidth - sigW) / 2 : 14;

  try {
    doc.addImage(signatureData, imageFormatFromDataUrl(signatureData), sigX, y, sigW, sigH);
  } catch {
    // ignore malformed signature image
    return y + sigH + 4;
  }
  y += sigH + 1;

  const lineW = 90;
  const lineX = align === "center" ? (pageWidth - lineW) / 2 : 14;
  doc.setDrawColor(200, 200, 200);
  doc.line(lineX, y, lineX + lineW, y);
  y += 4;

  // Rótulo del cargo + nombre del coordinador (si está configurado).
  const roleLabel = "Coordinador(a) de Recursos Humanos";
  const coordName = company?.rrhh_coordinator_name?.trim();
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  doc.setFont("helvetica", "bold");
  if (coordName) {
    doc.text(coordName, align === "center" ? pageWidth / 2 : sigX, y, {
      align: align === "center" ? "center" : "left",
    });
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(110, 110, 110);
    doc.text(roleLabel, align === "center" ? pageWidth / 2 : sigX, y, {
      align: align === "center" ? "center" : "left",
    });
  } else {
    doc.text(roleLabel, align === "center" ? pageWidth / 2 : sigX, y, {
      align: align === "center" ? "center" : "left",
    });
  }
  y += 4;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  if (company?.legal_name) {
    doc.text(company.legal_name, align === "center" ? pageWidth / 2 : sigX, y, {
      align: align === "center" ? "center" : "left",
    });
  }
  return y;
}

/**
 * Dibuja la firma del Coordinador Jurídico al final de un PDF. Carga la imagen
 * desde `company.company_legal_signature_url` e imprime debajo el rótulo del
 * cargo junto con `company.legal_coordinator_name` (cuando esté configurado).
 * Devuelve la posición Y después del bloque (sin cambios si no hay firma).
 */
async function drawLegalCoordinatorSignature(
  doc: jsPDF,
  y: number,
  company?: CompanyProfile | null,
  align: "left" | "center" = "left"
): Promise<number> {
  const sigUrl = company?.company_legal_signature_url;
  if (!sigUrl) return y;
  const signatureData = await loadImageAsDataUrl(sigUrl);
  if (!signatureData) return y;

  y = ensureSpace(doc, y, 60);
  const sigW = 70;
  const sigH = 24;
  const pageWidth = doc.internal.pageSize.getWidth();
  const sigX = align === "center" ? (pageWidth - sigW) / 2 : 14;

  try {
    doc.addImage(signatureData, imageFormatFromDataUrl(signatureData), sigX, y, sigW, sigH);
  } catch {
    // ignore malformed signature image
    return y + sigH + 4;
  }
  y += sigH + 1;

  const lineW = 90;
  const lineX = align === "center" ? (pageWidth - lineW) / 2 : 14;
  doc.setDrawColor(200, 200, 200);
  doc.line(lineX, y, lineX + lineW, y);
  y += 4;

  const roleLabel = "Coordinador(a) Jurídico(a)";
  const coordName = company?.legal_coordinator_name?.trim();
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  doc.setFont("helvetica", "bold");
  if (coordName) {
    doc.text(coordName, align === "center" ? pageWidth / 2 : sigX, y, {
      align: align === "center" ? "center" : "left",
    });
    y += 4;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(110, 110, 110);
    doc.text(roleLabel, align === "center" ? pageWidth / 2 : sigX, y, {
      align: align === "center" ? "center" : "left",
    });
  } else {
    doc.text(roleLabel, align === "center" ? pageWidth / 2 : sigX, y, {
      align: align === "center" ? "center" : "left",
    });
  }
  y += 4;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  if (company?.legal_name) {
    doc.text(company.legal_name, align === "center" ? pageWidth / 2 : sigX, y, {
      align: align === "center" ? "center" : "left",
    });
  }
  return y;
}

function drawWrappedText(
  doc: jsPDF,
  y: number,
  text: string,
  colors: DocColors,
  maxWidth = 180,
  lineHeight = 4.5
) {
  doc.setFontSize(9);
  doc.setTextColor(20, 20, 20);
  const lines = doc.splitTextToSize(text, maxWidth);
  for (const line of lines) {
    y = ensureSpace(doc, y, lineHeight + 2);
    doc.text(line, 14, y);
    y += lineHeight;
  }
  return y;
}

/**
 * Inserta la foto del cliente centrada debajo del header. Devuelve la
 * posición Y después de la foto (o Y sin cambios si no hay foto).
 * La foto se dibuja con un tamaño moderado (35×35) para no descuadrar el layout.
 */
async function addClientPhoto(
  doc: jsPDF,
  y: number,
  clientPhotoUrl: string | null | undefined
): Promise<number> {
  if (!clientPhotoUrl) return y;
  const photoData = await loadImageAsDataUrl(clientPhotoUrl);
  if (!photoData) return y;
  const pageWidth = doc.internal.pageSize.getWidth();
  const photoW = 35;
  const photoH = 35;
  const photoX = (pageWidth - photoW) / 2;
  try {
    doc.addImage(photoData, imageFormatFromDataUrl(photoData), photoX, y, photoW, photoH);
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.3);
    doc.rect(photoX, y, photoW, photoH);
  } catch {
    // ignore malformed photo
  }
  return y + photoH + 4;
}

export async function buildContractPdf(
  contract: ClientContract,
  client: Client,
  addons: PdfAddon[],
  company?: CompanyProfile | null,
  serviceLines?: {
    serviceTypeName: string;
    staffCount: number;
    unitRate: number;
    shiftStartTime?: string | null;
    shiftEndTime?: string | null;
    daysOfWeek?: string[];
    flexibleSchedule?: boolean;
  }[],
  bankAccounts?: CompanyBankAccount[]
): Promise<jsPDF> {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Proforma de Contrato de Servicios", client.name, colors, company, logo);

  // Foto del cliente centrada debajo del header
  y = await addClientPhoto(doc, y + 2, client.photo_url);

  y = addSectionTitle(doc, "Contratante", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Cliente", client.name],
      ["NIT", client.nit ?? "—"],
      ["Contacto directo", client.contact_name ?? "—"],
      ["Celular", client.contact_mobile ?? "—"],
      ["Correo", client.contact_email ?? "—"],
      ["Dirección", client.address ?? "—"],
    ],
    colors
  );

  y = addSectionTitle(doc, "Contratista", y + 8, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Razón social", company?.legal_name ?? "—"],
      ["NIT", company?.nit ?? "—"],
      ["Dirección", company?.address ?? "—"],
      ["Representante legal", company?.legal_rep_name ?? "—"],
    ],
    colors
  );

  y = addSectionTitle(doc, "Condiciones del contrato", y + 8, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["N.º de contrato", contract.contract_number ?? "—"],
      ["Fecha inicio", contract.start_date],
      ["Fecha fin", contract.end_date ?? "Indefinido"],
      ["Personal pactado", contract.staff_count != null ? String(contract.staff_count) : "—"],
      [
        "Tarifa mensual",
        contract.monthly_rate != null ? `$ ${contract.monthly_rate.toLocaleString("es-CO")} COP` : "—",
      ],
      ["Estado", contract.status],
    ],
    colors
  );

  y += 8;
  if (serviceLines && serviceLines.length > 0) {
    y = addSectionTitle(doc, "Servicios contratados", y, colors);
    autoTable(doc, {
      startY: y,
      head: [["Tipo de servicio", "Cantidad", "Horario", "Días", "Tarifa unitaria", "Subtotal"]],
      body: serviceLines.map((s) => [
        s.serviceTypeName,
        String(s.staffCount),
        s.flexibleSchedule
          ? "Horario flexible"
          : s.shiftStartTime && s.shiftEndTime
          ? `${s.shiftStartTime.slice(0, 5)} - ${s.shiftEndTime.slice(0, 5)}`
          : "—",
        s.daysOfWeek && s.daysOfWeek.length > 0 ? s.daysOfWeek.map(dayLabel).join(", ") : "—",
        `$ ${s.unitRate.toLocaleString("es-CO")}`,
        `$ ${(s.unitRate * s.staffCount).toLocaleString("es-CO")}`,
      ]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  if (addons.length > 0) {
    y = addSectionTitle(doc, "Valores agregados incluidos", y, colors);
    y = await drawAddonsTable(doc, y, addons, colors);
    y += 8;
  }

  if (contract.billing_terms) {
    y = ensureSpace(doc, y, 15);
    y = addSectionTitle(doc, "Condiciones de facturación", y, colors);
    y = drawWrappedText(doc, y, contract.billing_terms, colors);
    y += 8;
  }

  if (contract.custom_clause_text) {
    y = ensureSpace(doc, y, 15);
    y = addSectionTitle(doc, "Cláusulas particulares", y, colors);
    y = drawWrappedText(doc, y, contract.custom_clause_text, colors);
    y += 10;
  }

  y = drawPaymentInfoSection(doc, y, colors, company, bankAccounts ?? []);

  if (contract.company_rep_signature_data || contract.counterpart_signature_data || contract.counterpart_photo_url) {
    y = await drawClientContractSignatures(doc, y, contract, client, company, colors);
  }

  addFooter(doc, company);
  return doc;
}

/** Generates and downloads the client contract PDF directly (browser download). */
export async function generateContractPdf(
  contract: ClientContract,
  client: Client,
  addons: PdfAddon[],
  company?: CompanyProfile | null,
  serviceLines?: {
    serviceTypeName: string;
    staffCount: number;
    unitRate: number;
    shiftStartTime?: string | null;
    shiftEndTime?: string | null;
    daysOfWeek?: string[];
    flexibleSchedule?: boolean;
  }[],
  bankAccounts?: CompanyBankAccount[]
) {
  const doc = await buildContractPdf(contract, client, addons, company, serviceLines, bankAccounts);
  saveDoc(doc, `contrato-${client.name.replace(/\s+/g, "_")}.pdf`);
}

export async function generateEmployeeContractPdf(
  contract: EmployeeContract,
  employee: Employee,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Contrato de Empleado", employee.full_name, colors, company, logo);

  // Foto del empleado (tomada al momento de la firma del contrato) — esquina
  // superior derecha, escalada preservando aspect ratio para que no se recorte.
  const contractPhotoData = contract.counterpart_photo_url
    ? await loadImageAsDataUrl(contract.counterpart_photo_url)
    : null;
  const pageWidth = doc.internal.pageSize.getWidth();
  if (contractPhotoData) {
    const photoBoxW = 28;
    const photoBoxH = 32;
    const natural = await getImageNaturalSize(contractPhotoData);
    const fitted = fitWithin(natural.w, natural.h, photoBoxW - 2, photoBoxH - 2);
    const photoX = pageWidth - 14 - photoBoxW;
    const photoY = 40;
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.3);
    // Recuadro contenedor (tamaño fijo) + imagen centrada y escalada dentro.
    doc.rect(photoX, photoY, photoBoxW, photoBoxH);
    const imgX = photoX + (photoBoxW - fitted.w) / 2;
    const imgY = photoY + (photoBoxH - fitted.h) / 2;
    try {
      doc.addImage(
        contractPhotoData,
        imageFormatFromDataUrl(contractPhotoData),
        imgX,
        imgY,
        fitted.w,
        fitted.h
      );
    } catch {
      // ignore malformed photo
    }
    // Empujar el contenido debajo de la foto para evitar superposición.
    y = Math.max(y, photoY + photoBoxH + 2);
  }

  y = addSectionTitle(doc, "Datos del empleado", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Empleado", employee.full_name],
      ["Documento", employee.document_id],
      ["Teléfono", employee.phone ?? "—"],
      ["Correo", employee.email ?? "—"],
      ["Cargo", contract.position_title ?? "—"],
    ],
    colors
  );

  y = addSectionTitle(doc, "Condiciones del contrato", y + 8, colors);
  const scheduleLabel =
    contract.schedule_type === "fijo"
      ? "Fijo"
      : contract.schedule_type === "rotativo"
        ? "Rotativo"
        : "—";
  y = drawMatrix(
    doc,
    y,
    [
      ["N.º de contrato", contract.contract_number ?? "—"],
      ["Fecha inicio", contract.start_date],
      ["Fecha fin", contract.is_indefinite ? "Indefinido" : contract.end_date ?? "Indefinido"],
      [
        "Salario mensual",
        contract.monthly_rate != null ? `$ ${contract.monthly_rate.toLocaleString("es-CO")} COP` : "—",
      ],
      [
        "Salario mínimo legal vigente",
        contract.minimum_wage_value != null ? `$ ${contract.minimum_wage_value.toLocaleString("es-CO")} COP` : "—",
      ],
      [
        "Auxilio de transporte",
        contract.transport_allowance_value != null ? `$ ${contract.transport_allowance_value.toLocaleString("es-CO")} COP` : "—",
      ],
      [
        "Auxilio no salarial",
        contract.non_salary_allowance_value != null ? `$ ${contract.non_salary_allowance_value.toLocaleString("es-CO")} COP` : "—",
      ],
      [
        "Bono no salarial",
        contract.non_salary_bonus_value != null ? `$ ${contract.non_salary_bonus_value.toLocaleString("es-CO")} COP` : "—",
      ],
      ["Tipo de horario", scheduleLabel],
      ["Periodo de prueba", contract.has_probation_period ? `Sí (hasta ${contract.probation_end_date ?? "—"})` : "No"],
      ["Estado", contract.status],
    ],
    colors
  );

  if (contract.notes) {
    y = ensureSpace(doc, y + 8, 15);
    y = addSectionTitle(doc, "Observaciones", y, colors);
    y = drawWrappedText(doc, y, contract.notes, colors);
    y += 6;
  }

  y += 8;
  if (contract.billing_terms) {
    y = ensureSpace(doc, y, 15);
    y = addSectionTitle(doc, "Condiciones", y, colors);
    y = drawWrappedText(doc, y, contract.billing_terms, colors);
    y += 8;
  }

  if (contract.custom_clause_text) {
    y = ensureSpace(doc, y, 15);
    y = addSectionTitle(doc, "Cláusulas particulares", y, colors);
    y = drawWrappedText(doc, y, contract.custom_clause_text, colors);
    y += 10;
  }

  // Bloque de firmas — SIEMPRE se muestra el recuadro del representante legal
  // (con o sin firma capturada) para que el contrato nunca quede sin la línea
  // de firma de la empresa. Se garantiza el espacio y se agrega página si hace
  // falta para que nada se corte al final.
  y = ensureSpace(doc, y, 70);
  y = addSectionTitle(doc, "Firmas", y, colors);

  const colWidth = 85;
  const boxHeight = 32;
  const rightX = 14 + colWidth + 8;

  // Columna izquierda: firma del representante legal de la empresa (siempre).
  doc.setFontSize(9);
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.text("Representante legal de la empresa:", 14, y);
  doc.setDrawColor(200, 200, 200);
  doc.rect(14, y + 3, colWidth, boxHeight);
  const repSigData = await resolveSignatureImage(contract.company_rep_signature_data);
  if (repSigData) {
    try {
      doc.addImage(repSigData, imageFormatFromDataUrl(repSigData), 16, y + 5, colWidth - 4, boxHeight - 4);
    } catch {
      // ignore malformed signature image
    }
  }
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.setFont("helvetica", "bold");
  doc.text(contract.company_rep_signed_by_name ?? company?.legal_rep_name ?? "Representante Legal", 14, y + boxHeight + 8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  if (company?.legal_name) {
    doc.text(company.legal_name, 14, y + boxHeight + 13);
  }
  if (contract.company_rep_signed_at) {
    doc.text(new Date(contract.company_rep_signed_at).toLocaleString("es-CO"), 14, y + boxHeight + 18);
  }

  // Columna derecha: foto del trabajador (si existe) + firma del trabajador.
  const photoBoxW = 30;
  const sigBoxW = contractPhotoData ? colWidth - photoBoxW - 4 : colWidth;

  doc.setFontSize(9);
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.text("Firma del empleado:", rightX, y);

  // Foto del trabajador escalada dentro del recuadro (sin recortar).
  if (contractPhotoData) {
    doc.setDrawColor(200, 200, 200);
    doc.rect(rightX, y + 3, photoBoxW, boxHeight);
    const naturalSig = await getImageNaturalSize(contractPhotoData);
    const fittedSig = fitWithin(naturalSig.w, naturalSig.h, photoBoxW - 2, boxHeight - 2);
    const imgSigX = rightX + (photoBoxW - fittedSig.w) / 2;
    const imgSigY = y + 3 + (boxHeight - fittedSig.h) / 2;
    try {
      doc.addImage(
        contractPhotoData,
        imageFormatFromDataUrl(contractPhotoData),
        imgSigX,
        imgSigY,
        fittedSig.w,
        fittedSig.h
      );
    } catch {
      // ignore malformed photo
    }
    doc.setFontSize(7);
    doc.text("Foto", rightX + photoBoxW / 2, y + boxHeight + 7, { align: "center" });
  }

  // Firma del trabajador al lado de la foto (o en toda la columna si no hay foto).
  const sigX = rightX + (contractPhotoData ? photoBoxW + 4 : 0);
  doc.setDrawColor(200, 200, 200);
  doc.rect(sigX, y + 3, sigBoxW, boxHeight);
  const empSigData = await resolveSignatureImage(contract.counterpart_signature_data);
  if (empSigData) {
    try {
      doc.addImage(empSigData, imageFormatFromDataUrl(empSigData), sigX + 2, y + 5, sigBoxW - 4, boxHeight - 4);
    } catch {
      // ignore malformed signature image
    }
  }
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.setFont("helvetica", "bold");
  doc.text(contract.counterpart_signed_by_name ?? employee.full_name, sigX, y + boxHeight + 8);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  if (contract.counterpart_signed_at) {
    doc.text(new Date(contract.counterpart_signed_at).toLocaleString("es-CO"), sigX, y + boxHeight + 13);
  }

  y += boxHeight + 24;

  addFooter(doc, company);
  saveDoc(doc, `contrato-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

export async function generateDeliveryPdf(
  delivery: UniformDelivery,
  employee: Employee,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Recibo de Entrega de Dotación", employee.full_name, colors, company, logo);

  y = addSectionTitle(doc, "Datos de la entrega", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Empleado", employee.full_name],
      ["Documento", employee.document_id],
      ["Periodo", delivery.period_label],
      ["Fecha programada", delivery.scheduled_date],
      ["Fecha de entrega", delivery.delivered_date ?? "—"],
      ["Cantidad", String(delivery.quantity)],
      ["Elementos entregados", delivery.items_description ?? "—"],
      ["Estado", delivery.status],
    ],
    colors
  );

  y += 10;
  y = addSectionTitle(doc, "Constancia de recibido", y, colors);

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

  // Firma del Coordinador de RRHH (todos los documentos de empleados excepto contrato).
  await drawRrhhCoordinatorSignature(doc, y + 58, company);
  addFooter(doc, company);
  saveDoc(doc, `dotacion-${employee.full_name.replace(/\s+/g, "_")}-${delivery.period_label.replace(/\s+/g, "_")}.pdf`);
}

export async function generatePayrollPdf(
  events: PayrollEvent[],
  employeesMap: Map<string, Employee>,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const y = addHeader(
    doc,
    "Novedades de Nómina",
    `Generado el ${new Date().toLocaleDateString("es-CO")}`,
    colors,
    company,
    logo
  );

  autoTable(doc, {
    startY: y,
    head: [["Empleado", "Tipo", "Periodo", "Horas", "Estado"]],
    body: events.map((e) => [
      employeesMap.get(e.employee_id)?.full_name ?? "—",
      e.type ? PAYROLL_TYPE_LABELS[e.type] : "Novedad",
      `${e.start_date}${e.end_date ? ` → ${e.end_date}` : ""}`,
      e.hours != null ? String(e.hours) : "—",
      PAYROLL_STATUS_LABELS[e.status],
    ]),
    theme: "grid",
    headStyles: { fillColor: colors.brand, textColor: 255 },
    alternateRowStyles: { fillColor: colors.zebra },
    styles: { fontSize: 9, lineColor: [225, 225, 225], lineWidth: 0.2 },
  });

  addFooter(doc, company);
  saveDoc(doc, `novedades-nomina-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export interface EmployeeFullRecordInput {
  employee: Employee;
  assignments: Assignment[];
  payrollEvents: PayrollEvent[];
  deliveries: UniformDelivery[];
  memos: Memo[];
  contracts: EmployeeContract[];
  interviews?: Interview[];
  clientsMap: Map<string, Client>;
  epsMap: Map<string, string>;
  arlMap: Map<string, string>;
  pensionMap: Map<string, string>;
  severanceMap: Map<string, string>;
  wellnessMap: Map<string, string>;
  approvedByMap?: Map<string, string>;
  jobPositionsMap?: Map<string, string>;
  commitmentsByMemo?: Map<string, MemoCommitment>;
  documents?: { name: string; typeName: string | null; uploadedAt: string | null }[];
  sgsstSurveys?: SgsstEmployeeSurveySummary[];
  /** Tallas de dotación del empleado (por tipo de inventario). */
  uniformSizes?: { inventory_item_type_id: string; garment_size_id: string | null }[];
  /** Mapa de tipos de inventario (id -> nombre) para las tallas de dotación. */
  inventoryTypesMap?: Map<string, string>;
  /** Mapa de tallas/referencias (id -> nombre) para las tallas de dotación. */
  garmentSizesMap?: Map<string, string>;
  company?: CompanyProfile | null;
}

/**
 * Draws one employee's complete "hoja de vida" section (header + all grouped history) into an
 * already-created document, WITHOUT saving it — so it can be reused both for a single-employee
 * download and for a combined multi-employee batch document (one per page).
 */
async function drawEmployeeRecordSection(doc: jsPDF, input: EmployeeFullRecordInput, colors: DocColors): Promise<number> {
  const {
    employee,
    assignments,
    payrollEvents,
    deliveries,
    memos,
    contracts,
    interviews = [],
    clientsMap,
    epsMap,
    arlMap,
    pensionMap,
    severanceMap,
    wellnessMap,
    approvedByMap,
    jobPositionsMap,
    commitmentsByMemo,
    documents = [],
    sgsstSurveys = [],
    company,
  } = input;

  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Hoja de Vida del Empleado", employee.full_name, colors, company, logo);

  y = addSectionTitle(doc, "Datos generales", y + 2, colors);

  // Small bordered employee photo at the top-right of the general data section
  // (same visual pattern as the attendees photo in the commitment PDF).
  const employeePhotoData = employee.photo_url
    ? await loadImageAsDataUrl(employee.photo_url)
    : null;
  if (employeePhotoData) {
    const photoW = 24;
    const photoH = 30;
    const photoX = doc.internal.pageSize.getWidth() - 14 - photoW;
    const photoY = y - 2;
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.3);
    try {
      doc.addImage(
        employeePhotoData,
        imageFormatFromDataUrl(employeePhotoData),
        photoX,
        photoY,
        photoW,
        photoH
      );
      doc.rect(photoX, photoY, photoW, photoH);
    } catch {
      // ignore malformed photo
    }
    y = Math.max(y, photoY + photoH + 2);
  }

  y = drawMatrix(
    doc,
    y,
    [
      ["Nombre completo", employee.full_name],
      ["Documento", employee.document_id],
      [
        "Cargo",
        employee.job_position_id ? jobPositionsMap?.get(employee.job_position_id) ?? "—" : "—",
      ],
      ["Estado", employee.status === "activo" ? "Activo" : "Retirado"],
      ["Teléfono", employee.phone ?? "—"],
      ["Correo", employee.email ?? "—"],
      ["Fecha de nacimiento", (employee as Employee).birth_date ?? "—"],
      ["Edad", computeAge((employee as Employee).birth_date)],
      ["Género", (employee as Employee).gender ?? "—"],
      ["Escolaridad", educationLevelLabel((employee as Employee).education_level)],
      ["Dirección", (employee as Employee).address ?? "—"],
      ["Contacto emergencia", (employee as Employee).emergency_contact ?? "—"],
      ["Fecha de ingreso", employee.hire_date ?? "—"],
      ["Tiempo en la empresa", computeTenure(employee.hire_date)],
      ["Salario estimado", employee.base_salary != null ? `$ ${employee.base_salary.toLocaleString("es-CO")}` : "—"],
      ["EPS", employee.eps_id ? epsMap.get(employee.eps_id) ?? "—" : "—"],
      ["ARL", employee.arl_id ? arlMap.get(employee.arl_id) ?? "—" : "—"],
      ["Fondo de pensión", employee.pension_fund_id ? pensionMap.get(employee.pension_fund_id) ?? "—" : "—"],
      [
        "Fondo de cesantías",
        employee.severance_fund_id ? severanceMap.get(employee.severance_fund_id) ?? "—" : "—",
      ],
      [
        "Fondo de bienestar",
        employee.wellness_fund_id ? wellnessMap.get(employee.wellness_fund_id) ?? "—" : "—",
      ],
    ],
    colors
  );

  // Tallas de dotación del empleado (por tipo de inventario).
  const uniformSizes = (input as EmployeeFullRecordInput & { uniformSizes?: { inventory_item_type_id: string; garment_size_id: string | null }[] }).uniformSizes ?? [];
  if (uniformSizes.length > 0) {
    y = ensureSpace(doc, y + 8, 20);
    y = addSectionTitle(doc, "Tallas de dotación", y, colors);
    const invTypesMap = (input as EmployeeFullRecordInput & { inventoryTypesMap?: Map<string, string> }).inventoryTypesMap;
    const sizesMap = (input as EmployeeFullRecordInput & { garmentSizesMap?: Map<string, string> }).garmentSizesMap;
    y = drawMatrix(
      doc,
      y,
      uniformSizes.map((u) => [
        invTypesMap?.get(u.inventory_item_type_id) ?? "Tipo",
        u.garment_size_id ? sizesMap?.get(u.garment_size_id) ?? "—" : "Sin talla",
      ]),
      colors
    );
  }

  // ---------- Asignaciones ----------
  y = ensureSpace(doc, y + 10, 30);
  y = addSectionTitle(doc, `Asignaciones (${assignments.length})`, y, colors);
  if (assignments.length === 0) {
    doc.setFontSize(9);
    doc.text("Sin asignaciones registradas.", 14, y);
    y += 8;
  } else {
    autoTable(doc, {
      startY: y,
      head: [["Cliente", "Servicio", "Horario", "Días", "Vigencia", "Estado"]],
      body: assignments.map((a) => [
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
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  // ---------- Novedades de nómina ----------
  y = ensureSpace(doc, y, 30);
  y = addSectionTitle(doc, `Novedades de nómina (${payrollEvents.length})`, y, colors);
  if (payrollEvents.length === 0) {
    doc.setFontSize(9);
    doc.text("Sin novedades registradas.", 14, y);
    y += 8;
  } else {
    autoTable(doc, {
      startY: y,
      head: [["Tipo", "Periodo", "Horas", "Estado"]],
      body: payrollEvents.map((e) => [
        e.type ? PAYROLL_TYPE_LABELS[e.type] : "Novedad",
        `${e.start_date}${e.end_date ? ` → ${e.end_date}` : ""}`,
        e.hours != null ? String(e.hours) : "—",
        PAYROLL_STATUS_LABELS[e.status],
      ]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  // ---------- Dotación (con firma y foto) ----------
  y = ensureSpace(doc, y, 30);
  y = addSectionTitle(doc, `Dotación (${deliveries.length})`, y, colors);
  if (deliveries.length === 0) {
    doc.setFontSize(9);
    doc.text("Sin entregas de dotación registradas.", 14, y);
    y += 8;
  } else {
    for (const d of deliveries) {
      y = ensureSpace(doc, y, 55);
      autoTable(doc, {
        startY: y,
        theme: "grid",
        styles: { fontSize: 8, cellPadding: 2.5 },
        body: [
          ["Periodo", d.period_label, "Fecha programada", d.scheduled_date],
          ["Cantidad", String(d.quantity), "Estado", d.status],
        ],
        columnStyles: {
          0: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 32 },
          2: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 32 },
        },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
      y = await drawSignatureAndPhotoRow(doc, y, d);
      y += 4;
    }
  }

  // ---------- Memorandos (con firma) ----------
  y = ensureSpace(doc, y, 30);
  y = addSectionTitle(doc, `Memorandos (${memos.length})`, y, colors);
  if (memos.length === 0) {
    doc.setFontSize(9);
    doc.text("Sin memorandos registrados.", 14, y);
    y += 8;
  } else {
    for (const m of memos) {
      y = ensureSpace(doc, y, 50);
      autoTable(doc, {
        startY: y,
        theme: "grid",
        styles: { fontSize: 8, cellPadding: 2.5 },
        body: [
          ["Asunto", m.subject],
          ["Fecha", new Date(m.issued_at).toLocaleDateString("es-CO")],
          ["Estado", MEMO_STATUS_LABELS[m.status]],
        ],
        columnStyles: { 0: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 32 } },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;

      if (m.descargos_text) {
        doc.setFontSize(8);
        const lines = doc.splitTextToSize(`Descargos: ${m.descargos_text}`, 180);
        doc.text(lines, 14, y);
        y += lines.length * 4 + 4;
      }

      if (m.signature_data) {
        const boxW = 60;
        const boxH = 26;
        doc.setFontSize(7.5);
        doc.text("Firma:", 14, y);
        doc.setDrawColor(210, 210, 210);
        doc.rect(14, y + 2, boxW, boxH);
        try {
          doc.addImage(m.signature_data, "PNG", 15, y + 3, boxW - 2, boxH - 2);
        } catch {
          // ignore
        }
        y += boxH + 8;
      }

      const commitment = commitmentsByMemo?.get(m.id);
      if (commitment) {
        y = ensureSpace(doc, y, 40);
        doc.setFontSize(9);
        doc.setTextColor(...colors.brand);
        doc.text("Acta de compromiso", 14, y);
        doc.setTextColor(20, 20, 20);
        y += 4;

        autoTable(doc, {
          startY: y,
          theme: "grid",
          styles: { fontSize: 7.5, cellPadding: 2 },
          body: [
            [
              "Quien hace el llamado",
              commitment.issuer_name,
              "Cargo",
              commitment.issuer_job_position_id
                ? jobPositionsMap?.get(commitment.issuer_job_position_id) ?? "—"
                : "—",
            ],
            [
              "Fecha",
              commitment.created_at
                ? new Date(commitment.created_at).toLocaleDateString("es-CO")
                : "—",
              "Testigo",
              commitment.witness_name ?? "—",
            ],
          ],
          columnStyles: {
            0: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 34 },
            2: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 28 },
          },
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;

        doc.setFontSize(7.5);
        doc.text("Compromisos:", 14, y);
        y += 3;
        y = drawNumberedCommitments(doc, y, commitment.commitments_text, colors, 180);
        y += 2;

        const clauseLines = doc.splitTextToSize(commitment.legal_clause, 180);
        y = ensureSpace(doc, y, clauseLines.length * 3.6 + 4);
        doc.setFontSize(7.5);
        doc.setTextColor(60, 60, 60);
        doc.text(clauseLines, 14, y);
        doc.setTextColor(20, 20, 20);
        y += clauseLines.length * 3.6 + 4;

        if (commitment.attendees_photo_url) {
          const photoData = await loadImageAsDataUrl(commitment.attendees_photo_url);
          if (photoData) {
            y = ensureSpace(doc, y, 30);
            doc.setFontSize(7);
            doc.text("Foto de asistentes:", 14, y);
            const photoW = 50;
            const photoH = 25;
            doc.setDrawColor(210, 210, 210);
            doc.rect(14, y + 2, photoW, photoH);
            try {
              doc.addImage(photoData, "JPEG", 15, y + 3, photoW - 2, photoH - 2);
            } catch {
              // ignore malformed photo
            }
            y += photoH + 6;
          }
        }

        y = ensureSpace(doc, y, 45);
        const signers: CommitmentSigner[] = [
          {
            label: "Trabajador:",
            signature: commitment.employee_signature_data,
            name: employee.full_name,
            signedAt: commitment.employee_signed_at,
          },
          {
            label: "Empleador:",
            signature: commitment.employer_signature_data,
            name: commitment.issuer_name,
            signedAt: commitment.employer_signed_at,
          },
        ];
        if (commitment.witness_name && commitment.witness_name.trim()) {
          signers.push({
            label: "Testigo:",
            signature: commitment.witness_signature_data,
            name: commitment.witness_name,
            signedAt: commitment.witness_signed_at,
          });
        }
        y = drawCommitmentSignatures(doc, y, signers, colors);
      }
      y += 4;
    }
  }

  // ---------- Contratos de empleado (con firmas) ----------
  y = ensureSpace(doc, y, 30);
  y = addSectionTitle(doc, `Contratos (${contracts.length})`, y, colors);
  if (contracts.length === 0) {
    doc.setFontSize(9);
    doc.text("Sin contratos registrados.", 14, y);
  } else {
    for (const c of contracts) {
      y = ensureSpace(doc, y, 55);
      autoTable(doc, {
        startY: y,
        theme: "grid",
        styles: { fontSize: 8, cellPadding: 2.5 },
        body: [
          ["N.º contrato", c.contract_number ?? "—", "Cargo", c.position_title ?? "—"],
          [
            "Vigencia",
            `${c.start_date} → ${c.end_date ?? "indefinido"}`,
            "Salario",
            c.monthly_rate != null ? `$ ${c.monthly_rate.toLocaleString("es-CO")}` : "—",
          ],
          ["Estado", c.status, "", ""],
        ],
        columnStyles: {
          0: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 32 },
          2: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 32 },
        },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

      if (c.company_rep_signature_data || c.counterpart_signature_data) {
        y = ensureSpace(doc, y, 45);
        y = await drawContractSignatures(
          doc,
          y,
          "Empleado",
          c.company_rep_signature_data,
          c.company_rep_signed_by_name,
          c.company_rep_signed_at,
          c.counterpart_signature_data,
          c.counterpart_signed_by_name,
          c.counterpart_signed_at,
          colors
        );
      }
      y += 4;
    }
  }

  // ---------- Proceso de selección (entrevistas) ----------
  if (interviews.length > 0) {
    y = ensureSpace(doc, y + 4, 30);
    y = addSectionTitle(doc, `Proceso de selección (${interviews.length})`, y, colors);
    autoTable(doc, {
      startY: y,
      head: [["Fecha", "Puntaje", "Estado", "Aprobada por"]],
      body: interviews.map((i) => [
        i.interview_date,
        `${i.total_score} / ${i.max_possible_score}`,
        INTERVIEW_STATUS_LABELS[i.status],
        i.approved_at
          ? `${i.approved_by ? approvedByMap?.get(i.approved_by) ?? "—" : "—"} (${new Date(
              i.approved_at
            ).toLocaleDateString("es-CO")})`
          : "Sin aprobar",
      ]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
  }

  // ---------- Documentos soporte ----------
  if (documents.length > 0) {
    y = ensureSpace(doc, y + 4, 30);
    y = addSectionTitle(doc, `Documentos soporte (${documents.length})`, y, colors);
    autoTable(doc, {
      startY: y,
      head: [["Tipo", "Documento", "Fecha de carga"]],
      body: documents.map((d) => [
        d.typeName ?? "—",
        d.name,
        d.uploadedAt ? new Date(d.uploadedAt).toLocaleDateString("es-CO") : "—",
      ]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  // ---------- Encuestas SGSST respondidas ----------
  if (sgsstSurveys.length > 0) {
    y = ensureSpace(doc, y + 4, 30);
    y = addSectionTitle(doc, `Encuestas SGSST respondidas (${sgsstSurveys.length})`, y, colors);
    for (const s of sgsstSurveys) {
      y = ensureSpace(doc, y, 34);
      doc.setFontSize(10);
      doc.setTextColor(...colors.brand);
      doc.text(s.title, 14, y);
      y += 5;
      doc.setFontSize(8);
      doc.setTextColor(110, 110, 110);
      const metaParts = [
        `Audiencia: ${s.audienceLabel}`,
        s.submittedAt ? `Respondida: ${new Date(s.submittedAt).toLocaleString("es-CO")}` : "Respondida: sin fecha",
      ];
      doc.text(metaParts.join("   ·   "), 14, y);
      doc.setTextColor(20, 20, 20);
      y += 4;
      autoTable(doc, {
        startY: y,
        head: [["Pregunta", "Respuesta"]],
        body: s.answers.map((a) => [a.question, a.response || "Sin responder"]),
        theme: "grid",
        headStyles: { fillColor: colors.soft, textColor: 60, halign: "left" },
        alternateRowStyles: { fillColor: colors.zebra },
        styles: { fontSize: 8, cellPadding: 2, lineColor: [225, 225, 225], lineWidth: 0.2 },
        columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 96 } },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    }
  }
  return y;
}

/**
 * Builds a single employee's complete printable "hoja de vida" (life record) as its own PDF
 * download: a matrix of personal data followed by one grouped section per history type.
 */
export async function generateEmployeeFullRecordPdf(input: EmployeeFullRecordInput) {
  const colors = resolveColors(input.company);
  const doc = new jsPDF();
  const y = await drawEmployeeRecordSection(doc, input, colors);
  // Firma del Coordinador de RRHH (todos los documentos de empleados excepto contrato).
  await drawRrhhCoordinatorSignature(doc, y + 4, input.company);
  addFooter(doc, input.company);
  saveDoc(doc, `hoja-de-vida-${input.employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

/**
 * Builds ONE combined PDF containing every filtered employee's full "hoja de vida", each starting
 * on its own page with the company header repeated — used for bulk printing from the Employees
 * list (e.g. "print all active employees").
 */
export async function generateEmployeeRecordsBatchPdf(inputs: EmployeeFullRecordInput[]) {
  if (inputs.length === 0) return;
  const colors = resolveColors(inputs[0].company);
  const doc = new jsPDF();
  for (let i = 0; i < inputs.length; i++) {
    if (i > 0) doc.addPage();
    await drawEmployeeRecordSection(doc, inputs[i], colors);
  }
  addFooter(doc, inputs[0].company);
  saveDoc(doc, `hojas-de-vida-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Builds one combined PDF with ALL contracts (client contracts + employee contracts), grouped
 * first by client and then by employee, using the matrix/table style shared across the app.
 */
export async function generateAllContractsPdf(
  clientContracts: ClientContract[],
  employeeContracts: EmployeeContract[],
  clientsMap: Map<string, Client>,
  employeesMap: Map<string, Employee>,
  company?: CompanyProfile | null,
  contractServicesMap?: Map<string, string>
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(
    doc,
    "Reporte General de Contratos",
    `Generado el ${new Date().toLocaleDateString("es-CO")}`,
    colors,
    company,
    logo
  );

  y = addSectionTitle(doc, `Contratos con clientes (${clientContracts.length})`, y + 2, colors);
  if (clientContracts.length === 0) {
    doc.setFontSize(9);
    doc.text("Sin contratos de clientes registrados.", 14, y);
    y += 8;
  } else {
    autoTable(doc, {
      startY: y,
      head: [["Cliente", "N.º contrato", "Servicio", "Vigencia", "Tarifa mensual", "Estado"]],
      body: clientContracts.map((c) => [
        clientsMap.get(c.client_id)?.name ?? "—",
        c.contract_number ?? "—",
        contractServicesMap?.get(c.id) ?? "—",
        `${c.start_date} → ${c.end_date ?? "indefinido"}`,
        c.monthly_rate != null ? `$ ${c.monthly_rate.toLocaleString("es-CO")}` : "—",
        CONTRACT_STATUS_LABELS[c.status],
      ]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  y = ensureSpace(doc, y, 30);
  y = addSectionTitle(doc, `Contratos de empleados (${employeeContracts.length})`, y, colors);
  if (employeeContracts.length === 0) {
    doc.setFontSize(9);
    doc.text("Sin contratos de empleados registrados.", 14, y);
  } else {
    autoTable(doc, {
      startY: y,
      head: [["Empleado", "N.º contrato", "Cargo", "Vigencia", "Salario mensual", "Estado"]],
      body: employeeContracts.map((c) => [
        employeesMap.get(c.employee_id)?.full_name ?? "—",
        c.contract_number ?? "—",
        c.position_title ?? "—",
        `${c.start_date} → ${c.end_date ?? "indefinido"}`,
        c.monthly_rate != null ? `$ ${c.monthly_rate.toLocaleString("es-CO")}` : "—",
        CONTRACT_STATUS_LABELS[c.status],
      ]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
  }

  addFooter(doc, company);
  saveDoc(doc, `contratos-general-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/** Builds one combined PDF with ALL payroll events, grouped by employee, in matrix/table style. */
export async function generateAllPayrollPdf(
  events: PayrollEvent[],
  employeesMap: Map<string, Employee>,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(
    doc,
    "Reporte General de Novedades de Nómina",
    `Generado el ${new Date().toLocaleDateString("es-CO")}`,
    colors,
    company,
    logo
  );

  const byEmployee = new Map<string, PayrollEvent[]>();
  for (const e of events) {
    const list = byEmployee.get(e.employee_id) ?? [];
    list.push(e);
    byEmployee.set(e.employee_id, list);
  }

  if (byEmployee.size === 0) {
    doc.setFontSize(9);
    doc.text("No hay novedades registradas.", 14, y);
  }

  for (const [employeeId, list] of byEmployee.entries()) {
    y = ensureSpace(doc, y, 30);
    const employeeName = employeesMap.get(employeeId)?.full_name ?? "Empleado desconocido";
    y = addSectionTitle(doc, `${employeeName} (${list.length})`, y, colors);
    autoTable(doc, {
      startY: y,
      head: [["Tipo", "Periodo", "Horas", "Estado"]],
      body: list.map((e) => [
        e.type ? PAYROLL_TYPE_LABELS[e.type] : "Novedad",
        `${e.start_date}${e.end_date ? ` → ${e.end_date}` : ""}`,
        e.hours != null ? String(e.hours) : "—",
        PAYROLL_STATUS_LABELS[e.status],
      ]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  addFooter(doc, company);
  saveDoc(doc, `novedades-general-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Builds one combined PDF with ALL uniform deliveries, grouped by employee, including signature
 * and photo for each delivered item, in matrix/table style.
 */
export async function generateAllDeliveriesPdf(
  deliveries: UniformDelivery[],
  employeesMap: Map<string, Employee>,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(
    doc,
    "Reporte General de Dotación",
    `Generado el ${new Date().toLocaleDateString("es-CO")}`,
    colors,
    company,
    logo
  );

  const byEmployee = new Map<string, UniformDelivery[]>();
  for (const d of deliveries) {
    const list = byEmployee.get(d.employee_id) ?? [];
    list.push(d);
    byEmployee.set(d.employee_id, list);
  }

  if (byEmployee.size === 0) {
    doc.setFontSize(9);
    doc.text("No hay entregas de dotación registradas.", 14, y);
  }

  for (const [employeeId, list] of byEmployee.entries()) {
    y = ensureSpace(doc, y, 30);
    const employeeName = employeesMap.get(employeeId)?.full_name ?? "Empleado desconocido";
    y = addSectionTitle(doc, `${employeeName} (${list.length})`, y, colors);

    for (const d of list) {
      y = ensureSpace(doc, y, 55);
      autoTable(doc, {
        startY: y,
        theme: "grid",
        styles: { fontSize: 8, cellPadding: 2.5 },
        body: [
          ["Periodo", d.period_label, "Fecha programada", d.scheduled_date],
          ["Cantidad", String(d.quantity), "Estado", DELIVERY_STATUS_LABELS[d.status]],
        ],
        columnStyles: {
          0: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 32 },
          2: { fontStyle: "bold", fillColor: colors.soft, cellWidth: 32 },
        },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
      y = await drawSignatureAndPhotoRow(doc, y, d);
      y += 6;
    }
  }

  addFooter(doc, company);
  saveDoc(doc, `dotacion-general-${new Date().toISOString().slice(0, 10)}.pdf`);
}

interface InterviewReportInput {
  interview: Interview;
  questions: InterviewQuestion[];
  optionsByQuestion: Record<string, InterviewQuestionOption[]>;
  answers: InterviewAnswer[];
  jobPositionsMap?: Map<string, string>;
  departmentsMap?: Map<string, string>;
  citiesMap?: Map<string, string>;
  neighborhoodsMap?: Map<string, string>;
  company?: CompanyProfile | null;
}

/**
 * Draws one interview's complete report section (header + candidate data matrix + answers table +
 * evidence images) into an already-created document, WITHOUT saving it — so it can be reused both
 * for a single-interview download and for a combined multi-interview batch document.
 */
async function drawInterviewReportSection(doc: jsPDF, input: InterviewReportInput, colors: DocColors) {
  const {
    interview,
    questions,
    optionsByQuestion,
    answers,
    jobPositionsMap,
    departmentsMap,
    citiesMap,
    neighborhoodsMap,
    company,
  } = input;
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Informe de Entrevista / Evaluación", interview.candidate_name, colors, company, logo);

  const pct =
    interview.max_possible_score > 0
      ? Math.round((interview.total_score / interview.max_possible_score) * 100)
      : 0;

  const positionLabel =
    (interview.job_position_id && jobPositionsMap?.get(interview.job_position_id)) ||
    interview.position_applied ||
    "—";
  const residenceParts = [
    interview.residence_neighborhood_id ? neighborhoodsMap?.get(interview.residence_neighborhood_id) : null,
    interview.residence_city_id ? citiesMap?.get(interview.residence_city_id) : null,
    interview.residence_department_id ? departmentsMap?.get(interview.residence_department_id) : null,
  ].filter(Boolean);

  y = addSectionTitle(doc, "Datos del candidato", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Nombre", interview.candidate_name],
      ["Documento", interview.candidate_document ?? "—"],
      ["Teléfono", interview.candidate_phone ?? "—"],
      ["Cargo aspirado", positionLabel],
      ["Fecha de entrevista", interview.interview_date],
      ["Estado", INTERVIEW_STATUS_LABELS[interview.status]],
      [
        "Experiencia",
        interview.experience_years != null ? `${interview.experience_years} años` : "—",
      ],
      [
        "Nivel educativo",
        interview.education_level
          ? EDUCATION_LEVEL_LABELS[interview.education_level as EducationLevel] ?? interview.education_level
          : "—",
      ],
      [
        "Aspiración salarial",
        interview.salary_expectation != null
          ? `$ ${interview.salary_expectation.toLocaleString("es-CO")} COP`
          : "—",
      ],
      ["Residencia", residenceParts.length > 0 ? residenceParts.join(", ") : "—"],
      ["Puntaje obtenido", `${interview.total_score} / ${interview.max_possible_score} (${pct}%)`],
    ],
    colors
  );

  const answersByQuestion = new Map(answers.map((a) => [a.question_id, a]));

  y = ensureSpace(doc, y + 8, 30);
  y = addSectionTitle(doc, "Detalle de respuestas", y, colors);
  autoTable(doc, {
    startY: y,
    head: [["Pregunta", "Respuesta seleccionada", "Puntaje", "Evidencia"]],
    body: questions.map((q) => {
      const answer = answersByQuestion.get(q.id);
      const options = optionsByQuestion[q.id] ?? [];
      const chosen = answer ? options.find((o) => o.id === answer.option_id) : null;
      return [q.question_text, chosen?.option_label ?? "Sin responder", chosen ? String(chosen.score) : "—", answer?.evidence_url ? "Sí" : "—"];
    }),
    theme: "grid",
    headStyles: { fillColor: colors.brand, textColor: 255 },
    alternateRowStyles: { fillColor: colors.zebra },
    styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    columnStyles: { 0: { cellWidth: 80 } },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

  const withEvidence = answers.filter((a) => a.evidence_url);
  if (withEvidence.length > 0) {
    y = ensureSpace(doc, y, 30);
    y = addSectionTitle(doc, "Imágenes de evidencia", y, colors);
    for (const answer of withEvidence) {
      const question = questions.find((q) => q.id === answer.question_id);
      y = ensureSpace(doc, y, 55);
      doc.setFontSize(8);
      doc.text(question?.question_text ?? "", 14, y);
      const photoData = answer.evidence_url ? await loadImageAsDataUrl(answer.evidence_url) : null;
      if (photoData) {
        try {
          doc.addImage(photoData, "JPEG", 14, y + 3, 60, 40);
          doc.setDrawColor(210, 210, 210);
          doc.rect(14, y + 3, 60, 40);
        } catch {
          // ignore malformed image
        }
      }
      y += 50;
    }
  }
}

/**
 * Builds the interview/evaluation report: candidate data, per-question option chosen with score,
 * evidence images when attached, and the total score highlighted — matrix style throughout.
 */
export async function generateInterviewReportPdf(input: InterviewReportInput) {
  const colors = resolveColors(input.company);
  const doc = new jsPDF();
  await drawInterviewReportSection(doc, input, colors);
  addFooter(doc, input.company);
  saveDoc(doc, `entrevista-${input.interview.candidate_name.replace(/\s+/g, "_")}.pdf`);
}

/**
 * Builds ONE combined PDF containing every interview's full report, each starting on its own page
 * with the company header repeated — used for bulk printing from the Interviews list.
 */
export async function generateInterviewsBatchPdf(inputs: InterviewReportInput[]) {
  if (inputs.length === 0) return;
  const colors = resolveColors(inputs[0].company);
  const doc = new jsPDF();
  for (let i = 0; i < inputs.length; i++) {
    if (i > 0) doc.addPage();
    await drawInterviewReportSection(doc, inputs[i], colors);
  }
  addFooter(doc, inputs[0].company);
  saveDoc(doc, `entrevistas-general-${new Date().toISOString().slice(0, 10)}.pdf`);
}

interface QuoteServiceLine {
  serviceTypeName: string;
  staffCount: number;
  unitRate: number;
  shiftStartTime?: string | null;
  shiftEndTime?: string | null;
  daysOfWeek?: string[];
  flexibleSchedule?: boolean;
}

/**
 * Builds the client-facing quote (cotización) PDF: general data, contracted services table,
 * value-added services with their assignment duration, billing terms/clauses/notes, and the
 * client's signature block when already signed. Returns the jsPDF instance so callers can either
 * save it directly or convert it to a data URI (for emailing it as an attachment).
 */
export async function buildQuotePdf(
  quote: Quote,
  client: Client,
  serviceLines: QuoteServiceLine[],
  addons: PdfAddon[],
  company?: CompanyProfile | null,
  bankAccounts?: CompanyBankAccount[]
): Promise<jsPDF> {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const clientPhoto = client.photo_url ? await loadImageAsDataUrl(client.photo_url) : null;
  let y = addHeader(doc, "Cotización de Servicios", client.name, colors, company, logo);

  // Foto del cliente en el encabezado (a la derecha, sobre la franja de marca):
  // ubicación estética que no altera el flujo ni el formato del documento.
  if (clientPhoto) {
    const pageWidth = doc.internal.pageSize.getWidth();
    const size = 22;
    const px = pageWidth - 14 - size;
    const py = (30 - size) / 2;
    // Marco blanco redondeado que separa la foto del color de marca.
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(px - 2, py - 2, size + 4, size + 4, 4, 4, "F");
    try {
      doc.addImage(clientPhoto, imageFormatFromDataUrl(clientPhoto), px, py, size, size);
    } catch {
      // ignore malformed photo
    }
  }

  y = addSectionTitle(doc, "Datos del cliente", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Cliente", client.name],
      ["NIT", client.nit ?? "—"],
      ["Contacto directo", client.contact_name ?? "—"],
      ["Celular", client.contact_mobile ?? "—"],
      ["Correo", client.contact_email ?? "—"],
      ["Dirección", client.address ?? "—"],
    ],
    colors
  );

  y = addSectionTitle(doc, "Datos de la cotización", y + 8, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["N.º de cotización", quote.quote_number ?? "—"],
      ["Fecha de emisión", quote.issue_date],
      ["Válida hasta", quote.valid_until ?? "—"],
      ["Personal cotizado", quote.staff_count != null ? String(quote.staff_count) : "—"],
      [
        "Tarifa mensual",
        quote.monthly_rate != null ? `$ ${quote.monthly_rate.toLocaleString("es-CO")} COP` : "—",
      ],
      ["Estado", QUOTE_STATUS_LABELS[quote.status] ?? quote.status],
    ],
    colors
  );

  y += 8;
  if (serviceLines.length > 0) {
    y = addSectionTitle(doc, "Servicios cotizados", y, colors);
    autoTable(doc, {
      startY: y,
      head: [["Tipo de servicio", "Cantidad", "Horario", "Días", "Tarifa unitaria", "Subtotal"]],
      body: serviceLines.map((s) => [
        s.serviceTypeName,
        String(s.staffCount),
        s.flexibleSchedule
          ? "Horario flexible"
          : s.shiftStartTime && s.shiftEndTime
          ? `${s.shiftStartTime.slice(0, 5)} - ${s.shiftEndTime.slice(0, 5)}`
          : "—",
        s.daysOfWeek && s.daysOfWeek.length > 0 ? s.daysOfWeek.map(dayLabel).join(", ") : "—",
        `$ ${s.unitRate.toLocaleString("es-CO")}`,
        `$ ${(s.unitRate * s.staffCount).toLocaleString("es-CO")}`,
      ]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  }

  if (addons.length > 0) {
    y = addSectionTitle(doc, "Valores agregados incluidos", y, colors);
    y = await drawAddonsTable(doc, y, addons, colors);
    y += 8;
  }

  if (quote.billing_terms) {
    y = addSectionTitle(doc, "Condiciones de facturación", y, colors);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(quote.billing_terms, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 8;
  }

  if (quote.custom_clause_text) {
    y = addSectionTitle(doc, "Cláusulas particulares", y, colors);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(quote.custom_clause_text, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 10;
  }

  if (quote.notes) {
    y = ensureSpace(doc, y, 20);
    y = addSectionTitle(doc, "Notas", y, colors);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(quote.notes, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 10;
  }

  y = drawPaymentInfoSection(doc, y, colors, company, bankAccounts ?? []);

  if (quote.client_signature_data) {
    y = ensureSpace(doc, y, 55);
    y = addSectionTitle(doc, "Aceptación del cliente", y, colors);
    doc.setFontSize(9);
    doc.text("Firma de aceptación:", 14, y);
    doc.setDrawColor(200, 200, 200);
    doc.rect(14, y + 3, 85, 35);
    try {
      doc.addImage(quote.client_signature_data, "PNG", 16, y + 5, 81, 31);
    } catch {
      // ignore malformed signature image
    }
    doc.setFontSize(8);
    doc.text(quote.client_signed_by_name ?? "", 14, y + 42);
    if (quote.client_signed_at) {
      doc.text(new Date(quote.client_signed_at).toLocaleString("es-CO"), 14, y + 47);
    }
    if (quote.client_photo_url) {
      const photoData = await loadImageAsDataUrl(quote.client_photo_url);
      if (photoData) {
        const photoX = 14 + 85 + 8;
        doc.setFontSize(9);
        doc.text("Foto del cliente:", photoX, y);
        try {
          doc.addImage(photoData, "JPEG", photoX, y + 3, 60, 35);
          doc.rect(photoX, y + 3, 60, 35);
        } catch {
          // ignore malformed photo
        }
      }
    }
  }

  addFooter(doc, company);
  return doc;
}

/** Builds the quote PDF and appends company presentation annexes. Returns the final jsPDF. */
export async function buildQuotePdfWithAnnexes(
  quote: Quote,
  client: Client,
  serviceLines: QuoteServiceLine[],
  addons: PdfAddon[],
  company?: CompanyProfile | null,
  bankAccounts?: CompanyBankAccount[]
): Promise<jsPDF> {
  const doc = await buildQuotePdf(quote, client, serviceLines, addons, company, bankAccounts);
  return appendPresentationAnnexes(doc, company);
}

/** Generates and downloads the quote PDF directly (browser download), with company presentation annexes appended. */
export async function generateQuotePdf(
  quote: Quote,
  client: Client,
  serviceLines: QuoteServiceLine[],
  addons: PdfAddon[],
  company?: CompanyProfile | null,
  bankAccounts?: CompanyBankAccount[]
) {
  const doc = await buildQuotePdfWithAnnexes(quote, client, serviceLines, addons, company, bankAccounts);
  saveDoc(doc, `cotizacion-${client.name.replace(/\s+/g, "_")}.pdf`);
}

/**
 * Fusiona PDFs desde URLs publicas como paginas adicionales despues del
 * documento jsPDF principal (anexos de instrucciones por actividad). Usa
 * pdf-lib y devuelve un Blob con el PDF completo, o null si no hay URLs
 * validas o la fusion falla (el caller debe usar el doc original en ese caso).
 */
async function mergePdfToBlob(doc: jsPDF, urls: string[]): Promise<Blob | null> {
  const valid = urls.filter((u): u is string => !!u && /^https?:\/\//i.test(u));
  if (valid.length === 0) return null;
  try {
    const { PDFDocument } = await import("pdf-lib");
    const mainBytes = doc.output("arraybuffer");
    const merged = await PDFDocument.load(mainBytes);
    for (const url of valid) {
      try {
        const resp = await fetch(url);
        if (!resp.ok) continue;
        const annexBytes = await resp.arrayBuffer();
        const annex = await PDFDocument.load(annexBytes);
        const pages = await merged.copyPages(annex, annex.getPageIndices());
        for (const page of pages) merged.addPage(page);
      } catch {
        // anexo inaccesible o malformado: se omite
      }
    }
    const mergedBytes = await merged.save();
    return new Blob([mergedBytes as BlobPart], { type: "application/pdf" });
  } catch {
    return null;
  }
}

/** Descarga un Blob como archivo en el navegador via un ancla temporal. */
function saveBlobAs(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  if (pdfPreviewMode) {
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Appends company presentation PDFs (stored in company_profile.presentation_pdf_{1,2,3}_url)
 * as additional pages after the main document. Uses pdf-lib to merge the jsPDF output
 * with each annex PDF fetched from its public URL.
 */
async function appendPresentationAnnexes(doc: jsPDF, company?: CompanyProfile | null): Promise<jsPDF> {
  const urls = [
    company?.presentation_pdf_1_url,
    company?.presentation_pdf_2_url,
    company?.presentation_pdf_3_url,
  ].filter((u): u is string => !!u);

  if (urls.length === 0) return doc;

  try {
    const { PDFDocument } = await import("pdf-lib");
    // Start from the jsPDF output
    const mainBytes = doc.output("arraybuffer");
    const merged = await PDFDocument.load(mainBytes);

    for (const url of urls) {
      try {
        const resp = await fetch(url);
        if (!resp.ok) continue;
        const annexBytes = await resp.arrayBuffer();
        const annex = await PDFDocument.load(annexBytes);
        const pages = await merged.copyPages(annex, annex.getPageIndices());
        for (const page of pages) merged.addPage(page);
      } catch {
        // skip malformed/inaccessible annex
      }
    }

    const mergedBytes = await merged.save();
    // Re-wrap into a jsPDF-like object: create a blob URL and use an iframe-free approach.
    // jsPDF can be reloaded from arraybuffer.
    const newDoc = new jsPDF();
    // Clear the default blank page by loading the merged content
    // We use a temporary approach: delete the initial page content and inject merged bytes
    // Actually, jsPDF doesn't support loading from arraybuffer directly.
    // Instead, we return a wrapper that saves the merged bytes directly.
    const blob = new Blob([mergedBytes as BlobPart], { type: "application/pdf" });
    const blobUrl = URL.createObjectURL(blob);
    // Create a new jsPDF from the merged data via output('arraybuffer') replacement
    // Since jsPDF doesn't support this, we'll create a custom save using the blob
    // Return a special jsPDF wrapper that overrides output() to return the merged blob
    const wrapper = newDoc;
    // @ts-expect-error: override output to return merged bytes for saveDoc compatibility
    wrapper.output = (type: string) => {
      if (type === "bloburl") return blobUrl;
      if (type === "datauristring") {
        return `data:application/pdf;base64,${btoa(String.fromCharCode(...new Uint8Array(mergedBytes)))}`;
      }
      if (type === "arraybuffer") return mergedBytes;
      return mergedBytes;
    };
    return wrapper;
  } catch {
    return doc;
  }
}

/** Generates a PDF for a permission request, with employee + approver signatures side by side. */
export async function generatePermissionRequestPdf(
  request: PermissionRequest,
  employee: Employee,
  permissionType: PermissionType,
  approvingJobPositionName: string | null,
  jobPositionName: string | null,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Solicitud de Permiso", employee.full_name, colors, company, logo);

  y = addSectionTitle(doc, "Datos del empleado", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Empleado", employee.full_name],
      ["Documento", employee.document_id],
      ["Cargo", jobPositionName ?? "—"],
      ["Tipo de permiso", permissionType.name],
      ["De ley", permissionType.is_legal ? "Sí" : "No"],
      [
        "Vigencia",
        `${request.start_date}${request.end_date ? ` → ${request.end_date}` : ""}`,
      ],
      ["Horas solicitadas", request.hours_requested != null ? String(request.hours_requested) : "—"],
      [
        "Deducción de nómina",
        permissionType.causes_payroll_deduction ? `Sí (${permissionType.deduction_hours ?? 0} h)` : "No",
      ],
      ["Cargo que autoriza", approvingJobPositionName ?? "—"],
      ["Estado", PERMISSION_REQUEST_STATUS_LABELS[request.status]],
    ],
    colors
  );

  y += 8;
  if (request.reason) {
    y = addSectionTitle(doc, "Motivo / justificación", y, colors);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(request.reason, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 8;
  }

  if (request.status === "rechazado" && request.rejection_reason) {
    y = addSectionTitle(doc, "Motivo de rechazo", y, colors);
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(request.rejection_reason, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 8;
  }

  y = ensureSpace(doc, y, 60);
  drawContractSignatures(
    doc,
    y,
    "Aprobador",
    request.employee_signature_data,
    request.employee_signed_by_name,
    request.employee_signed_at,
    request.approver_signature_data,
    request.approver_signed_by_name
      ? `${request.approver_signed_by_name}${approvingJobPositionName ? ` (${approvingJobPositionName})` : ""}`
      : null,
    request.approved_at,
    colors,
    "Firma del empleado:"
  );

  // Firma del Coordinador de RRHH (todos los documentos de empleados excepto contrato).
  await drawRrhhCoordinatorSignature(doc, y + 70, company);
  addFooter(doc, company);
  saveDoc(doc, `permiso-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

/**
 * Splits the raw commitments text (one commitment per line) into a numbered
 * list, wrapping each item with `doc.splitTextToSize` so long lines break
 * cleanly beneath their number rather than running off the page.
 */
function drawNumberedCommitments(doc: jsPDF, y: number, rawText: string, colors: DocColors, maxWidth = 180) {
  const items = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+\.\s*/, "").trim())
    .filter((line) => line.length > 0);

  doc.setFontSize(9);
  doc.setTextColor(20, 20, 20);
  let cursorY = y;
  items.forEach((item, idx) => {
    const numbered = `${idx + 1}. ${item}`;
    const lines = doc.splitTextToSize(numbered, maxWidth);
    cursorY = ensureSpace(doc, cursorY, lines.length * 4.5 + 2);
    doc.text(lines, 14, cursorY);
    cursorY += lines.length * 4.5 + 2;
  });
  return cursorY;
}

/**
 * Generates the printable "acta de compromiso" PDF for a memo: header with
 * employee + memo reference, numbered commitments, the legal clause, the
 * attendees photo (when present) and the signature block (2 or 3 signers).
 */
export async function generateMemoCommitmentPdf(
  commitment: MemoCommitment,
  memo: Memo,
  employee: Employee,
  company?: CompanyProfile | null,
  issuerJobPositionName?: string | null,
  employeeJobPositionName?: string | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Acta de Compromiso", employee.full_name, colors, company, logo);

  y = addSectionTitle(doc, "Datos del empleado y memorando de referencia", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Empleado", employee.full_name],
      ["Documento", employee.document_id],
      ["Cargo", employeeJobPositionName ?? "—"],
      ["Asunto del memorando", memo.subject],
      ["Fecha del memorando", new Date(memo.issued_at).toLocaleDateString("es-CO")],
      ["Quien hace el llamado", commitment.issuer_name],
      ["Cargo del llamante", issuerJobPositionName ?? "—"],
      ["Fecha del compromiso", commitment.created_at ? new Date(commitment.created_at).toLocaleDateString("es-CO") : "—"],
    ],
    colors
  );

  y = ensureSpace(doc, y + 8, 30);
  y = addSectionTitle(doc, "Compromisos del trabajador", y, colors);
  y = drawNumberedCommitments(doc, y, commitment.commitments_text, colors);

  y = ensureSpace(doc, y + 8, 40);
  y = addSectionTitle(doc, "Declaración y leyenda legal", y, colors);
  doc.setFontSize(9);
  doc.setTextColor(20, 20, 20);
  const clauseLines = doc.splitTextToSize(commitment.legal_clause, 180);
  y = ensureSpace(doc, y, clauseLines.length * 4.5 + 4);
  doc.text(clauseLines, 14, y);
  y += clauseLines.length * 4.5 + 8;

  if (commitment.attendees_photo_url) {
    const photoData = await loadImageAsDataUrl(commitment.attendees_photo_url);
    if (photoData) {
      y = ensureSpace(doc, y, 50);
      y = addSectionTitle(doc, "Foto de los asistentes a la reunión", y, colors);
      const photoW = 80;
      const photoH = 40;
      doc.setDrawColor(210, 210, 210);
      doc.rect(14, y, photoW, photoH);
      try {
        doc.addImage(photoData, "JPEG", 15, y + 1, photoW - 2, photoH - 2);
      } catch {
        // ignore malformed photo
      }
      y += photoH + 8;
    }
  }

  y = ensureSpace(doc, y, 55);
  const signers: CommitmentSigner[] = [
    {
      label: "Firma del trabajador:",
      signature: commitment.employee_signature_data,
      name: employee.full_name,
      signedAt: commitment.employee_signed_at,
    },
    {
      label: "Firma de quien hace el llamado (empleador):",
      signature: commitment.employer_signature_data,
      name: commitment.issuer_name,
      signedAt: commitment.employer_signed_at,
    },
  ];
  if (commitment.witness_name && commitment.witness_name.trim()) {
    signers.push({
      label: "Firma del testigo:",
      signature: commitment.witness_signature_data,
      name: commitment.witness_name,
      signedAt: commitment.witness_signed_at,
    });
  }
  y = drawCommitmentSignatures(doc, y, signers, colors);

  // Firma del Coordinador de RRHH (todos los documentos de empleados excepto contrato).
  await drawRrhhCoordinatorSignature(doc, y + 4, company);
  addFooter(doc, company);
  saveDoc(doc, `acta-compromiso-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

/** Generates a PDF listing of audit log entries (who did what, when, with which role/position). */
export async function generateAuditLogPdf(logs: AuditLog[], company?: CompanyProfile | null) {
  const colors = resolveColors(company);
  const doc = new jsPDF({ orientation: "landscape" });
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const y = addHeader(
    doc,
    "Log Transaccional de Auditoría",
    `Generado el ${new Date().toLocaleDateString("es-CO")}`,
    colors,
    company,
    logo
  );

  if (logs.length === 0) {
    doc.setFontSize(9);
    doc.text("No hay registros de auditoría.", 14, y);
  } else {
    autoTable(doc, {
      startY: y,
      head: [["Fecha y hora", "Usuario", "Cargo", "Rol", "Módulo", "Funcionalidad", "Acción"]],
      body: logs.map((log) => {
        const tableInfo = AUDIT_TABLE_LABELS[log.table_name] ?? { module: "—", label: log.table_name };
        return [
          new Date(log.created_at).toLocaleString("es-CO"),
          log.performed_by_name ?? "Sistema",
          log.job_position_name ?? "—",
          log.performed_by_role ?? "—",
          tableInfo.module,
          tableInfo.label,
          AUDIT_ACTION_LABELS[log.action],
        ];
      }),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255 },
      alternateRowStyles: { fillColor: colors.zebra },
      styles: { fontSize: 7.5, lineColor: [225, 225, 225], lineWidth: 0.2 },
    });
  }

  addFooter(doc, company);
  saveDoc(doc, `log-auditoria-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/** Generates the termination/notification act for an employee contract (motivo + acuse de recibo del empleado). */
export async function generateContractTerminationActPdf(
  contract: EmployeeContract,
  employee: Employee,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Acta de Finalización de Contrato", employee.full_name, colors, company, logo);

  y = addSectionTitle(doc, "Datos del contrato", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Empleado", employee.full_name],
      ["Documento", employee.document_id],
      ["N.º de contrato", contract.contract_number ?? "—"],
      ["Cargo", contract.position_title ?? "—"],
      ["Vigencia", `${contract.start_date} → ${contract.end_date ?? "indefinido"}`],
      [
        "Fecha de notificación",
        contract.termination_notified_at
          ? new Date(contract.termination_notified_at).toLocaleString("es-CO")
          : "—",
      ],
    ],
    colors
  );

  y += 8;
  y = addSectionTitle(doc, "Motivo de terminación", y, colors);
  doc.setFontSize(9);
  const lines = doc.splitTextToSize(contract.termination_reason ?? "—", 180);
  doc.text(lines, 14, y);
  y += lines.length * 4.5 + 12;

  y = ensureSpace(doc, y, 60);
  y = addSectionTitle(doc, "Firma", y, colors);
  const boxWidth = 85;
  const boxHeight = 32;
  doc.setFontSize(9);
  doc.text("Firma de notificación del empleado:", 14, y);
  doc.setDrawColor(200, 200, 200);
  doc.rect(14, y + 3, boxWidth, boxHeight);
  if (contract.employee_ack_signature_data) {
    try {
      doc.addImage(contract.employee_ack_signature_data, "PNG", 16, y + 5, boxWidth - 4, boxHeight - 4);
    } catch {
      // ignore malformed signature image
    }
  }
  doc.setFontSize(8);
  doc.text(employee.full_name, 14, y + boxHeight + 8);
  if (contract.employee_ack_signed_at) {
    doc.text(new Date(contract.employee_ack_signed_at).toLocaleString("es-CO"), 14, y + boxHeight + 13);
  }

  addFooter(doc, company);
  saveDoc(doc, `acta-finalizacion-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

/**
 * Draws the weekly schedule as a 7-column grid (one column per day of the week),
 * mirroring the on-screen WeeklyScheduleView: each activity is placed in the column
 * of every day it is scheduled on, ordered by start time. Days without activities
 * show "Sin actividades" in gray. autoTable handles pagination automatically.
 */
function drawWeeklyScheduleGrid(
  doc: jsPDF,
  startY: number,
  colors: DocColors,
  lines: {
    activityName: string;
    daysOfWeek: string[];
    startTime: string | null;
    endTime: string | null;
  }[]
): number {
  // Group activities by day of week — same logic as WeeklyScheduleView.
  const tasksByDay: Record<string, { name: string; start: string | null; end: string | null }[]> = {};
  for (const day of DAYS_OF_WEEK) tasksByDay[day.value] = [];
  for (const line of lines) {
    for (const day of line.daysOfWeek) {
      if (!tasksByDay[day]) continue;
      tasksByDay[day].push({ name: line.activityName, start: line.startTime, end: line.endTime });
    }
  }
  for (const day of DAYS_OF_WEEK) {
    tasksByDay[day.value].sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
  }

  const formatRange = (start: string | null, end: string | null) => {
    const s = start ? start.slice(0, 5) : null;
    const e = end ? end.slice(0, 5) : null;
    if (!s && !e) return null;
    return `${s ?? "—"} - ${e ?? "—"}`;
  };

  const head = [DAYS_OF_WEEK.map((d) => d.label)];
  const body: string[][] = [
    DAYS_OF_WEEK.map((day) => {
      const tasks = tasksByDay[day.value];
      if (tasks.length === 0) return "Sin actividades";
      return tasks
        .map((t) => {
          const range = formatRange(t.start, t.end);
          return range ? `${t.name}\n${range}` : t.name;
        })
        .join("\n");
    }),
  ];

  const colWidth = (doc.internal.pageSize.getWidth() - 28) / 7;

  autoTable(doc, {
    startY,
    head,
    body,
    theme: "grid",
    headStyles: { fillColor: colors.brand, textColor: 255, halign: "center", fontSize: 8 },
    bodyStyles: { fontSize: 7, valign: "top", cellPadding: 2, lineColor: [225, 225, 225], lineWidth: 0.2 },
    columnStyles: {
      0: { cellWidth: colWidth },
      1: { cellWidth: colWidth },
      2: { cellWidth: colWidth },
      3: { cellWidth: colWidth },
      4: { cellWidth: colWidth },
      5: { cellWidth: colWidth },
      6: { cellWidth: colWidth },
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.cell.raw === "Sin actividades") {
        data.cell.styles.textColor = [150, 150, 150];
        data.cell.styles.halign = "center";
        data.cell.styles.fontStyle = "italic";
      }
    },
  });
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

/** Generates the printable weekly work plan (schedule + recommendations) for a single employee. */
export async function generateWorkPlanPdf(
  employee: Employee,
  jobPositionName: string | null,
  recommendations: string | null,
  lines: {
    activityName: string;
    daysOfWeek: string[];
    startTime: string | null;
    endTime: string | null;
    instructions?: string | null;
    instructionsPdfUrl?: string | null;
  }[],
  company?: CompanyProfile | null,
  client?: {
    name?: string | null;
    contact_name?: string | null;
    contact_phone?: string | null;
    address?: string | null;
  } | null,
  returnDoc = false
): Promise<jsPDF | void> {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Plan de Trabajo", employee.full_name, colors, company, logo);
  const pageWidth = doc.internal.pageSize.getWidth();

  // Foto del empleado en la esquina superior derecha de la banda del encabezado
  // (no choca con la matriz de datos, que ocupa casi todo el ancho).
  const empPhoto = employee.photo_url ? await loadImageAsDataUrl(employee.photo_url) : null;
  if (empPhoto) {
    try {
      doc.addImage(empPhoto, imageFormatFromDataUrl(empPhoto), pageWidth - 26, 2, 22, 22);
    } catch {
      /* foto mal formada */
    }
  }

  y = addSectionTitle(doc, "Datos del empleado", y + 2, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Empleado", employee.full_name],
      ["Documento", employee.document_id],
      ["Celular", employee.phone ?? "—"],
      ["Cargo", jobPositionName ?? "—"],
    ],
    colors
  );

  if (client && (client.name || client.contact_name || client.contact_phone || client.address)) {
    y = ensureSpace(doc, y, 24);
    y += 6;
    y = addSectionTitle(doc, "Datos del cliente", y, colors);
    y = drawMatrix(
      doc,
      y,
      [
        ["Cliente", client.name ?? "—"],
        ["Contacto", client.contact_name ?? "—"],
        ["Teléfono", client.contact_phone ?? "—"],
        ...(client.address ? ([["Dirección", client.address]] as [string, string][]) : []),
      ],
      colors
    );
  }

  y += 8;
  y = addSectionTitle(doc, "Cronograma de actividades", y, colors);
  if (lines.length === 0) {
    doc.setFontSize(9);
    doc.text("No hay actividades programadas.", 14, y);
    y += 10;
  } else {
    y = drawWeeklyScheduleGrid(doc, y, colors, lines) + 10;
  }

  // Instrucciones concatenadas de cada actividad del plan.
  const instructionLines = lines.filter((l) => l.instructions && l.instructions.trim());
  if (instructionLines.length > 0) {
    y = ensureSpace(doc, y, 20);
    y += 2;
    y = addSectionTitle(doc, "Instrucciones de las actividades", y, colors);
    for (const l of instructionLines) {
      y = ensureSpace(doc, y, 16);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(60, 60, 60);
      doc.text(l.activityName, 14, y);
      y += 5;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(90, 90, 90);
      const wrapped = doc.splitTextToSize(l.instructions!.trim(), 180);
      doc.text(wrapped, 14, y);
      y += wrapped.length * 4 + 4;
    }
    doc.setTextColor(20, 20, 20);
  }

  if (recommendations) {
    y = ensureSpace(doc, y, 30);
    y = addSectionTitle(doc, "Recomendaciones", y, colors);
    doc.setFontSize(9);
    const lines2 = doc.splitTextToSize(recommendations, 180);
    doc.text(lines2, 14, y);
  }

  // Sección de firma del representante legal.
  y = ensureSpace(doc, y, 40);
  y += 15;
  const sigX = pageWidth / 2;

  // Imagen de la firma si está configurada.
  if (company?.legal_rep_signature_url) {
    const sigImg = await loadImageAsDataUrl(company.legal_rep_signature_url);
    if (sigImg) {
      try {
        doc.addImage(sigImg, imageFormatFromDataUrl(sigImg), sigX - 35, y - 12, 70, 20);
      } catch {
        // ignore malformed signature
      }
    }
  }

  // Línea de firma.
  doc.setDrawColor(80, 80, 80);
  doc.setLineWidth(0.4);
  doc.line(sigX - 50, y, sigX + 50, y);
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  doc.text(company?.legal_rep_name ?? "_______________________", sigX, y + 5, { align: "center" });
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text("Representante legal", sigX, y + 10, { align: "center" });
  if (company?.legal_name) {
    doc.text(company.legal_name, sigX, y + 14, { align: "center" });
  }
  if (company?.nit) {
    doc.text(`NIT: ${company.nit}`, sigX, y + 18, { align: "center" });
  }
  doc.text(
    `Fecha: ${new Date().toLocaleDateString("es-CO")}`,
    sigX,
    y + 22,
    { align: "center" }
  );
  doc.setTextColor(20, 20, 20);

  addFooter(doc, company);
  // Concatena el anexo PDF (instrucciones) de cada actividad que tenga uno,
  // para entregar el documento completo: plan + anexos por actividad.
  const planFileName = `plan-de-trabajo-${employee.full_name.replace(/\s+/g, "_")}.pdf`;
  const annexUrls = lines
    .map((l) => l.instructionsPdfUrl)
    .filter((u): u is string => !!u && /^https?:\/\//i.test(u));
  if (annexUrls.length > 0) {
    const mergedBlob = await mergePdfToBlob(doc, annexUrls);
    if (mergedBlob) {
      // Publicar: handlePublish hace doc.output("blob") y sube ese Blob.
      // Imprimir: descarga directa del Blob fusionado (no depende de .save()).
      if (returnDoc) return { output: () => mergedBlob } as unknown as jsPDF;
      saveBlobAs(mergedBlob, planFileName);
      return;
    }
  }
  if (returnDoc) return doc;
  saveDoc(doc, planFileName);
}

interface WorkPlansByClientPdfInput {
  workPlans: {
    id: string;
    employee_id: string;
    client_id: string | null;
    recommendations: string | null;
  }[];
  workPlanActivities: {
    work_plan_id: string;
    activity_id: string;
    days_of_week: string[];
    start_time: string | null;
    end_time: string | null;
  }[];
  activityNames: Record<string, string>;
  employeeNames: Record<string, string>;
  clientNames: Record<string, string>;
  company?: CompanyProfile | null;
}

/** Reporte de planes de trabajo agrupados por cliente, con firma del representante legal. */
export async function generateWorkPlansByClientPdf(input: WorkPlansByClientPdfInput) {
  const { workPlans, workPlanActivities, activityNames, employeeNames, clientNames, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Planes de trabajo por cliente", `Generado el ${new Date().toLocaleDateString("es-CO")}`, colors, company, logo);

  const byClient = new Map<string, typeof workPlans>();
  const noClient: typeof workPlans = [];
  for (const wp of workPlans) {
    if (wp.client_id) {
      if (!byClient.has(wp.client_id)) byClient.set(wp.client_id, []);
      byClient.get(wp.client_id)!.push(wp);
    } else {
      noClient.push(wp);
    }
  }

  const activitiesByPlan = new Map<string, typeof workPlanActivities>();
  for (const a of workPlanActivities) {
    if (!activitiesByPlan.has(a.work_plan_id)) activitiesByPlan.set(a.work_plan_id, []);
    activitiesByPlan.get(a.work_plan_id)!.push(a);
  }

  const renderClientSection = (clientId: string | null, plans: typeof workPlans) => {
    const clientName = clientId ? clientNames[clientId] ?? "Sin cliente" : "Sin cliente asignado";
    y = ensureSpace(doc, y, 20);
    y = addSectionTitle(doc, clientName, y, colors);
    const body: string[][] = [];
    for (const wp of plans) {
      const empName = employeeNames[wp.employee_id] ?? "—";
      const acts = activitiesByPlan.get(wp.id) ?? [];
      const actLines = acts
        .map((a) => {
          const name = activityNames[a.activity_id] ?? "Actividad";
          const days = (a.days_of_week ?? []).join(", ");
          const time = [a.start_time?.slice(0, 5), a.end_time?.slice(0, 5)].filter(Boolean).join(" - ");
          return `${name}${days ? ` (${days})` : ""}${time ? ` ${time}` : ""}`;
        })
        .join("; ");
      body.push([empName, actLines || "Sin actividades"]);
    }
    autoTable(doc, {
      startY: y,
      head: [["Empleado", "Actividades"]],
      body,
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      columnStyles: { 0: { cellWidth: 50 }, 1: { cellWidth: "auto" } },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  };

  for (const [clientId, plans] of byClient) {
    renderClientSection(clientId, plans);
  }
  if (noClient.length > 0) {
    renderClientSection(null, noClient);
  }

  y = ensureSpace(doc, y, 40);
  y += 15;
  const pageWidth = doc.internal.pageSize.getWidth();
  const sigX = pageWidth / 2;
  if (company?.legal_rep_signature_url) {
    const sigImg = await loadImageAsDataUrl(company.legal_rep_signature_url);
    if (sigImg) {
      try { doc.addImage(sigImg, imageFormatFromDataUrl(sigImg), sigX - 35, y - 12, 70, 20); } catch { /* */ }
    }
  }
  doc.setDrawColor(80, 80, 80);
  doc.setLineWidth(0.4);
  doc.line(sigX - 50, y, sigX + 50, y);
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  doc.text(company?.legal_rep_name ?? "_______________________", sigX, y + 5, { align: "center" });
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  doc.text("Representante legal", sigX, y + 10, { align: "center" });
  if (company?.legal_name) doc.text(company.legal_name, sigX, y + 14, { align: "center" });
  if (company?.nit) doc.text(`NIT: ${company.nit}`, sigX, y + 18, { align: "center" });
  doc.text(`Fecha: ${new Date().toLocaleDateString("es-CO")}`, sigX, y + 22, { align: "center" });
  doc.setTextColor(20, 20, 20);

  addFooter(doc, company);
  saveDoc(doc, `planes-de-trabajo-por-cliente-${new Date().toISOString().slice(0, 10)}.pdf`);
}
// ============================================================

const moneyPdf = (n: number) => `$ ${Number(n || 0).toLocaleString("es-CO")}`;

function shiftWorkHours(st: ShiftType | undefined): number {
  if (!st || !st.counts_as_work || !st.start_time || !st.end_time) return 0;
  const [sh, sm] = st.start_time.split(":").map(Number);
  const [eh, em] = st.end_time.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60;
  return Math.round((mins / 60) * 100) / 100;
}

function isoOf(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const PDF_DAY_CODES = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];

interface MonthlyShiftSchedulePdfInput {
  employees: { id: string; full_name: string; document_id?: string | null }[];
  entries: Record<string, Record<string, string>>; // empId -> dayIso -> shiftTypeId
  shiftTypes: ShiftType[];
  year: number;
  month: number;
  company?: CompanyProfile | null;
  holidayDates: string[];
  clientName?: string | null;
  employeeClientNames?: Record<string, string>;
}

/** Rejilla mensual calendarizada de turnos (empleado × día). */
export async function generateMonthlyShiftSchedulePdf(input: MonthlyShiftSchedulePdfInput) {
  const { employees, entries, shiftTypes, year, month, company, holidayDates, clientName, employeeClientNames } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF({ orientation: "landscape" });
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  const subtitle = clientName ? `${monthLabel} · Cliente: ${clientName}` : monthLabel;
  let y = addHeader(doc, "Programación de turnos", subtitle, colors, company, logo);

  const shiftMap = new Map(shiftTypes.map((s) => [s.id, s]));
  const holidaySet = new Set(holidayDates);
  const daysInMonth = new Date(year, month, 0).getDate();
  const dayHeader = ["Empleado", "Cliente", ...Array.from({ length: daysInMonth }, (_, i) => String(i + 1)), "Total h"];

  const body: string[][] = [];
  const fillMatrix: (RGB | null)[][] = [];
  for (const emp of employees) {
    const row = entries[emp.id] ?? {};
    let total = 0;
    const cells: string[] = [emp.full_name, employeeClientNames?.[emp.id] ?? "—"];
    const fills: (RGB | null)[] = [colors.soft, colors.soft];
    for (let d = 1; d <= daysInMonth; d++) {
      const dayIso = isoOf(year, month, d);
      const st = row[dayIso] ? shiftMap.get(row[dayIso]) : undefined;
      total += shiftWorkHours(st);
      cells.push(st ? st.name.slice(0, 2).toUpperCase() : "");
      if (st) fills.push(lighten(hexToRgb(st.color) ?? colors.brand, 0.82));
      else if (holidaySet.has(dayIso)) fills.push([253, 233, 180]);
      else if (PDF_DAY_CODES[new Date(dayIso + "T00:00:00").getDay()] === "dom") fills.push([254, 226, 226]);
      else fills.push(null);
    }
    cells.push(String(Math.round(total * 100) / 100));
    fills.push(null);
    body.push(cells);
    fillMatrix.push(fills);
  }

  y += 4;
  autoTable(doc, {
    startY: y,
    head: [dayHeader],
    body,
    theme: "grid",
    styles: { fontSize: 6, cellPadding: 1, halign: "center", lineColor: [220, 220, 220], lineWidth: 0.1 },
    headStyles: { fillColor: colors.brand, textColor: [255, 255, 255], fontSize: 6, halign: "center" },
    columnStyles: {
      0: { halign: "left", cellWidth: 42, fontStyle: "bold" },
      1: { halign: "left", cellWidth: 32 },
    },
    didParseCell: (data) => {
      if (data.section === "body") {
        const fills = fillMatrix[data.row.index];
        const fill = fills?.[data.column.index];
        if (fill) {
          data.cell.styles.fillColor = fill;
        }
      }
    },
  });

  let finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  // Convenciones: qué significa cada abreviatura de turno usada en la tabla.
  finalY = ensureSpace(doc, finalY, 24);
  finalY += 6;
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...colors.brand);
  doc.text("Convenciones:", 14, finalY);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(60, 60, 60);
  let legendX = 14;
  let legendY = finalY + 5;
  const pageWidth = doc.internal.pageSize.getWidth();
  for (const st of shiftTypes) {
    const label = `${st.name.slice(0, 2).toUpperCase()} = ${st.name}`;
    const swatchColor = hexToRgb(st.color) ?? colors.brand;
    const textWidth = doc.getTextWidth(label);
    const entryWidth = textWidth + 12;
    if (legendX + entryWidth > pageWidth - 14) {
      legendX = 14;
      legendY += 5;
    }
    doc.setFillColor(...swatchColor);
    doc.rect(legendX, legendY - 3, 3, 3, "F");
    doc.text(label, legendX + 5, legendY);
    legendX += entryWidth;
  }
  doc.setTextColor(20, 20, 20);

  addFooter(doc, company);
  saveDoc(doc, `turnos-${year}-${String(month).padStart(2, "0")}.pdf`);
}

interface PayslipPdfInput {
  employee: Employee;
  line: PayrollRunLine;
  year: number;
  month: number;
  company?: CompanyProfile | null;
  /** Parámetros de Tarifas (código -> valor) para mostrar el % de cada concepto. */
  wageParams?: Record<string, number>;
  /** Etiqueta del periodo, ej. "Primera quincena"; si se omite se muestra solo el mes. */
  periodLabel?: string;
}

/** Códigos de Tarifas asociados a cada concepto del desprendible. */
const PAYSLIP_CONCEPT_WAGE_CODE: Record<string, string> = {
  extra_diurna: "hora_extra_diurna",
  extra_nocturna: "hora_extra_nocturna",
  recargo_nocturno: "recargo_nocturno",
  dominical_festivo: "dominical_festivo",
  extra_dominical_diurna: "extra_dominical_diurna",
  extra_dominical_nocturna: "extra_dominical_nocturna",
  incapacidad: "incapacidad_pct_empleador",
  salud: "salud_empleado",
  pension: "pension_empleado",
  cesantias: "cesantias",
  intereses_cesantias: "intereses_cesantias",
  prima: "prima",
  vacaciones: "vacaciones_prov",
};

/** Nombre del concepto con su % de Tarifas al lado, ej. "Recargo nocturno (35%)". */
function conceptWithPct(label: string, key: string, wageParams?: Record<string, number>): string {
  const code = PAYSLIP_CONCEPT_WAGE_CODE[key];
  const pct = code ? wageParams?.[code] : undefined;
  if (pct == null || !Number.isFinite(pct)) return label;
  const formatted = Number.isInteger(pct) ? pct : Math.round(pct * 100) / 100;
  return `${label} (${formatted}%)`;
}

function drawPayslip(
  doc: jsPDF,
  startY: number,
  colors: DocColors,
  employee: Employee,
  line: PayrollRunLine,
  year: number,
  month: number,
  wageParams?: Record<string, number>,
  periodLabel?: string
): number {
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  const periodPart = periodLabel ? ` — ${periodLabel}` : "";
  let y = startY;
  y = addSectionTitle(doc, `Desprendible de pago — ${monthLabel}${periodPart}`, y, colors);
  y = drawMatrix(
    doc,
    y,
    [
      ["Empleado", employee.full_name],
      ["Documento", employee.document_id],
      ["Salario base", moneyPdf(line.base_salary)],
      ["Auxilio de transporte", moneyPdf(line.transport_allowance)],
      ["Días trabajados", String(line.worked_days ?? 0)],
    ],
    colors
  );

  y += 6;
  y = addSectionTitle(doc, "Devengados", y, colors);
  // Días de incapacidad calculados desde el valor pagado y la tarifa diaria al
  // % paramétrico (incapacidad_pct_empleador). Los conceptos por horas van en
  // la columna "Horas"; los conceptos por días (incapacidad) en "Días".
  const incapPct = wageParams?.["incapacidad_pct_empleador"] ?? 66.67;
  const dailySalary = line.base_salary > 0 ? line.base_salary / 30 : 0;
  const incapDays = (dailySalary > 0 && (line.incapacidad_pay ?? 0) > 0)
    ? String(Math.round(((line.incapacidad_pay ?? 0) / (dailySalary * incapPct / 100)) * 10) / 10)
    : "";

  const devengadosBody: string[][] = [];
  // Días trabajados (turnos con counts_as_worked_day = true).
  if ((line.worked_days ?? 0) > 0) {
    devengadosBody.push(["Días trabajados", "", String(line.worked_days), moneyPdf(line.ordinary_pay)]);
  } else {
    devengadosBody.push(["Ordinarias", String(line.ordinary_hours), "", moneyPdf(line.ordinary_pay)]);
  }
  devengadosBody.push([conceptWithPct("Extra diurna", "extra_diurna", wageParams), String(line.extra_diurna_hours), "", moneyPdf(line.extra_diurna_pay)]);
  devengadosBody.push([conceptWithPct("Extra nocturna", "extra_nocturna", wageParams), String(line.extra_nocturna_hours), "", moneyPdf(line.extra_nocturna_pay)]);
  devengadosBody.push([conceptWithPct("Recargo nocturno", "recargo_nocturno", wageParams), String(line.recargo_nocturno_hours), "", moneyPdf(line.recargo_nocturno_pay)]);
  devengadosBody.push([conceptWithPct("Dominical/festivo", "dominical_festivo", wageParams), String(line.dominical_festivo_hours), "", moneyPdf(line.dominical_festivo_pay)]);
  devengadosBody.push([conceptWithPct("Extra dominical diurna", "extra_dominical_diurna", wageParams), String(line.extra_dominical_diurna_hours), "", moneyPdf(line.extra_dominical_diurna_pay)]);
  devengadosBody.push([conceptWithPct("Extra dominical nocturna", "extra_dominical_nocturna", wageParams), String(line.extra_dominical_nocturna_hours), "", moneyPdf(line.extra_dominical_nocturna_pay)]);
  if ((line.incapacidad_pay ?? 0) > 0) {
    devengadosBody.push([
      conceptWithPct("Incapacidad (EPS/ARL)", "incapacidad", wageParams),
      "",
      incapDays,
      moneyPdf(line.incapacidad_pay),
    ]);
  }
  devengadosBody.push(["Novedades (bonos)", "", "", moneyPdf(line.novedades_bonuses)]);
  devengadosBody.push(["Auxilio de transporte", "", "", moneyPdf(line.transport_allowance)]);
  // Sub-bloque "Bonos y auxilios no salariales": no llevan horas/días asociado
  // y no afectan seguridad social ni prestaciones. Se muestra solo cuando el
  // empleado tiene al menos un bono configurado, antes del total.
  let subHeaderIdx = -1;
  if ((line.non_salary_bonuses_total ?? 0) > 0) {
    subHeaderIdx = devengadosBody.length;
    devengadosBody.push(["Bonos y auxilios no salariales", "", "", ""]);
  devengadosBody.push(
    [conceptWithPct("Extra diurna", "extra_diurna", wageParams), String(line.extra_diurna_hours), "", moneyPdf(line.extra_diurna_pay)],
    [conceptWithPct("Extra nocturna", "extra_nocturna", wageParams), String(line.extra_nocturna_hours), "", moneyPdf(line.extra_nocturna_pay)],
    [conceptWithPct("Recargo nocturno", "recargo_nocturno", wageParams), String(line.recargo_nocturno_hours), "", moneyPdf(line.recargo_nocturno_pay)],
    [conceptWithPct("Dominical/festivo", "dominical_festivo", wageParams), String(line.dominical_festivo_hours), "", moneyPdf(line.dominical_festivo_pay)],
    [conceptWithPct("Extra dominical diurna", "extra_dominical_diurna", wageParams), String(line.extra_dominical_diurna_hours), "", moneyPdf(line.extra_dominical_diurna_pay)],
    [conceptWithPct("Extra dominical nocturna", "extra_dominical_nocturna", wageParams), String(line.extra_dominical_nocturna_hours), "", moneyPdf(line.extra_dominical_nocturna_pay)],
  );
  }
  devengadosBody.push(["Total devengado", "", "", moneyPdf(line.gross_total)]);
  const totalDevengadoIdx = devengadosBody.length - 1;
  autoTable(doc, {
    startY: y,
    head: [["Concepto", "Horas", "Días", "Valor"]],
    body: devengadosBody,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2, lineColor: [225, 225, 225], lineWidth: 0.2 },
    headStyles: { fillColor: colors.brand, textColor: [255, 255, 255] },
    columnStyles: { 1: { halign: "right", cellWidth: 18 }, 2: { halign: "right", cellWidth: 18 }, 3: { halign: "right" } },
    didParseCell: (data) => {
      if (data.section !== "body") return;
      if (data.row.index === totalDevengadoIdx) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = colors.soft;
      } else if (data.row.index === subHeaderIdx) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = colors.zebra;
      }
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  y = ensureSpace(doc, y, 50);
  y += 6;
  y = addSectionTitle(doc, "Deducciones", y, colors);
  autoTable(doc, {
    startY: y,
    head: [["Concepto", "Valor"]],
    body: [
      [conceptWithPct("Salud (empleado)", "salud", wageParams), moneyPdf(line.health_deduction)],
      [conceptWithPct("Pensión (empleado)", "pension", wageParams), moneyPdf(line.pension_deduction)],
      ["Novedades (descuentos)", moneyPdf(line.novedades_deductions)],
      ["Total deducciones", moneyPdf(line.health_deduction + line.pension_deduction + line.novedades_deductions)],
      ["Neto a pagar", moneyPdf(line.net_total)],
    ],
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2, lineColor: [225, 225, 225], lineWidth: 0.2 },
    headStyles: { fillColor: colors.brand, textColor: [255, 255, 255] },
    columnStyles: { 1: { halign: "right" } },
    didParseCell: (data) => {
      if (data.section === "body" && (data.row.index === 3 || data.row.index === 4)) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = colors.soft;
      }
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

  y = ensureSpace(doc, y, 40);
  y += 6;
  y = addSectionTitle(doc, "Provisión de prestaciones (cargo del empleador)", y, colors);
  autoTable(doc, {
    startY: y,
    head: [["Concepto", "Valor"]],
    body: [
      [conceptWithPct("Cesantías", "cesantias", wageParams), moneyPdf(line.cesantias_prov)],
      [conceptWithPct("Intereses sobre cesantías", "intereses_cesantias", wageParams), moneyPdf(line.intereses_cesantias_prov)],
      [conceptWithPct("Prima de servicios", "prima", wageParams), moneyPdf(line.prima_prov)],
      [conceptWithPct("Vacaciones", "vacaciones", wageParams), moneyPdf(line.vacaciones_prov)],
    ],
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2, lineColor: [225, 225, 225], lineWidth: 0.2 },
    headStyles: { fillColor: colors.brand, textColor: [255, 255, 255] },
    columnStyles: { 1: { halign: "right" } },
  });

  // Cuadrícula de turnos del período: muestra el código/nombre del turno aplicado
  // cada día, en una grilla tipo calendario (7 columnas = días de la semana).
  const detail = (line.detail as unknown as { date: string; shift: string; note: string }[] | null) ?? [];
  if (detail.length > 0) {
    const pageWidth = doc.internal.pageSize.getWidth();
    y = ensureSpace(doc, (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10, 40);
    y += 6;
    y = addSectionTitle(doc, "Turnos aplicados en el período", y, colors);

    // Mapa fecha -> nombre corto del turno (código o primera palabra del nombre).
    const shiftByDate = new Map<string, string>();
    for (const d of detail) {
      const code = d.shift.split(/\s+/)[0]?.slice(0, 6) ?? "—";
      shiftByDate.set(d.date, code);
    }

    // Construir la grilla: filas = semanas, columnas = Lun..Dom.
    const daysInMonth = new Date(year, month, 0).getDate();
    const cellW = (pageWidth - 28) / 7;
    const cellH = 12;
    const dayLabels = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

    // Encabezado de días.
    doc.setFontSize(6.5);
    doc.setTextColor(255, 255, 255);
    for (let c = 0; c < 7; c++) {
      doc.setFillColor(...colors.brand);
      doc.rect(14 + c * cellW, y, cellW, 6, "F");
      doc.text(dayLabels[c], 14 + c * cellW + cellW / 2, y + 4, { align: "center" });
    }
    y += 6;

    // Primera fila: puede empezar en un día distinto a lunes.
    const firstDay = new Date(year, month - 1, 1);
    let startWeekday = firstDay.getDay(); // 0=Dom..6=Sab
    startWeekday = startWeekday === 0 ? 6 : startWeekday - 1; // convertir a 0=Lun

    let col = startWeekday;
    let dayNum = 1;
    doc.setFontSize(6);
    doc.setTextColor(60, 60, 60);

    while (dayNum <= daysInMonth) {
      if (col === 7) { col = 0; y += cellH; }
      // Celda del día.
      const x = 14 + col * cellW;
      const dateIso = `${year}-${String(month).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      const shiftCode = shiftByDate.get(dateIso);

      doc.setDrawColor(220, 220, 220);
      doc.setFillColor(250, 250, 250);
      doc.rect(x, y, cellW, cellH, "FD");

      // Número del día.
      doc.setFont("helvetica", "normal");
      doc.setTextColor(120, 120, 120);
      doc.text(String(dayNum), x + 1.5, y + 4);

      // Código del turno (si hay).
      if (shiftCode) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(...colors.brand);
        doc.text(shiftCode, x + cellW / 2, y + 8, { align: "center" });
      }
      dayNum++;
      col++;
    }
    y += cellH + 4;
    doc.setTextColor(20, 20, 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
  }

  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

/** Desprendible de pago individual. */
export async function generatePayslipPdf(input: PayslipPdfInput) {
  const { employee, line, year, month, company, wageParams, periodLabel } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const y = addHeader(doc, "Desprendible de pago", employee.full_name, colors, company, logo);
  const finalY = drawPayslip(doc, y + 2, colors, employee, line, year, month, wageParams, periodLabel);
  // Firma del Coordinador de RRHH (todos los documentos de empleados excepto contrato).
  await drawRrhhCoordinatorSignature(doc, finalY + 8, company);
  addFooter(doc, company);
  saveDoc(doc, `desprendible-${employee.full_name.replace(/\s+/g, "_")}-${year}-${month}.pdf`);
}

interface PayrollRunSummaryPdfInput {
  lines: PayrollRunLine[];
  employees: Employee[];
  year: number;
  month: number;
  company?: CompanyProfile | null;
  /** Etiqueta del periodo, ej. "Primera quincena" o "Mes completo (consolidado)". */
  periodLabel?: string;
}

/** Resumen de nómina del mes (todos los empleados + totales). */
export async function generatePayrollRunSummaryPdf(input: PayrollRunSummaryPdfInput) {
  const { lines, employees, year, month, company, periodLabel } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF({ orientation: "landscape" });
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  const subtitle = periodLabel ? `${monthLabel} — ${periodLabel}` : monthLabel;
  let y = addHeader(doc, "Resumen de nómina", subtitle, colors, company, logo);

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const sum = (sel: (l: PayrollRunLine) => number) => lines.reduce((a, l) => a + sel(l), 0);

  y += 4;
  autoTable(doc, {
    startY: y,
    head: [["Empleado", "Salario base", "Ordinaria", "Extras", "Recargo noct.", "Dominical", "Incapacidad", "Novedades", "Salud", "Pensión", "Neto"]],
    body: lines.map((l) => {
      const emp = empMap.get(l.employee_id);
      return [
        emp?.full_name ?? "—",
        moneyPdf(l.base_salary),
        moneyPdf(l.ordinary_pay),
        moneyPdf(l.extra_diurna_pay + l.extra_nocturna_pay + l.extra_dominical_diurna_pay + l.extra_dominical_nocturna_pay),
        moneyPdf(l.recargo_nocturno_pay),
        moneyPdf(l.dominical_festivo_pay),
        moneyPdf(l.incapacidad_pay ?? 0),
        moneyPdf(l.novedades_bonuses - l.novedades_deductions),
        moneyPdf(l.health_deduction),
        moneyPdf(l.pension_deduction),
        moneyPdf(l.net_total),
      ];
    }),
    foot: [[
      "TOTAL",
      moneyPdf(sum((l) => l.base_salary)),
      moneyPdf(sum((l) => l.ordinary_pay)),
      moneyPdf(sum((l) => l.extra_diurna_pay + l.extra_nocturna_pay + l.extra_dominical_diurna_pay + l.extra_dominical_nocturna_pay)),
      moneyPdf(sum((l) => l.recargo_nocturno_pay)),
      moneyPdf(sum((l) => l.dominical_festivo_pay)),
      moneyPdf(sum((l) => l.incapacidad_pay ?? 0)),
      moneyPdf(sum((l) => l.novedades_bonuses - l.novedades_deductions)),
      moneyPdf(sum((l) => l.health_deduction)),
      moneyPdf(sum((l) => l.pension_deduction)),
      moneyPdf(sum((l) => l.net_total)),
    ]],
    theme: "grid",
    styles: { fontSize: 8, cellPadding: 2, lineColor: [225, 225, 225], lineWidth: 0.2 },
    headStyles: { fillColor: colors.brand, textColor: [255, 255, 255] },
    footStyles: { fillColor: colors.soft, textColor: [20, 20, 20], fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 60 },
      1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" },
      5: { halign: "right" }, 6: { halign: "right" }, 7: { halign: "right" }, 8: { halign: "right" }, 9: { halign: "right" }, 10: { halign: "right" },
    },
  });

  addFooter(doc, company);
  saveDoc(doc, `resumen-nomina-${year}-${String(month).padStart(2, "0")}.pdf`);
}

interface AllPayslipsPdfInput {
  lines: PayrollRunLine[];
  employees: Employee[];
  year: number;
  month: number;
  company?: CompanyProfile | null;
  wageParams?: Record<string, number>;
  periodLabel?: string;
}

/** Desprendibles del mes en lote (un empleado por página). */
export async function generateAllPayslipsPdf(input: AllPayslipsPdfInput) {
  const { lines, employees, year, month, company, wageParams, periodLabel } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const empMap = new Map(employees.map((e) => [e.id, e]));
  lines.forEach((line, idx) => {
    const emp = empMap.get(line.employee_id);
    if (!emp) return;
    if (idx > 0) doc.addPage();
    const y = addHeader(doc, "Desprendible de pago", emp.full_name, colors, company, logo);
    drawPayslip(doc, y + 2, colors, emp, line, year, month, wageParams, periodLabel);
  });
    addFooter(doc, company);
  saveDoc(doc, `desprendibles-${year}-${String(month).padStart(2, "0")}.pdf`);
}

// ============================================================
// Módulo Marcaciones (control de asistencia con QR)
// ============================================================

interface AttendanceReportPdfInput {
  employees: { id: string; full_name: string; document_id?: string | null }[];
  worked: Record<string, Record<string, number>>; // empId -> dayIso -> hours
  scheduled: Record<string, Record<string, number>>; // empId -> dayIso -> hours
  year: number;
  month: number;
  company?: CompanyProfile | null;
  holidayDates: string[];
  employeeClientNames?: Record<string, string>;
  scopeLabel?: string; // "Cliente: X" | "Empleado: Y" | vacío = todos
}

function fmtHours(n: number): string {
  if (!n) return "";
  return String(Math.round(n * 100) / 100);
}

/** Rejilla mensual landscape: por empleado, filas Marcado / Programado / Diferencia. */
export async function generateAttendanceReportPdf(input: AttendanceReportPdfInput) {
  const { employees, worked, scheduled, year, month, company, holidayDates, employeeClientNames, scopeLabel } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF({ orientation: "landscape" });
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  const subtitle = scopeLabel ? `${monthLabel} · ${scopeLabel}` : monthLabel;
  let y = addHeader(doc, "Reporte de marcaciones", subtitle, colors, company, logo);

  const holidaySet = new Set(holidayDates);
  const daysInMonth = new Date(year, month, 0).getDate();
  const head = ["Empleado", "Cliente", "Concepto", ...Array.from({ length: daysInMonth }, (_, i) => String(i + 1)), "Total mes"];

  const body: string[][] = [];
  const diffFills: (RGB | null)[][] = [];
  for (const emp of employees) {
    const wRow = worked[emp.id] ?? {};
    const sRow = scheduled[emp.id] ?? {};
    let totalW = 0;
    let totalS = 0;
    const workedCells: string[] = [];
    const schedCells: string[] = [];
    const diffCells: string[] = [];
    const fillsA: (RGB | null)[] = [colors.soft, colors.soft, colors.soft];
    const fillsB: (RGB | null)[] = [null, null, null];
    const fillsC: (RGB | null)[] = [null, null, null];
    for (let d = 1; d <= daysInMonth; d++) {
      const dayIso = isoOf(year, month, d);
      const w = wRow[dayIso] ?? 0;
      const s = sRow[dayIso] ?? 0;
      const diff = Math.round((w - s) * 100) / 100;
      totalW += w;
      totalS += s;
      workedCells.push(fmtHours(w));
      schedCells.push(fmtHours(s));
      diffCells.push(diff === 0 ? "" : fmtHours(diff));
      const isSun = new Date(dayIso + "T00:00:00").getDay() === 0;
      if (holidaySet.has(dayIso)) {
        fillsA.push([253, 233, 180]);
        fillsB.push([253, 233, 180]);
        fillsC.push([253, 233, 180]);
      } else if (isSun) {
        fillsA.push([254, 226, 226]);
        fillsB.push([254, 226, 226]);
        fillsC.push([254, 226, 226]);
      } else {
        fillsA.push(null);
        fillsB.push(null);
        fillsC.push(null);
      }
      // Diferencia: rojo claro si negativo, verde claro si positivo.
      if (diff < 0) fillsC[fillsC.length - 1] = [254, 226, 226];
      else if (diff > 0) fillsC[fillsC.length - 1] = [226, 246, 226];
    }
    const clientName = employeeClientNames?.[emp.id] ?? "—";
    // Marcado
    body.push([emp.full_name, clientName, "Marcado", ...workedCells, fmtHours(totalW)]);
    diffFills.push(fillsA.concat([null]));
    // Programado
    body.push(["", "", "Programado", ...schedCells, fmtHours(totalS)]);
    diffFills.push(fillsB.concat([null]));
    // Diferencia
    body.push(["", "", "Diferencia", ...diffCells, fmtHours(Math.round((totalW - totalS) * 100) / 100)]);
    diffFills.push(fillsC.concat([null]));
  }

  y += 4;
  autoTable(doc, {
    startY: y,
    head: [head],
    body,
    theme: "grid",
    styles: { fontSize: 6, cellPadding: 1, halign: "center", lineColor: [220, 220, 220], lineWidth: 0.1 },
    headStyles: { fillColor: colors.brand, textColor: [255, 255, 255], fontSize: 6, halign: "center" },
    columnStyles: {
      0: { halign: "left", cellWidth: 40, fontStyle: "bold" },
      1: { halign: "left", cellWidth: 28 },
      2: { halign: "left", cellWidth: 22, fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.section === "body") {
        const fills = diffFills[data.row.index];
        const fill = fills?.[data.column.index];
        if (fill) data.cell.styles.fillColor = fill;
      }
    },
  });

  let finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  finalY = ensureSpace(doc, finalY, 16);
  finalY += 6;
  doc.setFontSize(8);
  doc.setTextColor(...colors.brand);
  doc.setFont("helvetica", "bold");
  doc.text("Leyenda:", 14, finalY);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(60, 60, 60);
  doc.text(
    "Marcado = horas trabajadas (pares ingreso→salida asignadas al día del ingreso).  Programado = horas del turno.  Diferencia = Marcado − Programado.",
    14,
    finalY + 5
  );
  doc.setTextColor(20, 20, 20);

  addFooter(doc, company);
  saveDoc(doc, `reporte-marcaciones-${year}-${String(month).padStart(2, "0")}.pdf`);
}

interface AttendanceAlertsPdfInput {
  alerts: {
    employeeName: string;
    documentId?: string | null;
    jobPositionName?: string | null;
    clientSite: string;
    scheduledStart: string;
    delayMinutes: number;
  }[];
  dateLabel: string;
  company?: CompanyProfile | null;
}

/** Tabla simple de alertas de "no marcó ingreso" para un día. */
export async function generateAttendanceAlertsPdf(input: AttendanceAlertsPdfInput) {
  const { alerts, dateLabel, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Alertas de marcación", dateLabel, colors, company, logo);

  if (alerts.length === 0) {
    y += 6;
    doc.setFontSize(11);
    doc.setTextColor(60, 60, 60);
    doc.text("Sin alertas: todos los empleados con turno programado marcaron su ingreso.", 14, y);
    addFooter(doc, company);
    saveDoc(doc, `alertas-marcacion-${dateLabel}.pdf`);
    return;
  }

  const head = ["Empleado", "Documento", "Cargo", "Cliente / Sede esperado", "Ingreso prog.", "Retraso (min)"];
  const body = alerts.map((a) => [
    a.employeeName,
    a.documentId ?? "—",
    a.jobPositionName ?? "—",
    a.clientSite,
    a.scheduledStart,
    String(a.delayMinutes),
  ]);

  y += 4;
  autoTable(doc, {
    startY: y,
    head: [head],
    body,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2, halign: "left", lineColor: [220, 220, 220], lineWidth: 0.1 },
    headStyles: { fillColor: colors.brand, textColor: [255, 255, 255], fontSize: 9, halign: "left" },
    columnStyles: { 0: { fontStyle: "bold" } },
  });

  addFooter(doc, company);
  saveDoc(doc, `alertas-marcacion-${dateLabel}.pdf`);
}

interface CheckpointQrPdfInput {
  name: string;
  qrToken: string;
  clientName: string;
  siteName?: string | null;
  siteAddress?: string | null;
  imageUrl?: string | null;
  company?: CompanyProfile | null;
}

/** PDF imprimible con el QR del punto de marcación y sus datos, listo para pegar en el sitio. */
export async function generateCheckpointQrPdf(input: CheckpointQrPdfInput) {
  const { name, qrToken, clientName, siteName, siteAddress, imageUrl, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Punto de marcación", name, colors, company, logo);

  // QR embebido (data URL PNG).
  let qrDataUrl: string | null = null;
  try {
    qrDataUrl = await QRCode.toDataURL(qrToken, { width: 600, margin: 1 });
  } catch {
    qrDataUrl = null;
  }

  y += 10;
  const pageWidth = doc.internal.pageSize.getWidth();
  if (qrDataUrl) {
    const size = 110;
    const x = (pageWidth - size) / 2;
    doc.setFillColor(...colors.soft);
    doc.roundedRect(x - 6, y - 6, size + 12, size + 12, 3, 3, "F");
    try {
      doc.addImage(qrDataUrl, imageFormatFromDataUrl(qrDataUrl), x, y, size, size);
    } catch {
      // ignore
    }
    y += size + 14;
  }

  doc.setTextColor(...colors.brand);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(name, pageWidth / 2, y, { align: "center" });
  y += 8;
  doc.setFontSize(11);
  doc.setTextColor(50, 50, 50);
  doc.text(`Cliente: ${clientName}`, pageWidth / 2, y, { align: "center" });
  if (siteName) {
    y += 6;
    doc.text(`Sede: ${siteName}`, pageWidth / 2, y, { align: "center" });
  }
  if (siteAddress) {
    y += 6;
    doc.setFontSize(9);
    doc.setTextColor(110, 110, 110);
    const lines = doc.splitTextToSize(siteAddress, pageWidth - 60);
    doc.text(lines, pageWidth / 2, y, { align: "center" });
    y += lines.length * 5;
  }

  if (imageUrl) {
    const imgData = await loadImageAsDataUrl(imageUrl);
    if (imgData) {
      const imgSize = 40;
      const imgX = (pageWidth - imgSize) / 2;
      y += 8;
      try {
        doc.addImage(imgData, imageFormatFromDataUrl(imgData), imgX, y, imgSize, imgSize);
      } catch {
        // ignore malformed image
      }
      y += imgSize + 6;
    }
  }

  y = Math.max(y, 240);
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.setFont("helvetica", "italic");
  const note = "Pega este código en la entrada del sitio. El empleado lo escanea desde el módulo Marcaciones para registrar su ingreso/salida.";
  const noteLines = doc.splitTextToSize(note, pageWidth - 50);
  doc.text(noteLines, pageWidth / 2, y, { align: "center" });

  addFooter(doc, company);
  saveDoc(doc, `qr-punto-${name.replace(/\s+/g, "-").toLowerCase()}.pdf`);
}

export interface SiteQrPdfInput {
  siteName: string;
  siteAddress?: string | null;
  clientName: string;
  signedToken: string;
  domain: string;
  company?: CompanyProfile | null;
}

/** URL pública de marcación que codifica el QR de la sede. */
export function siteQrUrl(domain: string, signedToken: string): string {
  const base = domain.replace(/\/$/, "");
  return `${base}/m/${signedToken}`;
}

/** Dibuja una página del QR de sede dentro de un jsPDF (individual o por lote). */
async function drawSiteQrPage(doc: jsPDF, input: SiteQrPdfInput, isFirst: boolean) {
  const { siteName, siteAddress, clientName, signedToken, domain, company } = input;
  const colors = resolveColors(company);
  if (!isFirst) doc.addPage();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Marca tu ingreso", siteName, colors, company, logo);
  const pageWidth = doc.internal.pageSize.getWidth();

  const url = siteQrUrl(domain, signedToken);
  let qrDataUrl: string | null = null;
  try {
    qrDataUrl = await QRCode.toDataURL(url, { width: 800, margin: 1 });
  } catch {
    qrDataUrl = null;
  }

  y += 6;
  if (qrDataUrl) {
    const size = 130;
    const x = (pageWidth - size) / 2;
    doc.setFillColor(...colors.soft);
    doc.roundedRect(x - 8, y - 8, size + 16, size + 16, 4, 4, "F");
    try {
      doc.addImage(qrDataUrl, imageFormatFromDataUrl(qrDataUrl), x, y, size, size);
    } catch {
      // ignore
    }
    y += size + 12;
  }

  doc.setTextColor(...colors.brand);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(siteName, pageWidth / 2, y, { align: "center" });
  y += 8;
  doc.setFontSize(12);
  doc.setTextColor(60, 60, 60);
  doc.text(`Cliente: ${clientName}`, pageWidth / 2, y, { align: "center" });
  if (siteAddress) {
    y += 7;
    doc.setFontSize(10);
    doc.setTextColor(110, 110, 110);
    const lines = doc.splitTextToSize(siteAddress, pageWidth - 60);
    doc.text(lines, pageWidth / 2, y, { align: "center" });
    y += lines.length * 5;
  }

  // Pictogramas / pasos con texto grande y un círculo verde "ENTRAR".
  y = Math.max(y, 250);
  const steps = [
    "1. Abra la cámara de su celular",
    "2. Apunte al código QR",
    "3. Toque el botón verde ENTRAR",
  ];
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...colors.brand);
  for (const step of steps) {
    y += 9;
    doc.text(step, pageWidth / 2, y, { align: "center" });
  }
  y += 16;
  doc.setFillColor(...colors.brand);
  doc.circle(pageWidth / 2, y, 12, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text("ENTRAR", pageWidth / 2, y + 1.5, { align: "center" });

  addFooter(doc, company);
}

/** PDF imprimible tamaño carta con el QR de una sede: logo, cliente, sede, QR grande y pasos pictográficos. */
export async function generateSiteQrPdf(input: SiteQrPdfInput) {
  const doc = new jsPDF();
  await drawSiteQrPage(doc, input, true);
  saveDoc(doc, `qr-sede-${input.siteName.replace(/\s+/g, "-").toLowerCase()}.pdf`);
}

/** PDF con los QR de todas las sedes de un cliente (una página por sede). */
export async function generateAllSiteQrsPdf(inputs: SiteQrPdfInput[]) {
  const doc = new jsPDF();
  for (let i = 0; i < inputs.length; i++) {
    await drawSiteQrPage(doc, inputs[i], i === 0);
  }
  saveDoc(doc, `qr-sedes-${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ============================================================
// Bitácora de clientes — reporte cronológico "antes y después"
// ============================================================

export interface LogbookPdfMaterial {
  name: string;
  quantity: number;
}

export interface LogbookPdfEntry {
  entry: LogbookEntry;
  typeName: string;
  clientName: string;
  clientPhotoUrl?: string | null;
  materials: LogbookPdfMaterial[];
}

const LOGBOOK_PDF_STATUS_LABEL: Record<string, string> = {
  pendiente: "Pendiente",
  resuelta: "Resuelta",
  validada: "Validada",
  rechazada: "Rechazada",
};

function fmtDateTime(value: string | null): string {
  return value ? new Date(value).toLocaleString("es-CO") : "—";
}

function drawLogbookEvidence(
  doc: jsPDF,
  y: number,
  label: string,
  url: string | null,
  type: string | null,
  colors: DocColors
): number {
  if (!url) return y;
  y = ensureSpace(doc, y, 24);
  doc.setFontSize(9);
  doc.setTextColor(...colors.brand);
  doc.text(label, 14, y);
  doc.setTextColor(20, 20, 20);
  y += 5;
  doc.setFontSize(8);
  doc.setTextColor(80, 80, 80);
  const prefix = type === "video" ? "Ver video: " : "Evidencia disponible en: ";
  const lines = doc.splitTextToSize(prefix + url, 180);
  for (const line of lines) {
    y = ensureSpace(doc, y, 6);
    doc.textWithLink(line, 14, y, { url });
    y += 5;
  }
  doc.setTextColor(20, 20, 20);
  return y + 4;
}

async function drawLogbookEntryBlock(
  doc: jsPDF,
  y: number,
  item: LogbookPdfEntry,
  index: number,
  colors: DocColors
): Promise<number> {
  const { entry } = item;
  y = ensureSpace(doc, y, 70);
  y = addSectionTitle(doc, `#${index} · ${(entry.description || entry.title || "Novedad").slice(0, 60)}`, y, colors);

  const pairs: [string, string][] = [
    ["Cliente", item.clientName],
    ["Tipo", item.typeName],
    ["Estado", LOGBOOK_PDF_STATUS_LABEL[entry.status] ?? entry.status],
    ["Reportada", fmtDateTime(entry.reported_at)],
    ["Resuelta", fmtDateTime(entry.resolved_at)],
    ["Validada", fmtDateTime(entry.validated_at)],
  ];
  y = drawMatrix(doc, y, pairs, colors);
  y += 6;

  // ── Bloque antes / después en dos columnas ──
  const hasBefore = !!entry.description || !!entry.evidence_before_url;
  const hasAfter = !!entry.resolution_description || !!entry.evidence_after_url;
  if (hasBefore || hasAfter) {
    // Pre-cargar imágenes como data URLs para embeber en el PDF.
    const beforeData =
      entry.evidence_before_url && entry.evidence_before_type === "foto"
        ? await loadImageAsDataUrl(entry.evidence_before_url)
        : null;
    const afterData =
      entry.evidence_after_url && entry.evidence_after_type === "foto"
        ? await loadImageAsDataUrl(entry.evidence_after_url)
        : null;

    const colLeftX = 14;
    const colRightX = 108;
    const colWidth = 88;
    const imgW = 88;
    const imgH = 50;
    // Altura estimada del bloque: etiqueta + hasta 6 líneas de texto + imagen.
    const blockH = 10 + 6 * 5 + imgH + 8;
    y = ensureSpace(doc, y, blockH);
    const blockTop = y;
    let leftY = y;
    let rightY = y;

    // ── Columna izquierda: novedad + evidencia (antes) ──
    if (hasBefore) {
      doc.setFontSize(9);
      doc.setTextColor(...colors.brand);
      doc.text("Novedad reportada", colLeftX, leftY);
      doc.setTextColor(20, 20, 20);
      leftY += 5;
      if (entry.description) {
        doc.setFontSize(8);
        doc.setTextColor(80, 80, 80);
        const lines = doc.splitTextToSize(entry.description, colWidth).slice(0, 6);
        for (const line of lines) {
          doc.text(line, colLeftX, leftY);
          leftY += 5;
        }
        doc.setTextColor(20, 20, 20);
      }
      if (beforeData) {
        try {
          doc.addImage(beforeData, imageFormatFromDataUrl(beforeData), colLeftX, leftY, imgW, imgH);
          doc.setDrawColor(200, 200, 200);
          doc.rect(colLeftX, leftY, imgW, imgH);
        } catch {
          doc.setFontSize(8);
          doc.text("No se pudo cargar la imagen.", colLeftX, leftY + 20);
        }
        leftY += imgH + 4;
      } else if (entry.evidence_before_url) {
        leftY = drawLogbookEvidence(doc, leftY, "Evidencia (antes)", entry.evidence_before_url, entry.evidence_before_type, colors);
      }
    }

    // ── Columna derecha: solución + evidencia (después) ──
    if (hasAfter) {
      doc.setFontSize(9);
      doc.setTextColor(...colors.brand);
      doc.text("Solución aplicada", colRightX, rightY);
      doc.setTextColor(20, 20, 20);
      rightY += 5;
      if (entry.resolution_description) {
        doc.setFontSize(8);
        doc.setTextColor(80, 80, 80);
        const lines = doc.splitTextToSize(entry.resolution_description, colWidth).slice(0, 6);
        for (const line of lines) {
          doc.text(line, colRightX, rightY);
          rightY += 5;
        }
        doc.setTextColor(20, 20, 20);
      }
      if (afterData) {
        try {
          doc.addImage(afterData, imageFormatFromDataUrl(afterData), colRightX, rightY, imgW, imgH);
          doc.setDrawColor(200, 200, 200);
          doc.rect(colRightX, rightY, imgW, imgH);
        } catch {
          doc.setFontSize(8);
          doc.text("No se pudo cargar la imagen.", colRightX, rightY + 20);
        }
        rightY += imgH + 4;
      } else if (entry.evidence_after_url) {
        rightY = drawLogbookEvidence(doc, rightY, "Evidencia (después)", entry.evidence_after_url, entry.evidence_after_type, colors);
      }
    }

    // Separación visual entre las dos columnas
    doc.setDrawColor(225, 225, 225);
    doc.setLineWidth(0.3);
    doc.line(colRightX - 3, blockTop + 2, colRightX - 3, Math.max(leftY, rightY) - 2);

    y = Math.max(leftY, rightY) + 4;
  }

  // Materiales usados
  if (item.materials.length > 0) {
    y = ensureSpace(doc, y, 30);
    y = addSectionTitle(doc, "Recursos utilizados", y, colors);
    autoTable(doc, {
      startY: y,
      head: [["Material / recurso", "Cantidad usada"]],
      body: item.materials.map((m) => [m.name, String(m.quantity)]),
      theme: "grid",
      headStyles: { fillColor: colors.brand, textColor: 255, fontSize: 9 },
      styles: { fontSize: 9, lineColor: [225, 225, 225], lineWidth: 0.2 },
      alternateRowStyles: { fillColor: colors.zebra },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  // Validación del supervisor
  if (entry.supervisor_comments || entry.status === "validada") {
    y = ensureSpace(doc, y, 20);
    y = addSectionTitle(doc, "Validación del supervisor", y, colors);
    const validationText = entry.supervisor_comments
      ? `${entry.supervisor_comments}${entry.validated_at ? ` (validada el ${fmtDateTime(entry.validated_at)})` : ""}`
      : `Validada el ${fmtDateTime(entry.validated_at)}`;
    y = drawWrappedText(doc, y, validationText, colors);
    y += 4;
  }

  return y + 8;
}

export async function generateLogbookReportPdf(
  item: LogbookPdfEntry,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Bitácora de Novedades", item.clientName, colors, company, logo);
  y = await addClientPhoto(doc, y + 2, item.clientPhotoUrl);
  y = drawMatrix(
    doc,
    y + 2,
    [
      ["Cliente", item.clientName],
      ["Tipo", item.typeName],
      ["Estado", LOGBOOK_PDF_STATUS_LABEL[item.entry.status] ?? item.entry.status],
      ["Generado", new Date().toLocaleString("es-CO")],
    ],
    colors
  );
  y += 8;
  await drawLogbookEntryBlock(doc, y, item, 1, colors);
  addFooter(doc, company);
  const safeClient = item.clientName.replace(/\s+/g, "_");
  saveDoc(doc, `bitacora-${safeClient}-${item.entry.id.slice(0, 8)}.pdf`);
}

export async function generateLogbookReportSummaryPdf(
  items: LogbookPdfEntry[],
  company?: CompanyProfile | null,
  subtitle?: string
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(
    doc,
    "Bitácora de Novedades — Resumen",
    subtitle ?? `Generado el ${new Date().toLocaleString("es-CO")}`,
    colors,
    company,
    logo
  );
  const firstPhotoUrl = items.find((it) => it.clientPhotoUrl)?.clientPhotoUrl ?? null;
  y = await addClientPhoto(doc, y + 2, firstPhotoUrl);
  const sorted = [...items].sort(
    (a, b) => new Date(a.entry.reported_at).getTime() - new Date(b.entry.reported_at).getTime()
  );
  for (let i = 0; i < sorted.length; i++) {
    y = await drawLogbookEntryBlock(doc, y, sorted[i], i + 1, colors);
  }
  addFooter(doc, company);
  saveDoc(doc, `bitacora-resumen-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export interface DeliveryActItemInput {
  description: string;
  quantity: number;
  condition: ItemCondition | null;
  photoUrl: string | null;
}

export interface DeliveryActPdfInput {
  act: ClientDeliveryAct;
  client: Client;
  contract: ClientContract | null;
  addonNames: string[];
  items: DeliveryActItemInput[];
  company: CompanyProfile | null;
  parentActNumber?: string | null;
}

/**
 * Acta de entrega (o devolución) de valores agregados a un cliente. Reutiliza
 * la cabecera/pie corporativos y la matriz de datos; embebe las fotos de los
 * elementos, la firma de quien entrega y la foto de aceptación del cliente.
 * Devuelve el jsPDF para que el llamador lo descargue o lo suba a Storage.
 */
export async function generateDeliveryActPdf(input: DeliveryActPdfInput): Promise<jsPDF> {
  const { act, client, contract, addonNames, items, company, parentActNumber } = input;
  const colors = resolveColors(company);
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const isReturn = act.kind === "devolucion";
  const title = isReturn ? "Acta de devolución de valores agregados" : "Acta de entrega de valores agregados";
  const subtitle = act.act_number || undefined;

  const itemPhotoUrls = items.map((it) => it.photoUrl);
  const [signature, acceptance, ...itemPhotos] = await Promise.all([
    act.delivery_user_signature_url ? loadImageAsDataUrl(act.delivery_user_signature_url) : Promise.resolve(null),
    act.client_acceptance_photo_url ? loadImageAsDataUrl(act.client_acceptance_photo_url) : Promise.resolve(null),
    ...itemPhotoUrls.map((url) => (url ? loadImageAsDataUrl(url) : Promise.resolve(null))),
  ]);

  const doc = new jsPDF();
  let y = addHeader(doc, title, subtitle, colors, company, logo);

  y = ensureSpace(doc, y, 30);
  y = addSectionTitle(doc, "Datos del acta", y, colors);
  const pairs: [string, string][] = [
    ["Cliente", client.name],
    ["NIT", client.nit || "—"],
    ["Contrato N.°", contract?.contract_number || "—"],
    ["Vigencia", contract ? `${contract.start_date}${contract.end_date ? ` → ${contract.end_date}` : ""}` : "—"],
    ["Modo de entrega", act.delivery_mode ? DELIVERY_MODE_LABELS[act.delivery_mode] : "—"],
    ["Fecha", act.delivery_date || "—"],
    ["Entrega", act.delivered_by_name || "—"],
    ["Recibe (cliente)", act.client_rep_name || "—"],
  ];
  if (isReturn && parentActNumber) pairs.push(["Acta original", parentActNumber]);
  y = drawMatrix(doc, y, pairs, colors);

  y = ensureSpace(doc, y, 20);
  y = addSectionTitle(doc, "Valores agregados", y, colors);
  doc.setFontSize(9);
  doc.text(addonNames.length > 0 ? addonNames.join(", ") : "—", 14, y);
  y += 6;

  y = ensureSpace(doc, y, 30);
  y = addSectionTitle(doc, "Elementos entregados", y, colors);
  autoTable(doc, {
    startY: y,
    head: [["#", "Descripción", "Cantidad", "Condición"]],
    body: items.map((it, i) => [
      String(i + 1),
      it.description || "—",
      String(it.quantity),
      it.condition ? ITEM_CONDITION_LABELS[it.condition] : "—",
    ]),
    theme: "grid",
    headStyles: { fillColor: colors.brand, textColor: 255 },
    alternateRowStyles: { fillColor: colors.zebra },
    styles: { fontSize: 8, lineColor: [225, 225, 225], lineWidth: 0.2 },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  const withPhotos = items
    .map((it, i) => ({ description: it.description, condition: it.condition, data: itemPhotos[i] }))
    .filter((p) => p.data);
  if (withPhotos.length > 0) {
    y = ensureSpace(doc, y, 50);
    y = addSectionTitle(doc, "Evidencia fotográfica", y, colors);
    const thumb = 42;
    const gap = 8;
    let x = 14;
    const maxWidth = doc.internal.pageSize.getWidth() - 14;
    for (const p of withPhotos) {
      if (x + thumb > maxWidth) {
        x = 14;
        y += thumb + 14;
        y = ensureSpace(doc, y, thumb + 14);
      }
      try {
        doc.addImage(p.data!, imageFormatFromDataUrl(p.data!), x, y, thumb, thumb);
      } catch {
        // ignore malformed image
      }
      doc.setFontSize(7);
      doc.setTextColor(120, 120, 120);
      const cap = (p.description || "Ítem").slice(0, 22);
      doc.text(cap, x, y + thumb + 4);
      if (p.condition) doc.text(ITEM_CONDITION_LABELS[p.condition], x, y + thumb + 8);
      doc.setTextColor(20, 20, 20);
      x += thumb + gap;
    }
    y += thumb + 14;
  }

  y = ensureSpace(doc, y, 50);
  y = addSectionTitle(doc, "Firmas", y, colors);
  const colWidth = 85;
  const boxHeight = 30;
  doc.setFontSize(9);
  doc.text("Firma de quien entrega:", 14, y);
  doc.setDrawColor(200, 200, 200);
  doc.rect(14, y + 3, colWidth, boxHeight);
  if (signature) {
    try {
      doc.addImage(signature, imageFormatFromDataUrl(signature), 16, y + 5, colWidth - 4, boxHeight - 4);
    } catch {
      // ignore malformed signature
    }
  }
  doc.setFontSize(8);
  doc.text(act.delivered_by_name || "—", 14, y + boxHeight + 8);

  const cx = 14 + colWidth + 8;
  doc.setFontSize(9);
  doc.text("Aceptación del cliente:", cx, y);
  doc.rect(cx, y + 3, colWidth, boxHeight);
  if (acceptance) {
    try {
      doc.addImage(acceptance, imageFormatFromDataUrl(acceptance), cx + 2, y + 5, colWidth - 4, boxHeight - 4);
    } catch {
      // ignore malformed acceptance photo
    }
  }
  doc.setFontSize(8);
  doc.text(act.client_rep_name || "—", cx, y + boxHeight + 8);
  y += boxHeight + 14;

  if (act.notes) {
    y = ensureSpace(doc, y, 20);
    y = addSectionTitle(doc, "Observaciones", y, colors);
    doc.setFontSize(9);
    doc.text(act.notes, 14, y, { maxWidth: doc.internal.pageSize.getWidth() - 28 });
  }

  addFooter(doc, company);
  return doc;
}

// ============================================================
// Carta de apertura de cuenta de nómina
// ============================================================

export interface PayrollAccountLetterInput {
  employee: Pick<Employee, "full_name" | "document_id" | "hire_date" | "base_salary" | "job_position_id">;
  contractType: string | null;
  jobPositionName: string | null;
  bankName: string;
  accountNumber: string;
  payrollAccountNumber: string | null;
  accountType: string;
  company?: CompanyProfile | null;
}

/** Genera la carta de apertura de cuenta de nómina para el empleado y la descarga como PDF. */
export async function generatePayrollAccountLetterPdf(input: PayrollAccountLetterInput) {
  const { employee, contractType, jobPositionName, bankName, accountNumber, payrollAccountNumber, accountType, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Carta de Apertura de Cuenta de Nómina", employee.full_name, colors, company, logo);

  y += 8;
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFontSize(11);
  doc.setTextColor(...colors.brand);
  doc.setFont("helvetica", "bold");
  doc.text("Carta de Apertura de Cuenta de Nómina", pageWidth / 2, y, { align: "center" });
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  y += 8;

  doc.setFontSize(10);
  doc.text(`Señores`, 14, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.text(bankName, 14, y);
  doc.setFont("helvetica", "normal");
  y += 6;

  doc.setFontSize(9);
  doc.setTextColor(110, 110, 110);
  const today = new Date().toLocaleDateString("es-CO");
  doc.text(`Fecha: ${today}`, pageWidth - 14, y, { align: "right" });
  y += 8;

  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
   const intro = `Por medio de la presente, ${company?.legal_name ?? "la empresa"} con NIT ${company?.nit ?? "—"} con cuenta Número de cuenta Matriz: ${payrollAccountNumber ?? "—"} solicita la apertura de cuenta de nómina a favor del siguiente empleado, con los datos que se detallan a continuación:`;
  const introLines = doc.splitTextToSize(intro, pageWidth - 28);
  doc.text(introLines, 14, y);
  y += introLines.length * 5 + 6;

  y = drawMatrix(
    doc,
    y,
    [
      ["Nombre del Empleado", employee.full_name],
      ["Tipo y Número de identificación", `CC ${employee.document_id}`],
      ["Fecha de ingreso a la empresa", employee.hire_date ?? "—"],
      ["Sueldo básico", employee.base_salary != null ? `$ ${employee.base_salary.toLocaleString("es-CO")} COP` : "—"],
      ["Tipo de contrato", contractType ?? "—"],
      ["Cargo", jobPositionName ?? "—"],
      ["Banco", bankName],
      ["Número de cuenta", payrollAccountNumber ?? "—"],
      ["Tipo de cuenta", accountType],
    ],
    colors
  );

  y += 10;
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  const cert = "Se certifica que la información suministrada en este documento es veraz y confiable.";
  const certLines = doc.splitTextToSize(cert, pageWidth - 28);
  doc.text(certLines, 14, y);
  y += certLines.length * 5 + 10;

  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text("Cordialmente,", 14, y);
  y += 6;

  // Cargar la firma del representante legal automáticamente si está configurada.
  const repSignature = company?.legal_rep_signature_url
    ? await loadImageAsDataUrl(company.legal_rep_signature_url)
    : null;
  if (repSignature) {
    const sigW = 60;
    const sigH = 22;
    try {
      doc.addImage(repSignature, imageFormatFromDataUrl(repSignature), 14, y, sigW, sigH);
    } catch {
      // ignore malformed signature
    }
    y += sigH + 2;
  } else {
    y += 10;
  }

  doc.setDrawColor(200, 200, 200);
  doc.line(14, y, 94, y);
  doc.setFontSize(8);
  doc.setTextColor(110, 110, 110);
  doc.text(company?.legal_rep_name ?? "Representante Legal", 14, y + 4);
  doc.text(company?.legal_name ?? "", 14, y + 8);
  if (company?.nit) {
    doc.text(`NIT: ${company.nit}`, 14, y + 12);
  }

  // Firma del Coordinador de RRHH (todos los documentos de empleados excepto contrato).
  await drawRrhhCoordinatorSignature(doc, y + 18, company);
  addFooter(doc, company);
  saveDoc(doc, `carta-apertura-nomina-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

interface SgsstReportQuestion {
  id: string;
  question_text: string;
  question_type: string;
  attachment_url: string | null;
  attachment_name: string | null;
}
interface SgsstReportOption {
  id: string;
  option_label: string;
  option_value: number | null;
}
interface SgsstReportAnswer {
  question_id: string;
  option_id: string | null;
  answer_text: string | null;
}

/** Builds and downloads a results report (PDF) for an SGSST survey. */
export async function generateSgsstSurveyReportPdf(
  survey: { title: string; description?: string | null; audience?: string | null },
  questions: SgsstReportQuestion[],
  optionsByQuestion: Record<string, SgsstReportOption[]>,
  answers: SgsstReportAnswer[],
  respondentCount: number,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Reporte de encuesta SGSST", survey.title, colors, company, logo);

  y = drawMatrix(doc, y + 2, [
    ["Encuesta", survey.title],
    [
      "Audiencia",
      survey.audience === "empleado"
        ? "Empleados"
        : survey.audience === "cliente"
          ? "Clientes"
          : "—",
    ],
    ["Destinatarios respondidos", String(respondentCount)],
    ["Preguntas", String(questions.length)],
  ], colors);

  if (survey.description) {
    y = ensureSpace(doc, y, 15);
    y = addSectionTitle(doc, "Descripción", y, colors);
    y = drawWrappedText(doc, y, survey.description, colors);
    y += 6;
  }

  for (const q of questions) {
    y = ensureSpace(doc, y, 34);
    y = addSectionTitle(doc, q.question_text, y, colors);
    const typeLabel = SGSST_QUESTION_TYPE_LABELS[q.question_type as keyof typeof SGSST_QUESTION_TYPE_LABELS] ?? q.question_type;
    const opts = optionsByQuestion[q.id] ?? [];

    // Adjunto de la pregunta (imagen embebida; documento referenciado como texto).
    if (q.attachment_url) {
      if (/\.(png|jpe?g|gif|webp)$/i.test(q.attachment_url)) {
        try {
          const imgData = await loadImageAsDataUrl(q.attachment_url);
          if (imgData) {
            const maxW = 110;
            const maxH = 55;
            y = ensureSpace(doc, y, maxH + 4);
            doc.addImage(imgData, imageFormatFromDataUrl(imgData), 14, y, maxW, maxH, undefined, "FAST");
            y += maxH + 4;
          }
        } catch {
          // ignore malformed attachment image
        }
      } else {
        y = ensureSpace(doc, y, 8);
        doc.setFontSize(8);
        doc.setTextColor(80, 80, 80);
        doc.text(`Adjunto: ${q.attachment_name || "documento"}`, 14, y);
        doc.setTextColor(20, 20, 20);
        y += 6;
      }
    }

    if (q.question_type === "abierta") {
      const texts = answers
        .filter((a) => a.question_id === q.id && a.answer_text)
        .map((a) => a.answer_text as string);
      autoTable(doc, {
        startY: y,
        head: [[`Tipo: ${typeLabel} · ${texts.length} respuesta(s)`]],
        body: texts.map((t, i) => [`R${i + 1}. ${t}`]),
        theme: "grid",
        styles: { fontSize: 9, cellPadding: 2.5, lineColor: [225, 225, 225], lineWidth: 0.2 },
        headStyles: { fillColor: colors.soft, textColor: 60 },
      });
    } else {
      const total = answers.filter((a) => a.question_id === q.id).length;
      const body = opts.map((opt) => {
        const count = answers.filter((a) => a.question_id === q.id && a.option_id === opt.id).length;
        const pct = total ? Math.round((count / total) * 100) : 0;
        return [
          opt.option_label,
          opt.option_value != null ? String(opt.option_value) : "—",
          String(count),
          `${pct}%`,
        ];
      });
      autoTable(doc, {
        startY: y,
        head: [[`Tipo: ${typeLabel} · ${total} respuesta(s)`, "Valor", "#", "%"]],
        body: body.length ? body : [["Sin opciones configuradas", "", "", ""]],
        theme: "grid",
        headStyles: { fillColor: colors.brand, textColor: 255 },
        alternateRowStyles: { fillColor: colors.zebra },
        styles: { fontSize: 8, cellPadding: 2.5, lineColor: [225, 225, 225], lineWidth: 0.2 },
      });
    }
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  addFooter(doc, company);
  saveDoc(doc, `reporte-encuesta-sgsst-${survey.title.replace(/\s+/g, "_")}.pdf`);
}

/** Reporte de destinatarios de una encuesta SGSST: nombre, identificación, estado,
 *  fecha de respuesta y la foto del empleado/cliente embebida en la primera columna.
 *  Ordenado por fecha de respuesta (respondidos primero); los pendientes al final. */
export async function generateSgsstRespondentsPdf(
  survey: { title: string; audience?: string | null },
  rows: SgsstRespondentReportRow[],
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  let y = addHeader(doc, "Reporte de destinatarios SGSST", survey.title, colors, company, logo);

  const answeredCount = rows.filter((r) => r.answered).length;
  const pendingCount = rows.length - answeredCount;
  const audienceLabel =
    survey.audience === "empleado" ? "Empleados" : survey.audience === "cliente" ? "Clientes" : "—";

  y = drawMatrix(doc, y + 2, [
    ["Encuesta", survey.title],
    ["Audiencia", audienceLabel],
    ["Respondidos", String(answeredCount)],
    ["Pendientes", String(pendingCount)],
  ], colors);

  const answered = rows.filter((r) => r.answered);
  const pending = rows.filter((r) => !r.answered);
  const sorted = [
    ...answered.sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "")),
    ...pending,
  ];

  // Pre-carga las fotos como data URLs para dibujarlas dentro de las celdas.
  const photos: (string | null)[] = await Promise.all(
    sorted.map((r) => (r.photoUrl ? loadImageAsDataUrl(r.photoUrl) : Promise.resolve(null)))
  );

  y = ensureSpace(doc, y + 2, 30);
  autoTable(doc, {
    startY: y,
    head: [["Foto", "Destinatario", "Identificación", "Estado", "Fecha de respuesta"]],
    body: sorted.map((r) => [
      "",
      r.name,
      r.identifier || "—",
      r.answered ? "Respondido" : "Pendiente",
      r.submittedAt ? new Date(r.submittedAt).toLocaleString("es-CO") : "—",
    ]),
    theme: "grid",
    styles: { fontSize: 8, cellPadding: 2, minCellHeight: 46, lineColor: [225, 225, 225], lineWidth: 0.2 },
    headStyles: { fillColor: colors.brand, textColor: 255, halign: "left" },
    alternateRowStyles: { fillColor: colors.zebra },
    columnStyles: { 0: { cellWidth: 34 }, 1: { cellWidth: 70 } },
    didDrawCell: (data) => {
      if (data.section !== "body" || data.column.index !== 0) return;
      const imgData = photos[data.row.index];
      if (!imgData) return;
      const imgW = 24;
      const imgH = 30;
      const x = data.cell.x + (data.cell.width - imgW) / 2;
      const cellY = data.cell.y + (data.cell.height - imgH) / 2;
      try {
        doc.addImage(imgData, imageFormatFromDataUrl(imgData), x, cellY, imgW, imgH, undefined, "FAST");
      } catch {
        // ignore malformed photo
      }
    },
  });

  addFooter(doc, company);
  saveDoc(doc, `reporte-destinatarios-sgsst-${survey.title.replace(/\s+/g, "_")}.pdf`);
}

// ============================================================
// Prefacturación (proforma)
// ============================================================

export interface ProformaLine {
  entryId: string;
  date: string;
  title: string;
  status: string;
  logbookTypeName: string;
  inventoryTypeName: string;
  quantity: number;
  salePrice: number;
  installationPrice: number;
  subtotal: number;
  downloaded: boolean;
}

export interface ProformaPdfInput {
  clientName: string;
  clientPhotoUrl?: string | null;
  monthLabel: string;
  generatedAt: string;
  lines: ProformaLine[];
  total: number;
}

export async function generateProformaPdf(
  input: ProformaPdfInput,
  company?: CompanyProfile | null
) {
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = addHeader(doc, "Prefacturación", input.clientName, colors, company, logo);

  // Foto del cliente centrada debajo del header
  y = await addClientPhoto(doc, y + 2, input.clientPhotoUrl);

  y = drawMatrix(doc, y + 2, [
    ["Cliente", input.clientName],
    ["Mes", input.monthLabel],
    ["Generado", new Date(input.generatedAt).toLocaleString("es-CO")],
    ["Conceptos", String(input.lines.length)],
  ], colors);
  y += 6;

  autoTable(doc, {
    startY: y,
    head: [["Fecha", "Novedad", "Tipo bitácora", "Tipo inv.", "Cant.", "Venta", "Instal.", "Descarga", "Subtotal"]],
    body: input.lines.map((l) => [
      new Date(l.date).toLocaleDateString("es-CO"),
      l.title,
      l.logbookTypeName,
      l.inventoryTypeName,
      String(l.quantity),
      `$ ${l.salePrice.toLocaleString("es-CO")}`,
      `$ ${l.installationPrice.toLocaleString("es-CO")}`,
      l.downloaded ? "Descargada" : "Pendiente",
      `$ ${l.subtotal.toLocaleString("es-CO")}`,
    ]),
    theme: "grid",
    headStyles: { fillColor: colors.brand, textColor: 255, fontSize: 7, halign: "left" },
    styles: { fontSize: 7, lineColor: [225, 225, 225], lineWidth: 0.2, cellPadding: 1.5 },
    alternateRowStyles: { fillColor: colors.zebra },
    columnStyles: {
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right" },
      8: { halign: "right" },
    },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 7) {
        const val = data.cell.raw as string;
        if (val === "Descargada") {
          data.cell.styles.textColor = [22, 101, 63];
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.fillColor = [220, 252, 231];
        } else {
          data.cell.styles.textColor = [161, 98, 7];
          data.cell.styles.fillColor = [254, 249, 195];
        }
      }
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;

  // Total
  y = ensureSpace(doc, y, 20);
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...colors.brand);
  doc.text("TOTAL", pageWidth - 60, y);
  doc.setTextColor(20, 20, 20);
  doc.text(`$ ${input.total.toLocaleString("es-CO")}`, pageWidth - 14, y, { align: "right" });

  addFooter(doc, company);
  const safeClient = input.clientName.replace(/\s+/g, "_");
  saveDoc(doc, `prefacturacion-${safeClient}-${input.monthLabel.replace(/\s+/g, "_")}.pdf`);
}

export interface EmployeePresentationLetterInput {
  employee: Pick<Employee, "full_name" | "document_id" | "phone" | "email" | "hire_date" | "photo_url" | "job_position_id" | "area_id">;
  client: Pick<Client, "name" | "nit" | "address" | "contact_name" | "contact_phone" | "photo_url">;
  jobPositionName: string | null;
  areaName: string | null;
  serviceTypeLabel: string;
  assignment: Pick<Assignment, "shift_start_time" | "shift_end_time" | "days_of_week" | "end_date" | "notes">;
  startDate: string;
  scope: "reemplazo_temporal" | "personal_permanente";
  company?: CompanyProfile | null;
  /** Actividades del plan de trabajo del empleado (según cargo) para mostrar horario y días resumidos. */
  workPlanActivities?: Array<{ activityName: string; daysOfWeek: string[]; startTime: string | null; endTime: string | null }>;
}

/** Genera la carta de presentación del empleado dirigida al cliente y la descarga como PDF. */
export async function generateEmployeePresentationLetterPdf(input: EmployeePresentationLetterInput) {
  const { employee, client, jobPositionName, areaName, serviceTypeLabel, assignment, startDate, scope, company, workPlanActivities } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = addHeader(doc, "Carta de Presentación", employee.full_name, colors, company, logo);

  y += 8;
  doc.setFontSize(11);
  doc.setTextColor(...colors.brand);
  doc.setFont("helvetica", "bold");
  doc.text("Carta de Presentación de Personal", pageWidth / 2, y, { align: "center" });
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  y += 6;

  // Fecha
  doc.setFontSize(9);
  doc.setTextColor(110, 110, 110);
  doc.text(`Fecha: ${new Date().toLocaleDateString("es-CO")}`, pageWidth - 14, y, { align: "right" });
  y += 8;

  // Destinatario — centrado
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text("Señores:", pageWidth / 2, y, { align: "center" });
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.text(client.name, pageWidth / 2, y, { align: "center" });
  doc.setFont("helvetica", "normal");
  if (client.nit) {
    y += 5;
    doc.text(`NIT: ${client.nit}`, pageWidth / 2, y, { align: "center" });
  }
  y += 8;

  // Cargar fotos — centradas en la página
  const employeePhoto = employee.photo_url ? await loadImageAsDataUrl(employee.photo_url) : null;
  const clientPhoto = client.photo_url ? await loadImageAsDataUrl(client.photo_url) : null;

  if (employeePhoto || clientPhoto) {
    const photoY = y;
    const photoW = 35;
    const photoH = 40;
    const gap = 20;
    const totalW = (employeePhoto ? photoW : 0) + (employeePhoto && clientPhoto ? gap : 0) + (clientPhoto ? photoW : 0);
    const startX = (pageWidth - totalW) / 2;

    if (employeePhoto) {
      try {
        doc.addImage(employeePhoto, imageFormatFromDataUrl(employeePhoto), startX, photoY, photoW, photoH);
      } catch { /* ignore */ }
      doc.setFontSize(8);
      doc.setTextColor(110, 110, 110);
      doc.text("Empleado", startX + photoW / 2, photoY + photoH + 4, { align: "center" });
    }
    if (clientPhoto) {
      const clientX = startX + (employeePhoto ? photoW + gap : 0);
      try {
        doc.addImage(clientPhoto, imageFormatFromDataUrl(clientPhoto), clientX, photoY, photoW, photoH);
      } catch { /* ignore */ }
      doc.setFontSize(8);
      doc.text("Cliente", clientX + photoW / 2, photoY + photoH + 4, { align: "center" });
    }
    y = photoY + photoH + 10;
    doc.setFontSize(10);
    doc.setTextColor(20, 20, 20);
  }

  // Texto de presentación
  const scopeLabel = scope === "reemplazo_temporal" ? "reemplazo temporal" : "personal asignado de carácter permanente";
  const intro = `Por medio de la presente, ${company?.legal_name ?? "la empresa"}${company?.nit ? ` con NIT ${company.nit}` : ""}, se permite presentar al señor(a) ${employee.full_name}, identificado(a) con cédula de ciudadanía No. ${employee.document_id}, quien desempeñará el cargo de ${jobPositionName ?? "el asignado"} en las instalaciones de ${client.name}.\n\nEs un gusto para nuestra empresa presentar a este profesional, quien cuenta con el perfil y la experiencia necesarios para desarrollar las funciones inherentes al cargo asignado, bajo modalidad de ${scopeLabel}.`;
  const introLines = doc.splitTextToSize(intro, pageWidth - 28);
  doc.setFontSize(10);
  doc.text(introLines, 14, y);
  y += introLines.length * 5 + 8;

  // Matriz de datos
  const daysLabel = (assignment.days_of_week ?? []).map((d) => DAYS_OF_WEEK.find((dw) => dw.value === d)?.label ?? d).join(", ");
  y = drawMatrix(
    doc,
    y,
    [
      ["Nombre del empleado", employee.full_name],
      ["Cédula", employee.document_id],
      ["Cargo", jobPositionName ?? "—"],
      ["Área", areaName ?? "—"],
      ["Especialidad / Servicio", serviceTypeLabel],
      ["Teléfono", employee.phone ?? "—"],
      ["Correo", employee.email ?? "—"],
      ["Fecha de inicio de labores", startDate],
      ["Cliente", client.name],
      ["NIT del cliente", client.nit ?? "—"],
      ["Dirección del cliente", client.address ?? "—"],
      ["Contacto del cliente", client.contact_name ?? "—"],
      ["Horario", assignment.shift_start_time && assignment.shift_end_time ? `${assignment.shift_start_time.slice(0, 5)} - ${assignment.shift_end_time.slice(0, 5)}` : "—"],
      ["Días", daysLabel || "—"],
      ["Alcance", scope === "reemplazo_temporal" ? "Reemplazo temporal" : "Personal asignado permanente"],
      ["Vigencia", scope === "reemplazo_temporal" && assignment.end_date ? `${startDate} → ${assignment.end_date}` : `${startDate} → indefinido`],
    ],
    colors
  );

  // --- Resumen de horario y días según el plan de trabajo del cargo ---
  if (workPlanActivities && workPlanActivities.length > 0) {
    y += 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...colors.brand);
    doc.text("Plan de trabajo — Horario y actividades", 14, y);
    y += 5;

    // Tabla resumida: Actividad | Días | Horario
    autoTable(doc, {
      startY: y,
      head: [["Actividad", "Días", "Horario"]],
      body: workPlanActivities.map((a) => {
        const days = (a.daysOfWeek ?? [])
          .map((d) => DAYS_OF_WEEK.find((dw) => dw.value === d)?.label ?? d)
          .join(", ");
        const time = a.startTime && a.endTime
          ? `${a.startTime.slice(0, 5)} - ${a.endTime.slice(0, 5)}`
          : "—";
        return [a.activityName, days || "—", time];
      }),
      theme: "grid",
      headStyles: { fillColor: colors.brand, fontSize: 8, textColor: 255 },
      bodyStyles: { fontSize: 8, textColor: [40, 40, 40] },
      columnStyles: { 0: { cellWidth: 70 }, 1: { cellWidth: 60 }, 2: { cellWidth: 35 } },
      margin: { left: 14, right: 14 },
    });
    // @ts-expect-error — autoTable adds lastAutoTable to doc
    y = (doc.lastAutoTable?.finalY ?? y) + 8;
  }

  y += 8;
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  const scopeText = scope === "reemplazo_temporal"
    ? `El presente contrato tiene carácter de reemplazo temporal, vigente desde el ${startDate}${assignment.end_date ? ` hasta el ${assignment.end_date}` : ""}.`
    : `El personal asignado tiene carácter permanente, con jornada laboral según el horario establecido (${assignment.shift_start_time && assignment.shift_end_time ? `${assignment.shift_start_time.slice(0, 5)} a ${assignment.shift_end_time.slice(0, 5)}` : "por definir"}).`;
  const scopeLines = doc.splitTextToSize(scopeText, pageWidth - 28);
  doc.text(scopeLines, 14, y);
  y += scopeLines.length * 5 + 12;

  if (assignment.notes) {
    const notesLines = doc.splitTextToSize(`Observaciones: ${assignment.notes}`, pageWidth - 28);
    doc.text(notesLines, 14, y);
    y += notesLines.length * 5 + 8;
  }

  // Cierre
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text("Cordialmente,", pageWidth / 2, y, { align: "center" });
  y += 8;

  // Verificar salto de página antes de la firma
  if (y > doc.internal.pageSize.getHeight() - 60) {
    doc.addPage();
    y = 30;
  }

  // Firma del representante legal — centrada en la página
  const repSignature = company?.legal_rep_signature_url ? await loadImageAsDataUrl(company.legal_rep_signature_url) : null;
  const sigW = 70;
  const sigH = 25;
  const sigX = (pageWidth - sigW) / 2;

  if (repSignature) {
    try {
      doc.addImage(repSignature, imageFormatFromDataUrl(repSignature), sigX, y, sigW, sigH);
    } catch { /* ignore */ }
    y += sigH + 2;
  } else {
    y += 18;
  }

  // Línea de firma centrada
  const lineW = 100;
  const lineX = (pageWidth - lineW) / 2;
  doc.setDrawColor(200, 200, 200);
  doc.line(lineX, y, lineX + lineW, y);
  y += 5;

  // Datos del representante legal — centrados
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  doc.setFont("helvetica", "bold");
  doc.text(company?.legal_rep_name ?? "Representante Legal", pageWidth / 2, y, { align: "center" });
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(company?.legal_name ?? "", pageWidth / 2, y, { align: "center" });
  y += 5;
  if (company?.nit) {
    doc.text(`NIT: ${company.nit}`, pageWidth / 2, y, { align: "center" });
  }
  if (company?.address) {
    y += 5;
    doc.text(company.address, pageWidth / 2, y, { align: "center" });
  }
  if (company?.office_phone) {
    y += 5;
    doc.text(`Tel: ${company.office_phone}`, pageWidth / 2, y, { align: "center" });
  }
  if (company?.email) {
    y += 5;
    doc.text(company.email, pageWidth / 2, y, { align: "center" });
  }

  // Firma del Coordinador de RRHH (todos los documentos de empleados excepto contrato).
  await drawRrhhCoordinatorSignature(doc, y + 10, company, "center");
  addFooter(doc, company);
  saveDoc(doc, `carta-presentacion-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

// ============================================================
// Anexo de contrato — Otro Sí
// ============================================================

export interface AnnexPdfInput {
  annex: {
    id: string;
    title: string;
    annex_date: string;
    content: string | null;
    status: string;
    company_rep_signature_data: string | null;
    company_rep_signed_by_name: string | null;
    company_rep_signed_at: string | null;
    counterpart_signature_data: string | null;
    counterpart_signed_by_name: string | null;
    counterpart_signed_at: string | null;
    counterpart_photo_url: string | null;
  };
  appliesTo: "cliente" | "empleado";
  contractNumber: string;
  contractStartDate: string;
  contractEndDate: string | null;
  partyName: string;
  partyPhotoUrl?: string | null;
  company?: CompanyProfile | null;
}

export async function generateAnnexPdf(input: AnnexPdfInput) {
  const { annex, appliesTo, contractNumber, contractStartDate, contractEndDate, partyName, partyPhotoUrl, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const pageWidth = doc.internal.pageSize.getWidth();

  let y = addHeader(doc, "Anexo de Contrato — Otro Sí", partyName, colors, company, logo);

  // Foto del contratante centrada
  y = await addClientPhoto(doc, y + 2, partyPhotoUrl);

  y = addSectionTitle(doc, "Datos del anexo", y + 2, colors);
  y = drawMatrix(doc, y, [
    ["Título", annex.title],
    ["Fecha del anexo", annex.annex_date],
    ["Contrato original", contractNumber || "Sin número"],
    ["Vigencia original", `${contractStartDate}${contractEndDate ? ` → ${contractEndDate}` : " → Indefinido"}`],
    [appliesTo === "cliente" ? "Cliente" : "Empleado", partyName],
    ["Estado", annex.status],
  ], colors);
  y += 8;

  // Contenido del anexo
  if (annex.content) {
    y = ensureSpace(doc, y, 20);
    y = addSectionTitle(doc, "Contenido del otro sí", y, colors);
    y = drawWrappedText(doc, y, annex.content, colors);
    y += 10;
  }

  // Firmas
  y = ensureSpace(doc, y, 60);
  await drawContractSignatures(
    doc,
    y,
    appliesTo === "cliente" ? "Cliente" : "Empleado",
    annex.company_rep_signature_data,
    annex.company_rep_signed_by_name,
    annex.company_rep_signed_at,
    annex.counterpart_signature_data,
    annex.counterpart_signed_by_name,
    annex.counterpart_signed_at,
    colors
  );

  addFooter(doc, company);
  const safeName = partyName.replace(/\s+/g, "_");
  saveDoc(doc, `anexo-${safeName}-${annex.id.slice(0, 8)}.pdf`);
}

// ============================================================
// Certificado Laboral — plantilla de Word "PLANTILLA CERTIFICADO LABORAL"
// ============================================================

export interface LaborCertificateInput {
  employee: Pick<Employee, "full_name" | "document_id" | "hire_date" | "termination_date" | "job_position_id" | "status">;
  jobPositionName: string | null;
  /** Fecha de retiro opcional (si el empleado está retirado). Si no se provee,
   *  se usa `employee.termination_date` o "la actualidad" si no existe. */
  retirementDate?: string | null;
  /** Periodo de empleo seleccionado (ingreso inicial o reingreso). Si se provee,
   *  el certificado usa las fechas y el cargo de ese periodo en vez del vigente. */
  period?: {
    hireDate?: string | null;
    terminationDate?: string | null;
    active?: boolean;
    jobPositionName?: string | null;
  };
  company?: CompanyProfile | null;
}

/**
 * Genera el "Certificado Laboral" siguiendo la plantilla oficial de Word.
 * Toma todos los datos de la empresa y del empleado de la base de datos.
 * Se firma automáticamente con la firma del Coordinador de RRHH cargada en
 * la tabla maestra de la empresa.
 */
export async function generateLaborCertificatePdf(input: LaborCertificateInput) {
  const { employee, jobPositionName, retirementDate, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Espaciado entre líneas dentro de cada párrafo (mayor legibilidad).
  const lineH = 6.5;

  let y = addHeader(doc, "Certificado Laboral", employee.full_name, colors, company, logo);

  // Lugar y fecha (parte superior izquierda, debajo del header).
  y += 10;
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  const today = new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  const place = "Marinilla";
  doc.text(`${place}, ${today}.`, 14, y);

  // Mayor separación entre la fecha y el título.
  y += 16;

  // Título centrado y en negrita.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...colors.brand);
  doc.text("CERTIFICACIÓN LABORAL", pageWidth / 2, y, { align: "center" });
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);

  // Mayor separación entre el título y el cuerpo.
  y += 16;

  // Cuerpo del certificado — con datos reales.
  // Si el empleado está activo, se usa "labora" (presente) y "hasta la actualidad".
  // Si no está activo o se retiró, se usa "laboró" (pasado) y la fecha de retiro.
  const period = input.period;
  const hireDate = period?.hireDate !== undefined ? (period.hireDate ?? "—") : (employee.hire_date ?? "—");
  const isActive = period?.active !== undefined ? period.active : employee.status === "activo";
  const retirement = retirementDate ?? (period?.terminationDate !== undefined ? period.terminationDate : employee.termination_date) ?? null;
  const verb = isActive ? "labora" : "laboró";
  const endDateText = isActive ? "la actualidad" : (retirement ?? "—");
  const cargoName = period?.jobPositionName !== undefined ? period.jobPositionName : jobPositionName;

  const body = `La empresa ${company?.legal_name ?? ""} identificada con NIT. ${company?.nit ?? ""} certifica que el señor(a) ${employee.full_name}, identificado con N° de documento ${employee.document_id} ${verb} en esta compañía desde el ${hireDate} hasta el ${endDateText} desempeñando el cargo de ${cargoName ?? "—"}.`;
  const bodyLines = doc.splitTextToSize(body, pageWidth - 28);
  doc.text(bodyLines, 14, y, { lineHeightFactor: lineH / 5 });
  y += bodyLines.length * lineH + 8;

  const closing1 = "El presente certificado se expide a solicitud del interesado, para los fines que estime";
  const closing2 = "convenientes, de conformidad con el artículo 57 del Código Sustantivo del Trabajo.";
  const closingLines1 = doc.splitTextToSize(closing1, pageWidth - 28);
  const closingLines2 = doc.splitTextToSize(closing2, pageWidth - 28);
  doc.text(closingLines1, 14, y, { lineHeightFactor: lineH / 5 });
  y += closingLines1.length * lineH;
  doc.text(closingLines2, 14, y, { lineHeightFactor: lineH / 5 });
  y += closingLines2.length * lineH + 10;

  // Firma en lugar y fecha.
  const todayParts = new Date();
  const day = todayParts.getDate();
  const month = todayParts.toLocaleDateString("es-CO", { month: "long" });
  const year = todayParts.getFullYear();
  const signLine = `Se firma en ${place}, a los ${day} días del mes de ${month} de ${year}.`;
  const signLines = doc.splitTextToSize(signLine, pageWidth - 28);
  doc.text(signLines, 14, y, { lineHeightFactor: lineH / 5 });
  y += signLines.length * lineH + 10;

  doc.text("Atentamente,", 14, y);
  y += 16;

  // Firma del Coordinador de RRHH.
  await drawRrhhCoordinatorSignature(doc, y, company);

  addFooter(doc, company);
  saveDoc(doc, `certificado-laboral-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

// ============================================================
// Autorización de retiro de cesantías por terminación de contrato
// ============================================================

export interface SeveranceWithdrawalAuthInput {
  employee: Pick<Employee, "full_name" | "document_id" | "hire_date" | "termination_date" | "job_position_id" | "severance_fund_id">;
  jobPositionName: string | null;
  /** Nombre del fondo de cesantías del empleado (ej. "Protección"). */
  severanceFundName: string | null;
  /** Etiqueta del tipo de contrato (ej. "indefinido", "fijo"). */
  contractTypeLabel: string | null;
  company?: CompanyProfile | null;
}

/**
 * Genera la "Autorización de retiro de cesantías por terminación de contrato"
 * con los datos del empleado y la empresa. Se firma con el representante legal
 * y el Coordinador de RRHH.
 */
export async function generateSeveranceWithdrawalAuthPdf(input: SeveranceWithdrawalAuthInput) {
  const { employee, jobPositionName, severanceFundName, contractTypeLabel, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const pageWidth = doc.internal.pageSize.getWidth();
  const lineH = 6;

  let y = addHeader(doc, "Autorización retiro de cesantías", employee.full_name, colors, company, logo);

  // Encabezado: razón social y NIT.
  y += 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...colors.brand);
  doc.text(company?.legal_name ?? "", pageWidth / 2, y, { align: "center" });
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text(`NIT. ${company?.nit ?? ""}`, pageWidth / 2, y, { align: "center" });
  y += 8;

  doc.setFont("helvetica", "bold");
  doc.text("EL DEPARTAMENTO DE GERENCIA", pageWidth / 2, y, { align: "center" });
  y += 5;
  doc.text(company?.legal_name ?? "", pageWidth / 2, y, { align: "center" });
  y += 8;

  // Lugar y fecha.
  doc.setFont("helvetica", "normal");
  const place = "Marinilla";
  const today = new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  doc.text(`${place}, ${today}`, pageWidth / 2, y, { align: "center" });
  y += 10;

  // Destinatario: Señores {fondo de cesantías}.
  doc.text(`SEÑORES: ${severanceFundName ?? "________________"}`, 14, y);
  y += 8;

  doc.setFont("helvetica", "bold");
  doc.text("REF: Autorización de retiro de cesantías por terminación de contrato", 14, y);
  y += 8;

  doc.setFont("helvetica", "normal");
  doc.text("Cordial saludo,", 14, y);
  y += 8;

  // Cuerpo con datos del empleado.
  const hireDate = employee.hire_date ?? "—";
  const terminationDate = employee.termination_date ?? "—";
  const contractLabel = contractTypeLabel ?? "indefinido";
  const body = `Por medio de la presente ${company?.legal_name ?? ""} con NIT ${company?.nit ?? ""} autoriza a ${employee.full_name} identificada con C.C. ${employee.document_id} quien laboró en nuestra empresa desde el ${hireDate} hasta el día ${terminationDate} desempeñando el cargo de ${jobPositionName ?? "—"} bajo un contrato ${contractLabel}, se autoriza a que realice el retiro de las cesantías; el motivo de la terminación del contrato.`;
  const bodyLines = doc.splitTextToSize(body, pageWidth - 28);
  doc.text(bodyLines, 14, y, { lineHeightFactor: lineH / 5 });
  y += bodyLines.length * lineH + 6;

  const peace = "La persona antes mencionada se encuentra a paz y salvo de todo concepto con la empresa";
  const peaceLines = doc.splitTextToSize(peace, pageWidth - 28);
  doc.text(peaceLines, 14, y, { lineHeightFactor: lineH / 5 });
  y += peaceLines.length * lineH + 6;

  const signLine = `Para constancia se firma en el municipio de Marinilla – Antioquia a los ${new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })}`;
  const signLines = doc.splitTextToSize(signLine, pageWidth - 28);
  doc.text(signLines, 14, y, { lineHeightFactor: lineH / 5 });
  y += signLines.length * lineH + 8;

  doc.text("Atentamente,", 14, y);
  y += 10;

  // Bloque de firmas: Representante legal (izquierda) + Coordinador RRHH (derecha).
  y = ensureSpace(doc, y, 55);
  const colW = 85;
  const boxH = 26;
  const leftX = 14;
  const rightX = 14 + colW + 8;

  // Representante legal.
  const repSig = company?.legal_rep_signature_url ? await loadImageAsDataUrl(company.legal_rep_signature_url) : null;
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.setFont("helvetica", "normal");
  doc.text("Representante legal", leftX, y);
  if (repSig) {
    try {
      doc.addImage(repSig, imageFormatFromDataUrl(repSig), leftX, y + 2, 55, boxH - 6);
    } catch { /* ignore */ }
  }
  doc.setDrawColor(200, 200, 200);
  doc.line(leftX, y + boxH, leftX + colW, y + boxH);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text(company?.legal_rep_name ?? "Representante Legal", leftX, y + boxH + 4);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(company?.legal_name ?? "", leftX, y + boxH + 8);

  // Coordinador RRHH.
  const rrhhSig = company?.rrhh_coordinator_signature_url ? await loadImageAsDataUrl(company.rrhh_coordinator_signature_url) : null;
  doc.setTextColor(60, 60, 60);
  doc.text("Coordinador(a) de Recursos Humanos", rightX, y);
  if (rrhhSig) {
    try {
      doc.addImage(rrhhSig, imageFormatFromDataUrl(rrhhSig), rightX, y + 2, 55, boxH - 6);
    } catch { /* ignore */ }
  }
  doc.setDrawColor(200, 200, 200);
  doc.line(rightX, y + boxH, rightX + colW, y + boxH);
  doc.setFont("helvetica", "bold");
  doc.text(company?.rrhh_coordinator_name ?? "Coordinador(a) RRHH", rightX, y + boxH + 4);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(company?.legal_name ?? "", rightX, y + boxH + 8);

  addFooter(doc, company);
  saveDoc(doc, `autorizacion-retiro-cesantias-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

// ============================================================
// Terminación de contrato por periodo de prueba
// ============================================================

export interface ProbationTerminationInput {
  employee: Pick<Employee, "full_name" | "document_id" | "hire_date" | "termination_date" | "job_position_id">;
  jobPositionName: string | null;
  /** Nombre de la ciudad de residencia del empleado. */
  cityName: string | null;
  /** Fecha de inicio del contrato (si difiere de hire_date). */
  contractStartDate?: string | null;
  company?: CompanyProfile | null;
}

/**
 * Genera la carta de "Terminación unilateral del contrato de trabajo por no
 * superar el período de prueba", con los datos del empleado y la empresa.
 * Se firma con el representante legal y el Coordinador de RRHH, e incluye la
 * constancia del trabajador al final.
 */
export async function generateProbationTerminationPdf(input: ProbationTerminationInput) {
  const { employee, jobPositionName, cityName, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const pageWidth = doc.internal.pageSize.getWidth();
  const lineH = 5.5;
  const maxWidth = pageWidth - 28;

  let y = addHeader(doc, "Terminación periodo de prueba", employee.full_name, colors, company, logo);

  // Lugar y fecha.
  y += 8;
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  const today = new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  doc.text(`${cityName ?? "Marinilla"}, Antioquia, ${today}`, 14, y);
  y += 8;

  // Destinatario.
  doc.text("Señor(a):", 14, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.text(employee.full_name, 14, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(`C.C. ${employee.document_id}`, 14, y);
  y += 5;
  doc.text(cityName ?? "—", 14, y);
  y += 8;

  // Asunto.
  doc.setFont("helvetica", "bold");
  doc.text("Asunto: Terminación unilateral del contrato de trabajo por no superar el período de prueba.", 14, y);
  y += 8;

  const writePara = (text: string, gapAfter = 6) => {
    const lines = doc.splitTextToSize(text, maxWidth);
    y = ensureSpace(doc, y, lines.length * lineH + gapAfter);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(20, 20, 20);
    doc.text(lines, 14, y, { lineHeightFactor: lineH / 5 });
    y += lines.length * lineH + gapAfter;
  };

  writePara(`Respetado(a) ${employee.full_name}:`);
  writePara(
    `De la manera más atenta, me permito informarle que la empresa ${company?.legal_name ?? ""} identificado con NIT ${company?.nit ?? ""} ha tomado la decisión de dar por terminado de manera unilateral su contrato de trabajo, el cual fue suscrito el ${input.contractStartDate ?? employee.hire_date ?? "—"} para desempeñar el cargo de ${jobPositionName ?? "—"}.`
  );
  writePara(
    "Esta decisión se fundamenta en el artículo 78 del Código Sustantivo del Trabajo de Colombia, el cual faculta a cualquiera de las partes para dar por terminada la relación laboral en cualquier momento durante la vigencia del período de prueba, sin que ello genere el pago de indemnización alguna."
  );
  writePara(
    `Su vinculación laboral tendrá efectos hasta el día de hoy, ${today}. A partir de esta fecha, se procederá a realizar la liquidación de sus salarios, horas extras laboradas (si aplica) y las prestaciones sociales proporcionales a que tiene derecho.`
  );
  writePara(
    "Así mismo, en cumplimiento de las disposiciones legales en materia de Seguridad y Salud en el Trabajo, y de conformidad con lo establecido en el artículo 11 de la Resolución 1843 de 2025 del Ministerio del Trabajo, se le informa que el empleador ha dispuesto la realización de la evaluación médica ocupacional de egreso, cuyo propósito es valorar y registrar sus condiciones de salud al momento de finalizar la relación laboral."
  );
  writePara(
    "Dicha evaluación deberá realizarse dentro de los cinco (5) días hábiles siguientes a la terminación del vínculo laboral, para lo cual se le informará oportunamente el procedimiento, la institución prestadora del servicio y las condiciones de atención, sin costo alguno para usted."
  );
  writePara(
    "La presente comunicación constituye constancia de la información suministrada sobre este procedimiento, sin perjuicio de la respectiva notificación de los datos necesarios para acceder al examen y de las demás obligaciones legales del empleador."
  );
  writePara(
    "Agradecemos el tiempo dedicado a nuestra compañía durante este período y le deseamos éxitos en sus futuros proyectos profesionales."
  );

  doc.text("Atentamente,", 14, y);
  y += 10;

  // Bloque de firmas: Representante legal (izquierda) + Coordinador RRHH (derecha).
  y = ensureSpace(doc, y, 50);
  const colW = 85;
  const boxH = 24;
  const leftX = 14;
  const rightX = 14 + colW + 8;

  const repSig = company?.legal_rep_signature_url ? await loadImageAsDataUrl(company.legal_rep_signature_url) : null;
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.setFont("helvetica", "normal");
  doc.text("Representante legal", leftX, y);
  if (repSig) {
    try { doc.addImage(repSig, imageFormatFromDataUrl(repSig), leftX, y + 2, 55, boxH - 6); } catch { /* ignore */ }
  }
  doc.setDrawColor(200, 200, 200);
  doc.line(leftX, y + boxH, leftX + colW, y + boxH);
  doc.setFont("helvetica", "bold");
  doc.text(company?.legal_rep_name ?? "Representante Legal", leftX, y + boxH + 4);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(company?.legal_name ?? "", leftX, y + boxH + 8);

  const rrhhSig = company?.rrhh_coordinator_signature_url ? await loadImageAsDataUrl(company.rrhh_coordinator_signature_url) : null;
  doc.setTextColor(60, 60, 60);
  doc.text("Coordinador(a) de Recursos Humanos", rightX, y);
  if (rrhhSig) {
    try { doc.addImage(rrhhSig, imageFormatFromDataUrl(rrhhSig), rightX, y + 2, 55, boxH - 6); } catch { /* ignore */ }
  }
  doc.setDrawColor(200, 200, 200);
  doc.line(rightX, y + boxH, rightX + colW, y + boxH);
  doc.setFont("helvetica", "bold");
  doc.text(company?.rrhh_coordinator_name ?? "Coordinador(a) RRHH", rightX, y + boxH + 4);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(company?.legal_name ?? "", rightX, y + boxH + 8);

  y = y + boxH + 14;

  // Constancia del trabajador.
  y = ensureSpace(doc, y, 30);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text("Constancia del trabajador", 14, y);
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Firma", 14, y);
  doc.setDrawColor(200, 200, 200);
  doc.line(30, y, 120, y);
  y += 6;
  doc.text(`C.C. No. ${employee.document_id}`, 14, y);
  y += 6;
  doc.text("Fecha:", 14, y);
  doc.line(30, y, 120, y);

  addFooter(doc, company);
  saveDoc(doc, `terminacion-periodo-prueba-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

// ============================================================
// Terminación de contrato por vencimiento del término
// ============================================================

export interface ContractExpirationTerminationInput {
  employee: Pick<Employee, "full_name" | "document_id" | "hire_date" | "termination_date" | "job_position_id">;
  jobPositionName: string | null;
  cityName: string | null;
  /** Fecha de firma del contrato inicial. */
  contractStartDate?: string | null;
  /** Fecha exacta de terminación del contrato (end_date). */
  contractEndDate?: string | null;
  company?: CompanyProfile | null;
}

/**
 * Genera la carta de "Notificación de terminación de contrato de trabajo por
 * vencimiento del término", con los datos del empleado y la empresa. Se firma
 * con el representante legal y el Coordinador de RRHH, e incluye la constancia
 * del trabajador al final.
 */
export async function generateContractExpirationTerminationPdf(input: ContractExpirationTerminationInput) {
  const { employee, jobPositionName, cityName, company } = input;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const pageWidth = doc.internal.pageSize.getWidth();
  const lineH = 5.5;
  const maxWidth = pageWidth - 28;

  let y = addHeader(doc, "Terminación vencimiento término", employee.full_name, colors, company, logo);

  y += 8;
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  const today = new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  doc.text(`${cityName ?? "Marinilla"}, Antioquia, ${today}`, 14, y);
  y += 8;

  // Destinatario.
  doc.text("Señor(a):", 14, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.text(employee.full_name, 14, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(`C.C. ${employee.document_id}`, 14, y);
  y += 5;
  doc.text(cityName ?? "—", 14, y);
  y += 8;

  // Asunto.
  doc.setFont("helvetica", "bold");
  doc.text("Asunto: Notificación de terminación de contrato de trabajo por vencimiento del término", 14, y);
  y += 8;

  const writePara = (text: string, gapAfter = 6) => {
    const lines = doc.splitTextToSize(text, maxWidth);
    y = ensureSpace(doc, y, lines.length * lineH + gapAfter);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(20, 20, 20);
    doc.text(lines, 14, y, { lineHeightFactor: lineH / 5 });
    y += lines.length * lineH + gapAfter;
  };

  writePara(`Estimado(a) ${employee.full_name}:`);
  writePara(
    `De la manera más atenta, me permito informarle que la empresa ${company?.legal_name ?? ""} identificado con NIT ${company?.nit ?? ""} ha tomado la decisión de no prorrogar el contrato individual de trabajo a término fijo suscrito con usted el ${input.contractStartDate ?? employee.hire_date ?? "—"}.`
  );
  writePara(
    `Por lo anterior, el vínculo laboral finalizará el próximo ${input.contractEndDate ?? employee.termination_date ?? "—"}, de conformidad con lo establecido en el literal c) del artículo 61 del Código Sustantivo del Trabajo.`
  );
  writePara(
    "Agradecemos sinceramente el tiempo, la dedicación y los servicios prestados a nuestra organización durante el desarrollo de sus funciones."
  );
  writePara(
    "Así mismo, en cumplimiento de las disposiciones legales en materia de Seguridad y Salud en el Trabajo, y de conformidad con lo establecido en el artículo 11 de la Resolución 1843 de 2025 del Ministerio del Trabajo, se le informa que el empleador ha dispuesto la realización de la evaluación médica ocupacional de egreso, cuyo propósito es valorar y registrar sus condiciones de salud al momento de finalizar la relación laboral."
  );
  writePara(
    "Dicha evaluación deberá realizarse dentro de los cinco (5) días hábiles siguientes a la terminación del vínculo laboral, para lo cual se le informará oportunamente el procedimiento, la institución prestadora del servicio y las condiciones de atención, sin costo alguno para usted."
  );
  writePara(
    "La presente comunicación constituye constancia de la información suministrada sobre este procedimiento, sin perjuicio de la respectiva notificación de los datos necesarios para acceder al examen y de las demás obligaciones legales del empleador."
  );
  writePara(
    "La presente manifestación se incorpora como constancia de la decisión del trabajador frente a los exámenes médicos ocupacionales de retiro."
  );

  doc.text("Atentamente,", 14, y);
  y += 10;

  // Firmas: Representante legal + Coordinador RRHH.
  y = ensureSpace(doc, y, 50);
  const colW = 85;
  const boxH = 24;
  const leftX = 14;
  const rightX = 14 + colW + 8;

  const repSig = company?.legal_rep_signature_url ? await loadImageAsDataUrl(company.legal_rep_signature_url) : null;
  doc.setFontSize(8);
  doc.setTextColor(60, 60, 60);
  doc.setFont("helvetica", "normal");
  doc.text("Representante legal", leftX, y);
  if (repSig) {
    try { doc.addImage(repSig, imageFormatFromDataUrl(repSig), leftX, y + 2, 55, boxH - 6); } catch { /* ignore */ }
  }
  doc.setDrawColor(200, 200, 200);
  doc.line(leftX, y + boxH, leftX + colW, y + boxH);
  doc.setFont("helvetica", "bold");
  doc.text(company?.legal_rep_name ?? "Representante Legal", leftX, y + boxH + 4);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(company?.legal_name ?? "", leftX, y + boxH + 8);

  const rrhhSig = company?.rrhh_coordinator_signature_url ? await loadImageAsDataUrl(company.rrhh_coordinator_signature_url) : null;
  doc.setTextColor(60, 60, 60);
  doc.text("Coordinador(a) de Recursos Humanos", rightX, y);
  if (rrhhSig) {
    try { doc.addImage(rrhhSig, imageFormatFromDataUrl(rrhhSig), rightX, y + 2, 55, boxH - 6); } catch { /* ignore */ }
  }
  doc.setDrawColor(200, 200, 200);
  doc.line(rightX, y + boxH, rightX + colW, y + boxH);
  doc.setFont("helvetica", "bold");
  doc.text(company?.rrhh_coordinator_name ?? "Coordinador(a) RRHH", rightX, y + boxH + 4);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(company?.legal_name ?? "", rightX, y + boxH + 8);

  y = y + boxH + 14;

  // Constancia del trabajador.
  y = ensureSpace(doc, y, 30);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text("Constancia del trabajador", 14, y);
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Firma", 14, y);
  doc.setDrawColor(200, 200, 200);
  doc.line(30, y, 120, y);
  y += 6;
  doc.text(`C.C. No. ${employee.document_id}`, 14, y);
  y += 6;
  doc.text("Fecha:", 14, y);
  doc.line(30, y, 120, y);

  addFooter(doc, company);
  saveDoc(doc, `terminacion-vencimiento-termino-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

// ============================================================
// Aceptación de Renuncia — plantilla de Word "2. ACEPTACION RENUNCIA"
// ============================================================

export interface ResignationAcceptanceInput {
  employee: Pick<Employee, "full_name" | "document_id" | "job_position_id">;
  jobPositionName: string | null;
  /** Fecha en que el empleado presenta la renuncia (campo de entrada por teclado). */
  resignationDate: string;
  /** Último día de labores (campo de entrada por teclado). */
  terminationDate: string;
  /** Firma digital capturada en pantalla (data URL PNG). */
  employeeSignatureData?: string | null;
  /** Foto del empleado/firmante (URL pública o data URL). */
  employeePhotoUrl?: string | null;
  /** Decisión del trabajador sobre exámenes médicos de retiro: 'si' | 'no' | null. */
  examDecision?: "si" | "no" | null;
  /** Cuando es true, genera el formato en limpio para imprimir (nombre, cédula
   *  y decisión SÍ/NO vacíos; sin firma ni foto del trabajador). */
  blankMode?: boolean;
  company?: CompanyProfile | null;
}

/**
 * Genera el documento "Aceptación de Renuncia y constancia sobre exámenes médicos
 * ocupacionales de retiro" siguiendo la plantilla oficial de Word.
 *
 * - Los campos "Yo, ___, identificado(a) con cédula No. ___" se dejan EN BLANCO
 *   porque el trabajador los diligencia a mano en el momento de la firma.
 * - La fecha de renuncia y la fecha de terminación de labores se toman de los
 *   campos de entrada diligenciados por el usuario antes de descargar.
 * - La firma del trabajador y la foto se insertan en el documento PDF cuando
 *   se han capturado en pantalla.
 * - Se firma automáticamente con la firma del Coordinador de RRHH cargada en
 *   la tabla maestra de la empresa.
 */
export async function generateResignationAcceptancePdf(input: ResignationAcceptanceInput) {
  const { employee, jobPositionName, resignationDate, terminationDate, company } = input;
  const blankMode = input.blankMode ?? false;
  const examDecision = input.examDecision ?? null;
  const employeeSignatureData = blankMode ? null : input.employeeSignatureData;
  const employeePhotoUrl = blankMode ? null : input.employeePhotoUrl;
  const colors = resolveColors(company);
  const doc = new jsPDF();
  const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;
  const pageWidth = doc.internal.pageSize.getWidth();

  let y = addHeader(doc, "Aceptación de Renuncia", employee.full_name, colors, company, logo);

  // Encabezado de la empresa (nombre, NIT, lugar y fecha).
  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...colors.brand);
  doc.text(company?.legal_name ?? "", 14, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  if (company?.nit) {
    doc.text(`NIT: ${company.nit}`, 14, y);
    y += 5;
  }
  const today = new Date().toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  doc.text(`Marinilla, ${today}`, 14, y);
  y += 8;

  // Asunto — en negrita.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  const asunto = "Asunto: Aceptación de renuncia y constancia sobre exámenes médicos ocupacionales de retiro";
  const asuntoLines = doc.splitTextToSize(asunto, pageWidth - 28);
  doc.text(asuntoLines, 14, y);
  y += asuntoLines.length * 5 + 4;

  // Destinatario — Señor / Nombre / C.C. / Cargo.
  doc.setFont("helvetica", "normal");
  doc.text("Señor:", 14, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.text(employee.full_name, 14, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(`C.C. No. ${employee.document_id}`, 14, y);
  y += 5;
  doc.text(`Cargo: ${jobPositionName ?? "—"}`, 14, y);
  y += 8;

  doc.text("Cordial saludo:", 14, y);
  y += 8;

  // Cuerpo principal — aplica las fechas ingresadas por teclado.
  const resignationFormatted = formatDateLong(resignationDate);
  const terminationFormatted = formatDateLong(terminationDate);
  const body1 = `Por medio de la presente, ${company?.legal_name ?? ""} se permite informar que acepta formalmente la renuncia presentada por usted el día ${resignationFormatted}, siendo su último día de labores el ${terminationFormatted}.`;
  const body1Lines = doc.splitTextToSize(body1, pageWidth - 28);
  doc.text(body1Lines, 14, y);
  y += body1Lines.length * 5 + 4;

  const body2 = "Agradecemos los servicios prestados durante el tiempo que hizo parte de nuestra organización y le deseamos éxitos en sus futuros proyectos personales y profesionales.";
  const body2Lines = doc.splitTextToSize(body2, pageWidth - 28);
  doc.text(body2Lines, 14, y);
  y += body2Lines.length * 5 + 4;

  const body3 = "Así mismo, en cumplimiento de las disposiciones legales en materia de Seguridad y Salud en el Trabajo, y de conformidad con lo establecido en el artículo 11 de la Resolución 1843 de 2025 del Ministerio del Trabajo, se le informa que el empleador ha dispuesto la realización de la evaluación médica ocupacional de egreso, cuyo propósito es valorar y registrar sus condiciones de salud al momento de finalizar la relación laboral.";
  const body3Lines = doc.splitTextToSize(body3, pageWidth - 28);
  doc.text(body3Lines, 14, y);
  y += body3Lines.length * 5 + 4;

  const body4 = "Dicha evaluación deberá realizarse dentro de los cinco (5) días hábiles siguientes a la terminación del vínculo laboral, para lo cual se le informará oportunamente el procedimiento, la institución prestadora del servicio y las condiciones de atención, sin costo alguno para usted.";
  const body4Lines = doc.splitTextToSize(body4, pageWidth - 28);
  doc.text(body4Lines, 14, y);
  y += body4Lines.length * 5 + 4;

  const body5 = "La presente comunicación constituye constancia de la información suministrada sobre este procedimiento, sin perjuicio de la respectiva notificación de los datos necesarios para acceder al examen y de las demás obligaciones legales del empleador. Para tal efecto, se solicita que manifieste expresamente su decisión, marcando una de las siguientes opciones:";
  const body5Lines = doc.splitTextToSize(body5, pageWidth - 28);
  doc.text(body5Lines, 14, y);
  y += body5Lines.length * 5 + 6;

  // Subtítulo en negrita.
  y = ensureSpace(doc, y, 30);
  doc.setFont("helvetica", "bold");
  doc.text("MANIFESTACIÓN DEL TRABAJADOR SOBRE LOS EXÁMENES MÉDICOS OCUPACIONALES DE RETIRO", pageWidth / 2, y, { align: "center" });
  y += 8;

  // Párrafo "Yo, [nombre], identificado(a) con cédula No. [documento]".
  // En modo en limpio (blankMode) se deja vacío para diligenciar a mano al imprimir.
  // Cuando el empleado ya diligenció vía enlace, se carga con su nombre y cédula.
  doc.setFont("helvetica", "normal");
  const nameForDoc = blankMode ? "____________________________________________" : employee.full_name;
  const docForDoc = blankMode ? "____________________" : employee.document_id;
  const blankLine1 = `Yo, ${nameForDoc}, identificado(a) con cédula de ciudadanía No. ${docForDoc}, manifiesto que he sido informado(a) sobre la posibilidad de realizarme los exámenes médicos ocupacionales de retiro y expreso libremente mi decisión:`;
  const blankLines1 = doc.splitTextToSize(blankLine1, pageWidth - 28);
  doc.text(blankLines1, 14, y);
  y += blankLines1.length * 5 + 6;

  // Opciones SÍ/NO — se marca con [X] la seleccionada por el trabajador.
  doc.setFontSize(10);
  const yesBox = examDecision === "si" ? "[X]" : "[  ]";
  const noBox = examDecision === "no" ? "[X]" : "[  ]";
  doc.text(`${yesBox}  SÍ DESEO REALIZARME los exámenes médicos ocupacionales de retiro.`, 14, y);
  y += 6;
  doc.text(`${noBox}  NO DESEO REALIZARME los exámenes médicos ocupacionales de retiro.`, 14, y);
  y += 8;

  const closing = "En caso de aceptar su realización, la empresa informará el procedimiento correspondiente para su programación, de acuerdo con los lineamientos establecidos.";
  const closingLines = doc.splitTextToSize(closing, pageWidth - 28);
  doc.text(closingLines, 14, y);
  y += closingLines.length * 5 + 4;

  const closing2 = "La presente manifestación se incorpora como constancia de la decisión del trabajador frente a los exámenes médicos ocupacionales de retiro.";
  const closing2Lines = doc.splitTextToSize(closing2, pageWidth - 28);
  doc.text(closing2Lines, 14, y);
  y += closing2Lines.length * 5 + 6;

  // Cierre — "Atentamente,"
  y = ensureSpace(doc, y, 30);
  doc.text("Atentamente,", 14, y);
  y += 8;

  // Bloque de firma del Coordinador de RRHH (automática) + Coordinador Jurídico.
  y = ensureSpace(doc, y, 50);
  const rrhhSignature = company?.rrhh_coordinator_signature_url ? await loadImageAsDataUrl(company.rrhh_coordinator_signature_url) : null;
  const rrhhName = company?.rrhh_coordinator_name?.trim();
  const hasRrhh = !!rrhhSignature || !!rrhhName;

  if (hasRrhh) {
    const colW = 85;
    const sigH = 22;
    const sigW = 60;
    const leftX = 14;

    if (hasRrhh) {
      doc.setFontSize(9);
      doc.setTextColor(60, 60, 60);
      doc.setFont("helvetica", "bold");
      doc.text("Coordinador(a) de Recursos Humanos", leftX, y);
      if (rrhhSignature) {
        try {
          doc.addImage(rrhhSignature, imageFormatFromDataUrl(rrhhSignature), leftX, y + 2, sigW, sigH);
        } catch {
          // ignore malformed signature
        }
      }
      doc.setDrawColor(200, 200, 200);
      doc.line(leftX, y + sigH + 4, leftX + colW, y + sigH + 4);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      if (rrhhName) {
        doc.text(rrhhName, leftX, y + sigH + 9);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(110, 110, 110);
        doc.text("Coordinador(a) RRHH", leftX, y + sigH + 13);
      } else {
        doc.setFont("helvetica", "normal");
        doc.text("Coordinador(a) RRHH", leftX, y + sigH + 9);
      }
    }

    y += sigH + 18;
  } else {
    y += 10;
  }
  if (company?.legal_name) {
    doc.setFontSize(8);
    doc.setTextColor(110, 110, 110);
    doc.setFont("helvetica", "normal");
    doc.text(company.legal_name, 14, y);
    y += 4;
  }

  // Sección de constancia del trabajador — foto + firma digital.
  y = ensureSpace(doc, y, 70);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text("Constancia del trabajador", 14, y);
  y += 6;

  // Cargar foto del trabajador si se proporciona.
  const photoData = employeePhotoUrl ? await loadImageAsDataUrl(employeePhotoUrl) : null;
  const sigData = employeeSignatureData ?? null;

  // Diseño: foto a la izquierda (35x40), firma a la derecha (80x30).
  const blockY = y;
  const photoW = 35;
  const photoH = 40;
  const sigW = 80;
  const sigH = 30;
  const photoX = 14;
  const sigX = photoX + photoW + 14;

  if (photoData) {
    doc.setFontSize(8);
    doc.text("Foto del trabajador:", photoX, blockY - 2);
    doc.setDrawColor(200, 200, 200);
    try {
      doc.addImage(photoData, imageFormatFromDataUrl(photoData), photoX, blockY, photoW, photoH);
    } catch {
      // ignore malformed photo
    }
    doc.rect(photoX, blockY, photoW, photoH);
  } else {
    doc.setDrawColor(200, 200, 200);
    doc.rect(photoX, blockY, photoW, photoH);
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text("(Espacio para foto)", photoX + photoW / 2, blockY + photoH / 2, { align: "center" });
    doc.setTextColor(20, 20, 20);
  }

  if (sigData) {
    doc.setFontSize(8);
    doc.text("Firma del trabajador:", sigX, blockY - 2);
    doc.setDrawColor(200, 200, 200);
    try {
      doc.addImage(sigData, imageFormatFromDataUrl(sigData), sigX, blockY, sigW, sigH);
    } catch {
      // ignore malformed signature
    }
    doc.rect(sigX, blockY, sigW, sigH);
  } else {
    doc.setDrawColor(200, 200, 200);
    doc.rect(sigX, blockY, sigW, sigH);
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text("(Espacio para firma)", sigX + sigW / 2, blockY + sigH / 2, { align: "center" });
    doc.setTextColor(20, 20, 20);
  }

  y = blockY + Math.max(photoH, sigH) + 6;
  doc.setFontSize(8);
  doc.setTextColor(110, 110, 110);
  doc.setFont("helvetica", "normal");
  doc.text(`${employee.full_name}`, photoX, y);
  y += 4;
  doc.text(`C.C. No. ${employee.document_id}`, photoX, y);
  y += 4;
  doc.text(`Fecha: ${terminationFormatted}`, photoX, y);
  y += 8;

  addFooter(doc, company);
  saveDoc(doc, `aceptacion-renuncia-${employee.full_name.replace(/\s+/g, "_")}.pdf`);
}

/**
 * Convierte una fecha en formato "YYYY-MM-DD" a su representación larga en
 * español colombiano: "5 de mayo de 2026". Si la fecha no es válida, devuelve
 * el texto original para no romper el documento.
 */
function formatDateLong(dateStr: string): string {
  if (!dateStr) return "—";
  // Acepta "YYYY-MM-DD" o cualquier string parseable por Date.
  const parts = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let date: Date | null = null;
  if (parts) {
    date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  } else {
    const parsed = new Date(dateStr);
    if (!isNaN(parsed.getTime())) date = parsed;
  }
  if (!date) return dateStr;
  return date.toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Genera la "Circular QR" — un documento de bienvenida que invita al empleado a
 * usar el portal del empleado mediante su código QR único. Incluye encabezado y
 * pie de página con los datos de la empresa (logo, razón social, NIT, contacto),
 * un saludo personalizado con el nombre del empleado, instrucciones de uso y el
 * QR real del portal del empleado.
 */
export async function generateCircularQrPdf(opts: {
  company: Pick<CompanyProfile, "legal_name" | "nit" | "logo_url" | "address" | "email" | "mobile_phone" | "office_phone" | "hr_phone" | "header_color"> | null;
  employeeName: string;
  portalUrl: string;
}): Promise<void> {
  const { company, employeeName, portalUrl } = opts;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentW = pageW - margin * 2;
  const footerH = 20;
  const footerY = pageH - footerH;

  // Helper: dibuja texto envuelto al ancho de contenido y avanza y.
  // Si no cabe antes del pie de página, añade una hoja nueva.
  const drawWrapped = (text: string, opts2: { x?: number; fontSize?: number; fontStyle?: "normal" | "bold" | "italic"; color?: [number, number, number]; align?: "left" | "center"; lineH?: number; maxWidth?: number }) => {
    const x = opts2.x ?? margin;
    const mw = opts2.maxWidth ?? contentW;
    const lh = opts2.lineH ?? 5;
    doc.setFont("helvetica", opts2.fontStyle ?? "normal");
    doc.setFontSize(opts2.fontSize ?? 10);
    if (opts2.color) doc.setTextColor(opts2.color[0], opts2.color[1], opts2.color[2]);
    const lines = doc.splitTextToSize(text, mw);
    for (const line of lines) {
      if (y + lh > footerY - 4) { doc.addPage(); y = 15; }
      doc.text(line, x, y, { align: opts2.align ?? "left" });
      y += lh;
    }
  };

  // --- Color de marca ---
  const hc: RGB = (company?.header_color && hexToRgb(company.header_color)) || DEFAULT_BRAND_COLOR;

  // --- Encabezado ---
  const headerH = 28;
  doc.setFillColor(hc[0], hc[1], hc[2]);
  doc.rect(0, 0, pageW, headerH, "F");

  let logoX = margin;
  if (company?.logo_url) {
    try {
      const logoData = await loadImageAsDataUrl(company.logo_url);
      if (logoData) {
        doc.addImage(logoData, "PNG", logoX, 4, 20, 20);
        logoX += 24;
      }
    } catch { /* sin logo */ }
  }

  // Texto del encabezado (truncado para que no se desborde).
  const headerTextW = pageW - logoX - margin;
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  const nameLines = doc.splitTextToSize(company?.legal_name ?? "Empresa", headerTextW);
  doc.text(nameLines.slice(0, 1), logoX, 12);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  if (company?.nit) doc.text(`NIT: ${company.nit}`, logoX, 17);
  if (company?.address) {
    const addrLines = doc.splitTextToSize(company.address, headerTextW);
    doc.text(addrLines.slice(0, 1), logoX, 22);
  }

  // --- Saludo ---
  let y = headerH + 14;
  drawWrapped(`¡${employeeName.toUpperCase()}!`, { fontSize: 15, fontStyle: "bold", color: [hc[0], hc[1], hc[2]], align: "center", lineH: 7 });
  drawWrapped("¡TU INFORMACIÓN LABORAL, AHORA MÁS CERCA DE TI!", { fontSize: 12, fontStyle: "bold", color: [hc[0], hc[1], hc[2]], align: "center", lineH: 6 });
  y += 4;

  // --- Bienvenida ---
  drawWrapped(`Te damos la bienvenida a una nueva forma de estar conectado con ${company?.legal_name ?? "la empresa"}. Hemos implementado un código QR único que te permitirá consultar tu información laboral directamente desde tu celular, sin necesidad de desplazarte hasta nuestras oficinas.`, { fontSize: 10, color: [50, 50, 50], lineH: 5 });
  y += 4;

  // --- QR ---
  const qrSize = 50;
  const qrX = (pageW - qrSize) / 2;
  if (y + qrSize + 10 > footerY - 4) { doc.addPage(); y = 15; }
  doc.setFillColor(245, 245, 245);
  doc.roundedRect(qrX - 4, y - 2, qrSize + 8, qrSize + 8, 2, 2, "F");
  try {
    const qrDataUrl = await QRCode.toDataURL(portalUrl, { width: 400, margin: 1 });
    doc.addImage(qrDataUrl, "PNG", qrX, y, qrSize, qrSize);
  } catch { /* sin QR */ }
  drawWrapped("Escanea este código QR con tu celular", { fontSize: 9, fontStyle: "bold", color: [hc[0], hc[1], hc[2]], align: "center", lineH: 5 });
  y += 6;

  // --- Beneficios ---
  drawWrapped("¿QUÉ BENEFICIOS TIENES AL UTILIZARLO?", { fontSize: 11, fontStyle: "bold", color: [hc[0], hc[1], hc[2]], lineH: 6 });
  const benefits: [string, string][] = [
    ["AHORRO DE TIEMPO", "Consulta tu información sin desplazamientos innecesarios."],
    ["ACCESO INMEDIATO", "Ingresa desde tu celular cuando necesites revisar tus datos."],
    ["MAYOR AUTONOMÍA", "Consulta documentos e información laboral por tu cuenta."],
    ["ORGANIZACIÓN", "Encuentra en un solo lugar diferentes aspectos de tu trabajo."],
    ["COMUNICACIÓN", "Mantente informado sobre tus novedades y actividades laborales."],
  ];
  for (const [title, desc] of benefits) {
    if (y + 8 > footerY - 4) { doc.addPage(); y = 15; }
    // Título en negrita + descripción envuelta en la misma línea.
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(50, 50, 50);
    doc.text(`• ${title}`, margin, y);
    doc.setFont("helvetica", "normal");
    const descW = contentW - 45;
    const descLines = doc.splitTextToSize(desc, descW);
    doc.text(descLines, margin + 45, y);
    y += Math.max(5, descLines.length * 4.5);
  }
  y += 4;

  // --- Instrucciones ---
  drawWrapped("¿CÓMO INGRESAR MEDIANTE EL CÓDIGO QR?", { fontSize: 11, fontStyle: "bold", color: [hc[0], hc[1], hc[2]], lineH: 6 });
  const steps = [
    "Desbloquea tu celular.",
    "Abre la aplicación de la cámara.",
    "Ubica el código QR que aparece en este documento.",
    "Apunta la cámara hacia el código, procurando que aparezca completo.",
    "Espera unos segundos hasta que aparezca un enlace.",
    "Presiona el enlace que aparece en la pantalla.",
    "Allí podrás consultar: Bitácora, Novedades, Colillas, Turnos, Memorandos, Dotación, Contrato, Plan de trabajo y tus datos personales.",
  ];
  for (let i = 0; i < steps.length; i++) {
    drawWrapped(`${i + 1}. ${steps[i]}`, { fontSize: 9.5, color: [50, 50, 50], lineH: 4.5 });
  }
  y += 4;

  // --- Recomendaciones ---
  drawWrapped("RECOMENDACIONES IMPORTANTES", { fontSize: 11, fontStyle: "bold", color: [hc[0], hc[1], hc[2]], lineH: 6 });
  const recs = [
    "Utiliza siempre el código QR oficial suministrado por la empresa.",
    "No lo compartas: tu código es único e intransferible.",
    "Evita ingresar desde dispositivos públicos o de otras personas.",
    "Verifica que estés consultando tu propia información.",
    "Reporta cualquier inconsistencia o dificultad de acceso.",
    "Mantén actualizados tus datos personales ante Recursos Humanos.",
  ];
  for (const r of recs) {
    drawWrapped(`• ${r}`, { fontSize: 9.5, color: [50, 50, 50], lineH: 4.5 });
  }

  // --- Cierre ---
  y += 4;
  const closing = company?.legal_name
    ? `¡EN ${company.legal_name.toUpperCase()} AVANZAMOS CONTIGO!`
    : "¡AVANZAMOS CONTIGO!";
  drawWrapped(closing, { fontSize: 11, fontStyle: "bold", color: [hc[0], hc[1], hc[2]], align: "center", lineH: 6 });

  // --- Pie de página (en cada hoja) ---
  const drawFooter = () => {
    doc.setFillColor(hc[0], hc[1], hc[2]);
    doc.rect(0, footerY, pageW, footerH, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    const phones = [company?.mobile_phone, company?.office_phone, company?.hr_phone].filter(Boolean).join(" · ");
    let fy = footerY + 6;
    if (phones) { doc.text(`WhatsApp / Teléfono: ${phones}`, pageW / 2, fy, { align: "center" }); fy += 5; }
    if (company?.email) { doc.text(`Correo: ${company.email}`, pageW / 2, fy, { align: "center" }); fy += 5; }
    doc.setFont("helvetica", "bold");
    doc.text(company?.legal_name ?? "", pageW / 2, fy, { align: "center" });
  };

  // Dibujar pie en la hoja actual y en todas las hojas anteriores.
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    drawFooter();
  }

  saveDoc(doc, `Circular-QR-${employeeName.replace(/\s+/g, "-")}.pdf`);
}

/**
 * Genera un PDF de carnés QR para impresión y corte. Cada carné contiene el QR
 * único del portal del empleado, su nombre, cédula y celular, con una línea
 * punteada alrededor para cortar. Se organizan varios carnés por hoja (2
 * columnas × 4 filas = 8 por página A4), optimizado para imprimir y cortar
 * para pegar detrás de un carnet físico.
 */
export async function generateEmployeeQrCardsPdf(opts: {
  employees: Array<{ id: string; full_name: string; document_id: string; phone: string | null; portal_token: string | null }>;
  company: Pick<CompanyProfile, "legal_name" | "logo_url" | "nit"> | null;
}): Promise<void> {
  const { employees, company } = opts;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // Layout: 2 columnas × 4 filas = 8 carnés por hoja.
  const margin = 8;
  const gap = 4;
  const cols = 2;
  const rows = 4;
  const cardW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
  const cardH = (pageH - margin * 2 - gap * (rows - 1)) / rows;

  // Logo de la empresa (cargado una sola vez).
  let logoData: string | null = null;
  if (company?.logo_url) {
    try { logoData = await loadImageAsDataUrl(company.logo_url); } catch { /* sin logo */ }
  }

  const hc: RGB = (company && (company as Record<string, unknown>).header_color && hexToRgb((company as Record<string, unknown>).header_color as string)) || DEFAULT_BRAND_COLOR;

  let idx = 0;
  for (const emp of employees) {
    // Generar URL del portal del empleado.
    if (!emp.portal_token) continue; // saltar empleados sin token
    const portalUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/empleado/${emp.portal_token}`;

    // Posición del carné en la cuadrícula.
    const col = idx % cols;
    const row = Math.floor(idx / cols) % rows;
    if (idx > 0 && col === 0 && row === 0) doc.addPage();
    const x = margin + col * (cardW + gap);
    const y = margin + (row % rows) * (cardH + gap);

    // --- Borde punteado para corte ---
    doc.setLineDashPattern([2, 1.5], 0);
    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cardW, cardH, 3, 3, "S");
    doc.setLineDashPattern([], 0);

    // --- Banda superior de color con nombre de la empresa ---
    const bandH = 9;
    doc.setFillColor(hc[0], hc[1], hc[2]);
    doc.roundedRect(x, y, cardW, bandH, 3, 3, "F");
    doc.setFillColor(hc[0], hc[1], hc[2]);
    doc.rect(x, y + bandH - 4, cardW, 4, "F"); // tapar el redondeo inferior de la banda

    let textX = x + 3;
    if (logoData) {
      try {
        doc.addImage(logoData, "PNG", x + 2, y + 1, 7, 7);
        textX += 8;
      } catch { /* sin logo */ }
    }
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    const companyName = (company?.legal_name ?? "Empresa").slice(0, 38);
    doc.text(companyName, textX, y + 5.5);

    // --- QR ---
    const qrSize = Math.min(cardW * 0.55, cardH * 0.45, 30);
    const qrX = x + (cardW - qrSize) / 2;
    const qrY = y + bandH + 3;
    try {
      const qrDataUrl = await QRCode.toDataURL(portalUrl, { width: 300, margin: 0 });
      doc.addImage(qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);
    } catch { /* sin QR */ }

    // --- Datos del empleado debajo del QR ---
    let dy = qrY + qrSize + 4;
    doc.setTextColor(40, 40, 40);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const nameLines = doc.splitTextToSize(emp.full_name, cardW - 6);
    doc.text(nameLines.slice(0, 2), x + cardW / 2, dy, { align: "center" });
    dy += nameLines.length > 1 ? 8 : 4.5;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(80, 80, 80);
    doc.text(`CC: ${emp.document_id}`, x + cardW / 2, dy, { align: "center" });
    dy += 4;
    if (emp.phone) {
      doc.text(`Cel: ${emp.phone}`, x + cardW / 2, dy, { align: "center" });
      dy += 4;
    }

    // --- Pie del carné ---
    doc.setFontSize(5.5);
    doc.setTextColor(120, 120, 120);
    doc.text("Escanea para ver tu portal del empleado", x + cardW / 2, y + cardH - 3, { align: "center" });

    idx++;
  }

  if (idx === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(100, 100, 100);
    doc.text("No hay empleados con QR de portal generado.", pageW / 2, pageH / 2, { align: "center" });
  }

  saveDoc(doc, `Carnes-QR-Empleados.pdf`);
}

