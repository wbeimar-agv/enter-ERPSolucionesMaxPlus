import ExcelJS from "exceljs";
import type { Database, Tables } from "@/integrations/supabase/types";
import type { CompanyProfile, Employee, PayrollRunLine } from "@/lib/types";

export type PaymentFieldOrigin = Database["public"]["Enums"]["payment_field_origin"];
export type PaymentFieldSection = Database["public"]["Enums"]["payment_field_section"];
export type PaymentFormatField = Tables<"payment_format_fields">;

/** Cuenta bancaria de la empresa marcada como cuenta para pago. */
export interface PaymentBankAccount {
  id: string;
  bank_name: string | null;
  account_type: string | null;
  account_number: string | null;
  payment_format_code: string | null;
  bank_entity_id: string | null;
  is_payment_account: boolean | null;
}

export interface PaymentFormatConfig {
  code: string;
  label: string;
  sheetName: string;
  filePrefix: string;
  /** Indica si el formato incluye una sección pagador (fila de datos del pagador). */
  hasPayerSection: boolean;
  /** Fila del título (opcional). */
  titleRow?: number;
  /** Fila del encabezado de la sección pagador (opcional). */
  payerHeaderRow?: number;
  /** Fila de datos del pagador (opcional). */
  payerDataRow?: number;
  /** Fila del encabezado de beneficiarios. */
  beneficiaryHeaderRow: number;
  /** Primera fila de datos de beneficiarios. */
  beneficiaryDataStartRow: number;
}

/** Fila de la tabla maestra `payment_formats` (formatos creados por la empresa). */
export interface PaymentFormatRow {
  id: string;
  code: string;
  label: string;
  sheet_name: string;
  file_prefix: string;
  has_payer_section: boolean;
}

/**
 * Formatos soportados y su layout de filas en el Excel generado.
 * El layout (posición de filas) es propio de cada formato bancario; los
 * campos/columnas se parametrizan en la tabla `payment_format_fields`.
 */
export const PAYMENT_FORMATS: PaymentFormatConfig[] = [
  {
    code: "bancolombia",
    label: "Bancolombia (ACH)",
    sheetName: "FORMATOPAB",
    filePrefix: "bancolombia-ACH",
    hasPayerSection: true,
    titleRow: 1,
    payerHeaderRow: 3,
    payerDataRow: 4,
    beneficiaryHeaderRow: 5,
    beneficiaryDataStartRow: 6,
  },
  {
    code: "av_villas",
    label: "AV Villas (ACH)",
    sheetName: "Hoja1",
    filePrefix: "av-villas-ACH",
    hasPayerSection: false,
    beneficiaryHeaderRow: 1,
    beneficiaryDataStartRow: 2,
  },
];

export function getPaymentFormatConfig(code: string): PaymentFormatConfig | undefined {
  return PAYMENT_FORMATS.find((f) => f.code === code);
}

/**
 * Construye la configuración de un formato a partir de una fila de `payment_formats`.
 * El layout de filas se deriva de `has_payer_section`:
 *  - con sección pagador: título en fila 1, pagador (header fila 3 / datos fila 4),
 *    beneficiarios (header fila 5 / datos fila 6+).
 *  - sin sección pagador: beneficiarios (header fila 1 / datos fila 2+).
 */
export function buildConfigFromRow(row: PaymentFormatRow): PaymentFormatConfig {
  if (row.has_payer_section) {
    return {
      code: row.code,
      label: row.label,
      sheetName: row.sheet_name || "Hoja1",
      filePrefix: row.file_prefix || "pago",
      hasPayerSection: true,
      titleRow: 1,
      payerHeaderRow: 3,
      payerDataRow: 4,
      beneficiaryHeaderRow: 5,
      beneficiaryDataStartRow: 6,
    };
  }
  return {
    code: row.code,
    label: row.label,
    sheetName: row.sheet_name || "Hoja1",
    filePrefix: row.file_prefix || "pago",
    hasPayerSection: false,
    beneficiaryHeaderRow: 1,
    beneficiaryDataStartRow: 2,
  };
}

export const PAYMENT_FIELD_ORIGIN_LABELS: Record<PaymentFieldOrigin, string> = {
  empleado: "Empleado",
  nomina: "Nómina calculada",
  empresa: "Empresa",
  cuenta_bancaria: "Cuenta bancaria (origen)",
  fijo: "Valor fijo",
  calculado: "Calculado",
};

export const PAYMENT_FIELD_SECTION_LABELS: Record<PaymentFieldSection, string> = {
  pagador: "Pagador",
  beneficiario: "Beneficiario",
};

export const PAYMENT_DATA_FORMATS = ["text", "number", "uppercase", "date"] as const;
export type PaymentDataFormat = (typeof PAYMENT_DATA_FORMATS)[number];

export const PAYMENT_DATA_FORMAT_LABELS: Record<PaymentDataFormat, string> = {
  text: "Texto",
  number: "Número",
  uppercase: "Mayúsculas",
  date: "Fecha",
};

/** Catálogo de campos fuente disponibles por origen, para el panel de parametrización. */
export const PAYMENT_SOURCE_FIELDS: Record<PaymentFieldOrigin, string[]> = {
  empleado: [
    "full_name",
    "document_id",
    "document_type_code",
    "bank_entity_code",
    "bank_account_number",
    "bank_account_type",
    "bank_account_type_label",
    "email",
    "phone",
  ],
  nomina: ["net_total", "base_salary", "worked_days"],
  empresa: ["legal_name", "nit", "nit_digits", "address", "email"],
  cuenta_bancaria: [
    "bank_name",
    "account_number",
    "account_type",
    "account_type_code",
    "account_type_label",
  ],
  fijo: [],
  calculado: ["desc_pago", "fecha_aplicacion", "referencia_nomina", "referencia_nomina_periodo"],
};

export interface PaymentResolveDeps {
  companyProfile: CompanyProfile | null;
  bankAccount: PaymentBankAccount | null;
  bankEntities: Map<string, { code: string | null; name: string | null }>;
  documentTypes: Map<string, { code: string; name: string }>;
  year: number;
  month: number;
  payPeriod: string | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function accountTypeCode(type: string | null | undefined): string {
  return type === "corriente" ? "D" : "S";
}

function accountTypeLabel(type: string | null | undefined): string {
  return type === "corriente" ? "CTA CORRIENTE" : "CTA AHORROS";
}

/** Calcula los valores dinámicos del formato (descripción del pago y fecha de aplicación). */
function resolveComputed(sourceField: string, deps: PaymentResolveDeps): string {
  const { year, month, payPeriod } = deps;
  const monthStr = pad2(month);
  const isFirst = !!payPeriod && payPeriod.includes("Primera");
  const isSecond = !!payPeriod && payPeriod.includes("Segunda");
  const dd = isFirst ? "01" : isSecond ? "15" : "00";
  switch (sourceField) {
    case "desc_pago":
    case "referencia_nomina":
      return `NOM${monthStr}${dd}`;
    case "fecha_aplicacion": {
      const day = isFirst ? "15" : isSecond ? pad2(new Date(year, month, 0).getDate()) : "01";
      return `${year}${monthStr}${day}`;
    }
    case "referencia_nomina_periodo":
      return `NOMINA ${monthStr}/${year}`;
    default:
      return "";
  }
}

/**
 * Resuelve el valor de un campo parametrizado para una línea de nómina.
 * Devuelve el valor crudo (string | number); el formateo (mayúsculas/número)
 * lo aplica el constructor del Excel según `data_format`.
 */
export function resolveFieldValue(
  field: PaymentFormatField,
  employee: Employee | null,
  line: PayrollRunLine | null,
  deps: PaymentResolveDeps
): string | number {
  let value: string | number = "";

  switch (field.source_origin) {
    case "fijo":
      value = field.fixed_value ?? "";
      break;
    case "calculado":
      value = resolveComputed(field.source_field ?? "", deps);
      break;
    case "empresa": {
      const p = deps.companyProfile;
      switch (field.source_field) {
        case "legal_name": value = p?.legal_name ?? ""; break;
        case "nit": value = p?.nit ?? ""; break;
        case "nit_digits": value = (p?.nit ?? "").replace(/\D/g, ""); break;
        case "address": value = p?.address ?? ""; break;
        case "email": value = p?.email ?? ""; break;
        default: value = "";
      }
      break;
    }
    case "cuenta_bancaria": {
      const a = deps.bankAccount;
      switch (field.source_field) {
        case "bank_name": value = a?.bank_name ?? ""; break;
        case "account_number": value = a?.account_number ?? ""; break;
        case "account_type": value = a?.account_type ?? ""; break;
        case "account_type_code": value = a ? accountTypeCode(a.account_type) : ""; break;
        case "account_type_label": value = a ? accountTypeLabel(a.account_type) : ""; break;
        default: value = "";
      }
      break;
    }
    case "empleado": {
      const e = employee;
      switch (field.source_field) {
        case "full_name": value = e?.full_name ?? ""; break;
        case "document_id": value = e?.document_id ?? ""; break;
        case "bank_account_number": value = e?.bank_account_number ?? ""; break;
        case "bank_account_type": value = e?.bank_account_type ?? ""; break;
        case "bank_account_type_label": value = accountTypeLabel(e?.bank_account_type); break;
        case "email": value = e?.email ?? ""; break;
        case "phone": value = e?.phone ?? ""; break;
        case "document_type_code":
          value = e?.document_type_id ? (deps.documentTypes.get(e.document_type_id)?.code ?? "1") : "1";
          break;
        case "bank_entity_code":
          value = e?.bank_entity_id ? (deps.bankEntities.get(e.bank_entity_id)?.code ?? "") : "";
          break;
        default: value = "";
      }
      break;
    }
    case "nomina": {
      const l = line;
      switch (field.source_field) {
        case "net_total": value = l?.net_total ?? 0; break;
        case "base_salary": value = l?.base_salary ?? 0; break;
        case "worked_days": value = l?.worked_days ?? 0; break;
        default: value = "";
      }
      break;
    }
  }

  return value;
}

export interface BuiltPaymentFile {
  blob: Blob;
  fileName: string;
}

/**
 * Construye el archivo Excel de un formato de pago bancario a partir de los
 * campos parametrizados en `payment_format_fields` y el layout del formato.
 */
export async function buildPaymentFormatFile(params: {
  config: PaymentFormatConfig;
  fields: PaymentFormatField[];
  lines: PayrollRunLine[];
  employeesMap: Map<string, Employee>;
  deps: PaymentResolveDeps;
}): Promise<BuiltPaymentFile> {
  const { config, fields, lines, employeesMap, deps } = params;
  const pagadorFields = fields
    .filter((f) => f.section === "pagador")
    .sort((a, b) => a.field_order - b.field_order);
  const beneficiarioFields = fields
    .filter((f) => f.section === "beneficiario")
    .sort((a, b) => a.field_order - b.field_order);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Personal en Misión";
  const sheet = workbook.addWorksheet(config.sheetName);

  // Título opcional (fila propia del formato).
  if (config.titleRow) {
    sheet.getCell(`A${config.titleRow}`).value = `FORMATO PAGO ACH ${config.label}`;
  }

  // Sección pagador: encabezado + una fila de datos (valores del pagador/empresa).
  if (pagadorFields.length > 0 && config.payerHeaderRow && config.payerDataRow) {
    const headerRow = sheet.getRow(config.payerHeaderRow);
    headerRow.values = pagadorFields.map((f) => f.column_label);
    headerRow.font = { bold: true };

    const dataRow = sheet.getRow(config.payerDataRow);
    dataRow.values = pagadorFields.map((f) =>
      transformValue(resolveFieldValue(f, null, null, deps), f.data_format as PaymentDataFormat)
    );
    applyNumberFormats(dataRow, pagadorFields);
  }

  // Sección beneficiario: encabezado + una fila por línea de nómina.
  const benHeaderRow = sheet.getRow(config.beneficiaryHeaderRow);
  benHeaderRow.values = beneficiarioFields.map((f) => f.column_label);
  benHeaderRow.font = { bold: true };

  let rowIdx = config.beneficiaryDataStartRow;
  for (const line of lines) {
    const employee = employeesMap.get(line.employee_id) ?? null;
    const row = sheet.getRow(rowIdx);
    row.values = beneficiarioFields.map((f) =>
      transformValue(resolveFieldValue(f, employee, line, deps), f.data_format as PaymentDataFormat)
    );
    applyNumberFormats(row, beneficiarioFields);
    rowIdx++;
  }

  // Anchos de columna: toman el ancho parametrizado del campo en esa posición
  // (beneficiario primero, pagador como respaldo para columnas compartidas).
  const maxCols = Math.max(beneficiarioFields.length, pagadorFields.length);
  for (let i = 0; i < maxCols; i++) {
    const ben = beneficiarioFields[i];
    const pag = pagadorFields[i];
    const width = ben?.column_width ?? pag?.column_width ?? 22;
    const col = sheet.getColumn(i + 1);
    col.width = width;
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const monthStr = pad2(deps.month);
  return { blob, fileName: `${config.filePrefix}-${monthStr}-${deps.year}.xlsx` };
}

/** Aplica el `data_format` al valor crudo (sin tocar la celda). */
function transformValue(raw: string | number, dataFormat: PaymentDataFormat): string | number {
  switch (dataFormat) {
    case "number":
      return typeof raw === "number" ? raw : Number(raw) || 0;
    case "uppercase":
      return String(raw).toUpperCase();
    case "date":
    case "text":
    default:
      return String(raw);
  }
}

/** Fija el formato numérico (#,##0.00) en las celdas de los campos de tipo número. */
function applyNumberFormats(row: ExcelJS.Row, fields: PaymentFormatField[]) {
  fields.forEach((f, i) => {
    if ((f.data_format as PaymentDataFormat) === "number") {
      row.getCell(i + 1).numFmt = "#,##0.00";
    }
  });
}
