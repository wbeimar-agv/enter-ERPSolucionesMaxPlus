import { FileSpreadsheet, FileText, Image as ImageIcon, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { exportToExcel } from "@/lib/excel";
import type { CompanyProfile } from "@/lib/types";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

interface ExportButtonsProps {
  targetRef: React.RefObject<HTMLElement | null>;
  filename: string;
  excelSheets?: Array<{ name: string; columns: Array<{ header: string; key: string }>; rows: Record<string, unknown>[] }>;
  company?: CompanyProfile | null;
}

export default function ExportButtons({ targetRef, filename, excelSheets, company }: ExportButtonsProps) {
  const [busy, setBusy] = useState<"pdf" | "excel" | "image" | null>(null);

  const handlePdf = async () => {
    if (!targetRef.current) return;
    setBusy("pdf");
    try {
      const canvas = await html2canvas(targetRef.current, { scale: 2, backgroundColor: "#ffffff", useCORS: true });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgW = pageW;
      const imgH = (canvas.height * imgW) / canvas.width;
      let heightLeft = imgH;
      let position = 0;
      pdf.addImage(imgData, "PNG", 0, position, imgW, imgH);
      heightLeft -= pageH;
      while (heightLeft > 0) {
        position = heightLeft - imgH;
        pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, position, imgW, imgH);
        heightLeft -= pageH;
      }
      pdf.save(`${filename}.pdf`);
    } finally {
      setBusy(null);
    }
  };

  const handleImage = async () => {
    if (!targetRef.current) return;
    setBusy("image");
    try {
      const canvas = await html2canvas(targetRef.current, { scale: 2, backgroundColor: "#ffffff", useCORS: true });
      const link = document.createElement("a");
      link.download = `${filename}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } finally {
      setBusy(null);
    }
  };

  const handleExcel = async () => {
    if (!excelSheets?.length) return;
    setBusy("excel");
    try {
      // El helper exportToExcel maneja una sola hoja; iteramos y descargamos la primera,
      // el resto como workbook combinado se omite por simplicidad.
      const first = excelSheets[0];
      await exportToExcel(first.name, first.columns, first.rows, `${filename}.xlsx`, company);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={handlePdf} disabled={busy !== null}>
        {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
        PDF
      </Button>
      <Button variant="outline" size="sm" onClick={handleImage} disabled={busy !== null}>
        {busy === "image" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
        Imagen
      </Button>
      {excelSheets && excelSheets.length > 0 && (
        <Button variant="outline" size="sm" onClick={handleExcel} disabled={busy !== null}>
          {busy === "excel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
          Excel
        </Button>
      )}
    </div>
  );
}
