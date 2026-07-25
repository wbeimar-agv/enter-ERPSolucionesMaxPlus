import ExcelJS from "exceljs";

/**
 * Reads the first worksheet of an uploaded .xlsx file, using row 1 as headers.
 * Headers are normalized (trimmed, lowercased) so callers can match them loosely.
 * Returns one plain object per data row, keyed by the normalized header.
 */
export async function parseExcelFile(file: File): Promise<Record<string, string>[]> {
  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = await file.arrayBuffer();
  await workbook.xlsx.load(arrayBuffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const headerRow = worksheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = String(cell.value ?? "").trim().toLowerCase();
  });

  const rows: Record<string, string>[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Record<string, string> = {};
    let hasValue = false;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const key = headers[colNumber];
      if (!key) return;
      const value = cell.value;
      const text =
        value == null
          ? ""
          : typeof value === "object" && "text" in (value as Record<string, unknown>)
            ? String((value as { text: unknown }).text ?? "")
            : String(value);
      if (text.trim()) hasValue = true;
      obj[key] = text.trim();
    });
    if (hasValue) rows.push(obj);
  });

  return rows;
}

/**
 * Downloads a blank .xlsx template with the given headers, so users know the expected format.
 * When `exampleRow` is provided, it is written as row 2 with a distinctive gray italic style
 * (matching the zebra tone used in excel.ts) so users can see an example of the expected data.
 * The example row MUST be deleted before uploading the file, or it will be imported as a record.
 */
export async function downloadExcelTemplate(
  headers: string[],
  fileName: string,
  exampleRow?: (string | number)[]
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Plantilla");
  sheet.addRow(headers);
  sheet.getRow(1).font = { bold: true };

  if (exampleRow && exampleRow.length > 0) {
    const row = sheet.addRow(exampleRow);
    row.eachCell((cell) => {
      cell.font = { italic: true, color: { argb: "FF6B7280" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F1" } };
    });
  }

  sheet.columns = headers.map(() => ({ width: 24 }));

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

export function parseBoolean(value: string | undefined): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  return ["si", "sí", "true", "1", "x", "yes"].includes(normalized);
}
