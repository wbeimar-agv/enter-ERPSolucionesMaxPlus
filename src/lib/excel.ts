import ExcelJS from "exceljs";
import type { CompanyProfile } from "@/lib/types";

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
