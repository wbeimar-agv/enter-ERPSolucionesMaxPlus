import ExcelJS from "exceljs";
import type { CompanyProfile, Employee, PayrollRunLine, SgsstSurveyQuestion, SgsstSurveyOption, SgsstSurveyAnswer, SgsstRespondentReportRow } from "@/lib/types";

export interface ExcelColumn {
  header: string;
  key: string;
  width?: number;
}

const BRAND_ARGB = "FF12433F"; // matches the app's green primary color
const SUBTEXT_ARGB = "FF6B7280"; // muted gray for the NIT / report line
const BORDER_ARGB = "FFDDDDDD";
const ZEBRA_ARGB = "FFF3F4F1";
const ROWBORDER_ARGB = "FFE5E5E5";

/**
 * Loads an image URL (Supabase Storage public URL, etc.) into a base64 data URL
 * together with the extension exceljs expects for `workbook.addImage`. Mirrors
 * `loadImageAsDataUrl` from pdf.ts but returns the pieces exceljs needs.
 */
async function loadImageForExcel(
  url: string
): Promise<{ base64: string; extension: "png" | "jpeg" | "gif" } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const mimeMatch = /^data:([^;]+);base64,/.exec(dataUrl);
    const mime = mimeMatch?.[1] ?? blob.type ?? "image/png";
    const extension: "png" | "jpeg" | "gif" =
      mime === "image/jpeg" ? "jpeg" : mime === "image/gif" ? "gif" : "png";
    return { base64: dataUrl, extension };
  } catch {
    return null;
  }
}

/**
 * Generates and downloads a real .xlsx file with a styled header row and auto-sized columns.
 * Kept generic so every report screen can reuse the same visual style.
 *
 * When a `company` with a `logo_url` is provided, the sheet opens with a branded
 * header block (logo over column A, legal name + NIT/report line on rows 1–2,
 * spacer on row 3) before the column headers on row 4 — mirroring the PDF
 * documents. Without a company (or without a logo), it behaves exactly like
 * before: column headers on row 1.
 */
export async function exportToExcel(
  sheetName: string,
  columns: ExcelColumn[],
  rows: Record<string, unknown>[],
  fileName: string,
  company?: CompanyProfile | null
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Personal en Misión";
  workbook.created = new Date();

  const useBrandHeader = !!company?.logo_url;

  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: useBrandHeader ? 4 : 1 }],
  });

  // When branding, the column headers are written manually on row 4, so the
  // auto `header` (which would land on row 1) is omitted to avoid duplicates.
  sheet.columns = columns.map((c) => ({
    key: c.key,
    width: c.width ?? 22,
    ...(useBrandHeader ? {} : { header: c.header }),
  }));

  if (useBrandHeader && company) {
    const lastCol = Math.max(columns.length, 2);

    // Row 1 — legal company name (merged across columns B..lastCol).
    if (lastCol >= 2) sheet.mergeCells(1, 2, 1, lastCol);
    const nameCell = sheet.getCell(1, 2);
    nameCell.value = company.legal_name ?? sheetName;
    nameCell.font = { bold: true, size: 14, color: { argb: BRAND_ARGB } };
    nameCell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(1).height = 22;

    // Row 2 — NIT + report/sheet name (merged across columns B..lastCol).
    if (lastCol >= 2) sheet.mergeCells(2, 2, 2, lastCol);
    const subParts = [company.nit ? `NIT ${company.nit}` : null, sheetName].filter(
      (v): v is string => Boolean(v)
    );
    const subCell = sheet.getCell(2, 2);
    subCell.value = subParts.join("  ·  ");
    subCell.font = { size: 9, color: { argb: SUBTEXT_ARGB } };
    subCell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(2).height = 16;

    // Row 3 — spacer.
    sheet.getRow(3).height = 6;

    // Row 4 — column headers with the same branded style as before.
    const headerRow = sheet.getRow(4);
    columns.forEach((c, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = c.header;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_ARGB } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: BORDER_ARGB } },
        bottom: { style: "thin", color: { argb: BORDER_ARGB } },
      };
    });
    headerRow.height = 20;

    // Logo floating over column A, rows 1–3 (matches the PDF header layout).
    const image = company.logo_url ? await loadImageForExcel(company.logo_url) : null;
    if (image) {
      const imageId = workbook.addImage({
        base64: image.base64,
        extension: image.extension,
      });
      sheet.addImage(imageId, {
        tl: { col: 0, row: 0 },
        ext: { width: 110, height: 52 },
      });
    }
  } else {
    // Original behavior: branded header row on row 1.
    const headerRow = sheet.getRow(1);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_ARGB } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: BORDER_ARGB } },
        bottom: { style: "thin", color: { argb: BORDER_ARGB } },
      };
    });
    headerRow.height = 20;
  }

  rows.forEach((row, idx) => {
    const excelRow = sheet.addRow(row);
    if (idx % 2 === 1) {
      excelRow.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_ARGB } };
      });
    }
    excelRow.eachCell((cell) => {
      cell.border = {
        bottom: { style: "hair", color: { argb: ROWBORDER_ARGB } },
      };
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Exporta el detalle de una liquidación de nómina a Excel. */
export async function exportPayrollRunExcel(
  lines: PayrollRunLine[],
  employees: Map<string, Employee>,
  year: number,
  month: number,
  company?: CompanyProfile | null,
  periodLabel?: string
) {
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", { month: "long" });
  const titleSuffix = periodLabel ? ` — ${periodLabel}` : "";
  const rows = lines.map((l) => {
    const emp = employees.get(l.employee_id);
    return {
      empleado: emp?.full_name ?? "—",
      documento: emp?.document_id ?? "—",
      salario_base: l.base_salary,
      auxilio_transporte: l.transport_allowance,
      horas_ordinarias: l.ordinary_hours,
      ordinaria: l.ordinary_pay,
      extra_diurna: l.extra_diurna_pay,
      extra_nocturna: l.extra_nocturna_pay,
      recargo_nocturno: l.recargo_nocturno_pay,
      dominical_festivo: l.dominical_festivo_pay,
      extra_dominical_diurna: l.extra_dominical_diurna_pay,
      extra_dominical_nocturna: l.extra_dominical_nocturna_pay,
      novedades_bonificaciones: l.novedades_bonuses,
      novedades_descuentos: l.novedades_deductions,
      salud: l.health_deduction,
      pension: l.pension_deduction,
      provision_cesantias: l.cesantias_prov,
      provision_intereses: l.intereses_cesantias_prov,
      provision_prima: l.prima_prov,
      provision_vacaciones: l.vacaciones_prov,
      bono_alimentacion: l.food_allowance ?? 0,
      bono_cumplimiento: l.performance_bonus ?? 0,
      bono_fechas_especiales: l.special_dates_bonus ?? 0,
      auxilio_extralegal: l.extralegal_allowance ?? 0,
      total_devengado: l.gross_total,
      neto_pagar: l.net_total,
    };
  });
  await exportToExcel(
    `Liquidación ${monthLabel} ${year}${titleSuffix}`,
    [
      { header: "Empleado", key: "empleado", width: 28 },      { header: "Documento", key: "documento", width: 16 },
      { header: "Salario base", key: "salario_base", width: 16 },
      { header: "Aux. transporte", key: "auxilio_transporte", width: 16 },
      { header: "Horas ordinarias", key: "horas_ordinarias", width: 14 },
      { header: "Ordinaria", key: "ordinaria", width: 14 },
      { header: "Extra diurna", key: "extra_diurna", width: 14 },
      { header: "Extra nocturna", key: "extra_nocturna", width: 14 },
      { header: "Recargo nocturno", key: "recargo_nocturno", width: 14 },
      { header: "Dominical/festivo", key: "dominical_festivo", width: 16 },
      { header: "Extra dominical diurna", key: "extra_dominical_diurna", width: 18 },
      { header: "Extra dominical nocturna", key: "extra_dominical_nocturna", width: 20 },
      { header: "Novedades bonificaciones", key: "novedades_bonificaciones", width: 20 },
      { header: "Novedades descuentos", key: "novedades_descuentos", width: 18 },
      { header: "Salud", key: "salud", width: 14 },
      { header: "Pensión", key: "pension", width: 14 },
      { header: "Prov. cesantías", key: "provision_cesantias", width: 16 },
      { header: "Prov. intereses", key: "provision_intereses", width: 16 },
      { header: "Prov. prima", key: "provision_prima", width: 14 },
      { header: "Prov. vacaciones", key: "provision_vacaciones", width: 16 },
      { header: "Bono alimentación", key: "bono_alimentacion", width: 16 },
      { header: "Bono cumplimiento", key: "bono_cumplimiento", width: 16 },
      { header: "Bono fechas especiales", key: "bono_fechas_especiales", width: 18 },
      { header: "Aux. extralegal", key: "auxilio_extralegal", width: 16 },
      { header: "Total devengado", key: "total_devengado", width: 16 },
      { header: "Neto a pagar", key: "neto_pagar", width: 16 },
    ],
    rows,
    `liquidacion-${year}-${String(month).padStart(2, "0")}`,
    company
  );
}

/** Exporta un reporte de resultados de una encuesta SGSST (una fila por opción/respuesta),
 *  con la imagen adjunta de cada pregunta embebida en una columna "Imagen". */
export async function exportSgsstSurveyExcel(
  survey: { title: string; audience?: string | null },
  questions: SgsstSurveyQuestion[],
  optionsByQuestion: Record<string, SgsstSurveyOption[]>,
  answers: SgsstSurveyAnswer[],
  respondentCount: number,
  company?: CompanyProfile | null,
  respondents?: { id: string; respondent_name: string; identifier: string; submitted_at: string | null }[]
) {
  const typeLabel: Record<string, string> = {
    opcion_unica: "Opción única",
    opcion_multiple: "Opción múltiple",
    abierta: "Respuesta abierta",
  };
  const isImage = (url: string) => /\.(png|jpe?g|gif|webp)$/i.test(url);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Personal en Misión";
  workbook.created = new Date();
  const useBrand = !!company?.logo_url;
  const sheet = workbook.addWorksheet("Resultados encuesta", {
    views: [{ state: "frozen", ySplit: useBrand ? 4 : 1 }],
  });
  const columns = [
    { header: "Pregunta", key: "pregunta", width: 42 },
    { header: "Tipo", key: "tipo", width: 18 },
    { header: "Opción / Respuesta", key: "opcion", width: 34 },
    { header: "Valor", key: "valor", width: 12 },
    { header: "Respuestas", key: "respuestas", width: 12 },
    { header: "Porcentaje", key: "porcentaje", width: 12 },
    { header: "Imagen", key: "imagen", width: 20 },
  ];
  sheet.columns = columns.map((c) => ({ key: c.key, width: c.width, ...(useBrand ? {} : { header: c.header }) }));

  const styleHeaderRow = (rowNum: number) => {
    const headerRow = sheet.getRow(rowNum);
    columns.forEach((c, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = c.header;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_ARGB } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: BORDER_ARGB } },
        bottom: { style: "thin", color: { argb: BORDER_ARGB } },
      };
    });
    headerRow.height = 20;
  };

  if (useBrand && company) {
    const lastCol = columns.length;
    if (lastCol >= 2) {
      sheet.mergeCells(1, 2, 1, lastCol);
      sheet.mergeCells(2, 2, 2, lastCol);
    }
    const nameCell = sheet.getCell(1, 2);
    nameCell.value = company.legal_name ?? "Resultados encuesta";
    nameCell.font = { bold: true, size: 14, color: { argb: BRAND_ARGB } };
    nameCell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(1).height = 22;
    const subParts = [company.nit ? `NIT ${company.nit}` : null, "Reporte encuesta SGSST"].filter(Boolean);
    const subCell = sheet.getCell(2, 2);
    subCell.value = subParts.join("  ·  ");
    subCell.font = { size: 9, color: { argb: SUBTEXT_ARGB } };
    subCell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(2).height = 16;
    sheet.getRow(3).height = 6;
    styleHeaderRow(4);
    const logoImg = company.logo_url ? await loadImageForExcel(company.logo_url) : null;
    if (logoImg) {
      const imageId = workbook.addImage({ base64: logoImg.base64, extension: logoImg.extension });
      sheet.addImage(imageId, { tl: { col: 0, row: 0 }, ext: { width: 110, height: 52 } });
    }
  } else {
    styleHeaderRow(1);
  }

  let zebra = false;
  const addRow = (obj: Record<string, unknown>) => {
    const r = sheet.addRow(obj);
    if (zebra) {
      r.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_ARGB } };
      });
    }
    r.eachCell((cell) => {
      cell.border = { bottom: { style: "hair", color: { argb: ROWBORDER_ARGB } } };
    });
    zebra = !zebra;
    return r;
  };

  addRow({
    pregunta: `Encuesta: ${survey.title}`,
    tipo: `Audiencia: ${survey.audience === "empleado" ? "Empleados" : survey.audience === "cliente" ? "Clientes" : "—"}`,
    opcion: `Destinatarios respondidos: ${respondentCount}`,
    valor: "",
    respuestas: "",
    porcentaje: "",
    imagen: "",
  });

  for (const q of questions) {
    const opts = optionsByQuestion[q.id] ?? [];
    let firstRow: { number: number } | null = null;

    if (q.question_type === "abierta") {
      const texts = answers
        .filter((a) => a.question_id === q.id && a.answer_text)
        .map((a) => a.answer_text as string);
      firstRow = addRow({
        pregunta: q.question_text,
        tipo: typeLabel[q.question_type] ?? q.question_type,
        opcion: `${texts.length} respuesta(s) abierta(s)`,
        valor: "",
        respuestas: texts.length,
        porcentaje: "",
        imagen: "",
      });
      texts.forEach((t, i) =>
        addRow({ pregunta: "", tipo: "", opcion: `R${i + 1}. ${t}`, valor: "", respuestas: "", porcentaje: "", imagen: "" })
      );
    } else {
      const total = answers.filter((a) => a.question_id === q.id).length;
      if (opts.length === 0) {
        firstRow = addRow({
          pregunta: q.question_text,
          tipo: typeLabel[q.question_type] ?? q.question_type,
          opcion: "Sin opciones",
          valor: "",
          respuestas: "",
          porcentaje: "",
          imagen: "",
        });
      } else {
        opts.forEach((opt, i) => {
          const count = answers.filter((a) => a.question_id === q.id && a.option_id === opt.id).length;
          const pct = total ? Math.round((count / total) * 100) : 0;
          const r = addRow({
            pregunta: i === 0 ? q.question_text : "",
            tipo: i === 0 ? (typeLabel[q.question_type] ?? q.question_type) : "",
            opcion: opt.option_label,
            valor: opt.option_value ?? "",
            respuestas: count,
            porcentaje: `${pct}%`,
            imagen: "",
          });
          if (i === 0) firstRow = r;
        });
      }
    }

    // Embebe el adjunto de la pregunta en la columna "Imagen" (G) sobre su primera fila.
    if (q.attachment_url && firstRow) {
      const anchorRow = firstRow.number - 1; // 0-based
      if (isImage(q.attachment_url)) {
        const img = await loadImageForExcel(q.attachment_url);
        if (img) {
          const imageId = workbook.addImage({ base64: img.base64, extension: img.extension });
          sheet.addImage(imageId, { tl: { col: 6, row: anchorRow }, ext: { width: 90, height: 55 } });
          sheet.getRow(firstRow.number).height = 60;
        }
      } else {
        const cell = sheet.getCell(firstRow.number, 7);
        cell.value = { text: q.attachment_name || "Ver documento", hyperlink: q.attachment_url } as unknown as string;
        cell.font = { color: { argb: "FF1F6FEB" }, underline: true };
      }
    }
  }

  // ===== Segunda hoja: Respuestas por empleado =====
  if (respondents && respondents.length > 0 && questions.length > 0) {
    const detailSheet = workbook.addWorksheet("Respuestas por empleado", {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    // Build option label map for quick lookup.
    const optionLabelMap = new Map<string, string>();
    for (const opts of Object.values(optionsByQuestion)) {
      for (const opt of opts) {
        optionLabelMap.set(opt.id, opt.option_label);
      }
    }

    // Columns: Empleado | Identificación | Fecha respuesta | Q1 | Q2 | ...
    const detailColumns = [
      { header: "Empleado", key: "empleado", width: 32 },
      { header: "Identificación", key: "identificacion", width: 18 },
      { header: "Fecha respuesta", key: "fecha", width: 20 },
      ...questions.map((q, i) => ({
        header: `P${i + 1}. ${q.question_text.length > 40 ? q.question_text.slice(0, 37) + "..." : q.question_text}`,
        key: `q_${q.id}`,
        width: 30,
      })),
    ];
    detailSheet.columns = detailColumns.map((c) => ({ key: c.key, width: c.width }));

    // Style header row.
    const detailHeaderRow = detailSheet.getRow(1);
    detailColumns.forEach((c, idx) => {
      const cell = detailHeaderRow.getCell(idx + 1);
      cell.value = c.header;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_ARGB } };
      cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      cell.border = {
        top: { style: "thin", color: { argb: BORDER_ARGB } },
        bottom: { style: "thin", color: { argb: BORDER_ARGB } },
      };
    });
    detailHeaderRow.height = 36;

    // Build answers map: respondent_id → question_id → response text.
    const answersByRespondent = new Map<string, Map<string, string[]>>();
    for (const a of answers) {
      const qMap = answersByRespondent.get(a.respondent_id) ?? new Map<string, string[]>();
      const list = qMap.get(a.question_id) ?? [];
      if (a.option_id) {
        list.push(optionLabelMap.get(a.option_id) ?? "—");
      } else if (a.answer_text) {
        list.push(a.answer_text);
      }
      qMap.set(a.question_id, list);
      answersByRespondent.set(a.respondent_id, qMap);
    }

    // Sort respondents: answered first (by submitted_at desc), then unanswered.
    const sortedRespondents = [...respondents].sort((a, b) => {
      if (a.submitted_at && !b.submitted_at) return -1;
      if (!a.submitted_at && b.submitted_at) return 1;
      if (a.submitted_at && b.submitted_at) return b.submitted_at.localeCompare(a.submitted_at);
      return a.respondent_name.localeCompare(b.respondent_name);
    });

    let detailZebra = false;
    for (const r of sortedRespondents) {
      const qMap = answersByRespondent.get(r.id);
      const rowObj: Record<string, unknown> = {
        empleado: r.respondent_name,
        identificacion: r.identifier,
        fecha: r.submitted_at ? new Date(r.submitted_at).toLocaleString("es-CO") : "Sin responder",
      };
      for (const q of questions) {
        const responses = qMap?.get(q.id) ?? [];
        rowObj[`q_${q.id}`] = responses.length > 0 ? responses.join("; ") : "—";
      }
      const row = detailSheet.addRow(rowObj);
      if (detailZebra) {
        row.eachCell((cell) => {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_ARGB } };
        });
      }
      row.eachCell((cell) => {
        cell.border = { bottom: { style: "hair", color: { argb: ROWBORDER_ARGB } } };
        cell.alignment = { vertical: "top", wrapText: true };
      });
      detailZebra = !detailZebra;
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "reporte-encuesta-sgsst.xlsx";
  link.click();
  URL.revokeObjectURL(url);
}

/** Reporte de destinatarios de una encuesta SGSST: nombre, identificación, estado,
 *  fecha de respuesta y la foto del empleado/cliente embebida en la columna "Foto".
 *  Ordenado por fecha de respuesta (respondidos primero); los pendientes al final. */
export async function exportSgsstRespondentsExcel(
  survey: { title: string; audience?: string | null },
  rows: SgsstRespondentReportRow[],
  company?: CompanyProfile | null
) {
  const answered = rows.filter((r) => r.answered);
  const pending = rows.filter((r) => !r.answered);
  const sorted = [
    ...answered.sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "")),
    ...pending,
  ];

  const audienceLabel =
    survey.audience === "empleado" ? "Empleados" : survey.audience === "cliente" ? "Clientes" : "—";

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Personal en Misión";
  workbook.created = new Date();
  const useBrand = !!company?.logo_url;
  const sheet = workbook.addWorksheet("Destinatarios encuesta", {
    views: [{ state: "frozen", ySplit: useBrand ? 4 : 1 }],
  });
  const columns = [
    { header: "Foto", key: "foto", width: 14 },
    { header: "Destinatario", key: "destinatario", width: 34 },
    { header: "Identificación", key: "identificacion", width: 18 },
    { header: "Estado", key: "estado", width: 16 },
    { header: "Fecha de respuesta", key: "fecha", width: 24 },
  ];
  sheet.columns = columns.map((c) => ({ key: c.key, width: c.width, ...(useBrand ? {} : { header: c.header }) }));

  const styleHeaderRow = (rowNum: number) => {
    const headerRow = sheet.getRow(rowNum);
    columns.forEach((c, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = c.header;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_ARGB } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = {
        top: { style: "thin", color: { argb: BORDER_ARGB } },
        bottom: { style: "thin", color: { argb: BORDER_ARGB } },
      };
    });
    headerRow.height = 20;
  };

  if (useBrand && company) {
    const lastCol = columns.length;
    if (lastCol >= 2) {
      sheet.mergeCells(1, 2, 1, lastCol);
      sheet.mergeCells(2, 2, 2, lastCol);
    }
    const nameCell = sheet.getCell(1, 2);
    nameCell.value = company.legal_name ?? "Destinatarios encuesta SGSST";
    nameCell.font = { bold: true, size: 14, color: { argb: BRAND_ARGB } };
    nameCell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(1).height = 22;
    const subParts = [
      company.nit ? `NIT ${company.nit}` : null,
      `Encuesta: ${survey.title}`,
      `Audiencia: ${audienceLabel}`,
      `Respondidos: ${answered.length}`,
      `Pendientes: ${pending.length}`,
    ].filter(Boolean);
    const subCell = sheet.getCell(2, 2);
    subCell.value = subParts.join("  ·  ");
    subCell.font = { size: 9, color: { argb: SUBTEXT_ARGB } };
    subCell.alignment = { vertical: "middle", horizontal: "left" };
    sheet.getRow(2).height = 16;
    sheet.getRow(3).height = 6;
    styleHeaderRow(4);
    const logoImg = company.logo_url ? await loadImageForExcel(company.logo_url) : null;
    if (logoImg) {
      const imageId = workbook.addImage({ base64: logoImg.base64, extension: logoImg.extension });
      sheet.addImage(imageId, { tl: { col: 0, row: 0 }, ext: { width: 110, height: 52 } });
    }
  } else {
    styleHeaderRow(1);
  }

  let zebra = false;
  for (const r of sorted) {
    const excelRow = sheet.addRow({
      foto: "",
      destinatario: r.name,
      identificacion: r.identifier || "—",
      estado: r.answered ? "Respondido" : "Pendiente",
      fecha: r.submittedAt ? new Date(r.submittedAt).toLocaleString("es-CO") : "—",
    });
    if (zebra) {
      excelRow.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_ARGB } };
      });
    }
    excelRow.eachCell((cell) => {
      cell.border = { bottom: { style: "hair", color: { argb: ROWBORDER_ARGB } } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });
    zebra = !zebra;

    if (r.photoUrl) {
      const img = await loadImageForExcel(r.photoUrl);
      if (img) {
        const imageId = workbook.addImage({ base64: img.base64, extension: img.extension });
        sheet.addImage(imageId, {
          tl: { col: 0, row: excelRow.number - 1 },
          ext: { width: 70, height: 52 },
        });
        sheet.getRow(excelRow.number).height = 54;
      }
    } else {
      sheet.getRow(excelRow.number).height = 22;
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `reporte-destinatarios-sgsst-${survey.title.replace(/\s+/g, "_")}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
