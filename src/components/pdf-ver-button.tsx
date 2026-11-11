import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PdfVerButtonProps {
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
}

/**
 * Botón "Ver PDF" (icono de ojo) que abre la vista previa del documento en una
 * pestaña nueva del navegador. Se coloca junto al botón de descarga correspondiente.
 */
export function PdfVerButton({
  onClick,
  disabled,
  className,
  title = "Ver PDF",
}: PdfVerButtonProps) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={className}
    >
      <Eye className="h-4 w-4" />
    </Button>
  );
}
