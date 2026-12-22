import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Plus, Pencil, FileSignature, Link as LinkIcon, Copy, Upload, FileText, Download, Eye } from "lucide-react";
import type { ContractAnnex, ContractTemplate } from "@/lib/types";

interface AnnexFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appliesTo: "cliente" | "empleado";
  contractId: string;
  contractNumber: string;
  onSaved: () => void;
  editingAnnex?: ContractAnnex | null;
}

export function AnnexFormDialog({
  open,
  onOpenChange,
  appliesTo,
  contractId,
  contractNumber,
  onSaved,
  editingAnnex,
}: AnnexFormDialogProps) {
  const { profile } = useAuth();
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [title, setTitle] = useState("");
  const [annexDate, setAnnexDate] = useState(new Date().toISOString().slice(0, 10));
  const [templateId, setTemplateId] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [currentAnnex, setCurrentAnnex] = useState<ContractAnnex | null>(null);
  const [mode, setMode] = useState<"texto" | "scan">("texto");
  const [annexNumber, setAnnexNumber] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("contract_templates")
      .select("*")
      .eq("applies_to", "otro_si")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setTemplates((data as ContractTemplate[] | null) ?? []));
  }, []);

  useEffect(() => {
    if (open) {
      if (editingAnnex) {
        setTitle(editingAnnex.title);
        setAnnexDate(editingAnnex.annex_date);
        setTemplateId(editingAnnex.template_id ?? "");
        setContent(editingAnnex.content ?? "");
        setCurrentAnnex(editingAnnex);
        setAnnexNumber(editingAnnex.annex_number ?? "");
        setPdfUrl((editingAnnex as ContractAnnex & { pdf_url?: string | null }).pdf_url ?? null);
        setMode((editingAnnex as ContractAnnex & { pdf_url?: string | null }).pdf_url ? "scan" : "texto");
      } else {
        setTitle("");
        setAnnexDate(new Date().toISOString().slice(0, 10));
        setTemplateId("");
        setContent("");
        setCurrentAnnex(null);
        setAnnexNumber("");
        setPdfFile(null);
        setPdfUrl(null);
        setMode("texto");
      }
    }
  }, [open, editingAnnex]);

  const onTemplateChange = (id: string) => {
    setTemplateId(id);
    const tpl = templates.find((t) => t.id === id);
    if (tpl?.content) setContent(tpl.content);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Ingresa un título para el anexo");
      return;
    }
    if (mode === "scan" && !pdfFile && !pdfUrl) {
      toast.error("Carga el PDF del otro sí escaneado");
      return;
    }
    setSubmitting(true);
    const fkField = appliesTo === "cliente" ? "client_contract_id" : "employee_contract_id";

    // Subir PDF si hay archivo nuevo
    let finalPdfUrl = pdfUrl;
    if (pdfFile) {
      const ext = (pdfFile.name.split(".").pop() || "pdf").toLowerCase();
      const path = `annex-${contractId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("contract-evidence")
        .upload(path, pdfFile, { upsert: true });
      if (upErr) {
        setSubmitting(false);
        toast.error("No se pudo subir el PDF", { description: upErr.message });
        return;
      }
      finalPdfUrl = supabase.storage.from("contract-evidence").getPublicUrl(path).data.publicUrl;
    }

    const payload = {
      applies_to: appliesTo,
      [fkField]: contractId,
      title: title.trim(),
      annex_date: annexDate,
      annex_number: annexNumber.trim() || null,
      template_id: templateId || null,
      content: mode === "texto" ? (content.trim() || null) : null,
      pdf_url: mode === "scan" ? finalPdfUrl : null,
      status: "borrado" as const,
    };
    const { data, error } = editingAnnex
      ? await supabase.from("contract_annexes").update(payload).eq("id", editingAnnex.id).select().single()
      : await supabase.from("contract_annexes").insert(payload).select().single();
    setSubmitting(false);
    if (error || !data) {
      toast.error("No se pudo guardar el anexo", { description: error?.message });
      return;
    }
    toast.success(editingAnnex ? "Anexo actualizado" : "Anexo creado");
    setCurrentAnnex(data as ContractAnnex);
    setPdfUrl(finalPdfUrl);
    onOpenChange(false);
    onSaved();
  };

  const generateToken = async () => {
    if (!currentAnnex) return;
    const token = crypto.randomUUID();
    const { error } = await supabase
      .from("contract_annexes")
      .update({ public_token: token, link_disabled: false })
      .eq("id", currentAnnex.id);
    if (error) {
      toast.error("No se pudo generar el enlace", { description: error.message });
      return;
    }
    setCurrentAnnex({ ...currentAnnex, public_token: token });
    toast.success("Enlace generado");
  };

  const toggleLink = async () => {
    if (!currentAnnex) return;
    const newVal = !currentAnnex.link_disabled;
    const { error } = await supabase
      .from("contract_annexes")
      .update({ link_disabled: newVal })
      .eq("id", currentAnnex.id);
    if (!error) {
      setCurrentAnnex({ ...currentAnnex, link_disabled: newVal });
      toast.success(newVal ? "Enlace desactivado" : "Enlace reactivado");
    }
  };

  const isSigned = !!currentAnnex?.company_rep_signature_data || !!currentAnnex?.counterpart_signature_data;
  const signUrl = currentAnnex?.public_token
    ? `${window.location.origin}/#/firma-anexo/${currentAnnex.public_token}`
    : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {editingAnnex ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {editingAnnex ? "Editar anexo" : "Nuevo anexo — Otro sí"}
          </DialogTitle>
          <DialogDescription>
            Contrato: {contractNumber || "Sin número"} · {appliesTo === "cliente" ? "Cliente" : "Empleado"}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="annex-title">Título del anexo</Label>
            <Input
              id="annex-title"
              required
              placeholder="ej. Modificación de tarifa, Prórroga de vigencia"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="annex-date">Fecha del anexo</Label>
            <Input
              id="annex-date"
              type="date"
              required
              value={annexDate}
              onChange={(e) => setAnnexDate(e.target.value)}
            />
          </div>

          {/* Selector de modo: texto o documento escaneado */}
          <div className="flex gap-2 rounded-lg border border-border p-1">
            <Button
              type="button"
              variant={mode === "texto" ? "default" : "ghost"}
              size="sm"
              className="flex-1"
              onClick={() => setMode("texto")}
            >
              <FileText className="h-4 w-4" />
              Contenido de texto
            </Button>
            <Button
              type="button"
              variant={mode === "scan" ? "default" : "ghost"}
              size="sm"
              className="flex-1"
              onClick={() => setMode("scan")}
            >
              <Upload className="h-4 w-4" />
              Documento escaneado
            </Button>
          </div>

          {mode === "texto" ? (
            <>
              <div className="space-y-2">
                <Label>Plantilla</Label>
                <Select value={templateId || "none"} onValueChange={(v) => onTemplateChange(v === "none" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona una plantilla" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin plantilla</SelectItem>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="annex-content">Contenido del anexo</Label>
                <Textarea
                  id="annex-content"
                  rows={8}
                  placeholder="Escribe o pega el contenido del otro sí..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  El contenido se genera a partir de la plantilla seleccionada y puede editarse libremente.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="annex-number">Consecutivo del otro sí (manual)</Label>
                <Input
                  id="annex-number"
                  placeholder="ej. OS-001, Otro sí 2, Adenda 2026-01"
                  value={annexNumber}
                  onChange={(e) => setAnnexNumber(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Número o identificación manual del otro sí.
                </p>
              </div>
              <div className="space-y-2">
                <Label>PDF del otro sí escaneado</Label>
                {pdfUrl && !pdfFile ? (
                  <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                    <FileText className="h-8 w-8 text-primary" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-foreground">PDF cargado</p>
                      <p className="text-xs text-muted-foreground">{annexNumber || "Sin consecutivo"}</p>
                    </div>
                    <div className="flex gap-1">
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => window.open(pdfUrl, "_blank")} title="Ver PDF">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => {
                        const a = document.createElement("a");
                        a.href = pdfUrl;
                        a.download = `otro-si-${annexNumber || contractNumber}.pdf`;
                        a.click();
                      }} title="Descargar PDF">
                        <Download className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ) : null}
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm hover:bg-accent">
                  <Upload className="h-4 w-4" />
                  {pdfFile ? pdfFile.name : pdfUrl ? "Cambiar PDF" : "Subir PDF escaneado"}
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                {pdfFile && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPdfFile(null)}>
                    Quitar archivo
                  </Button>
                )}
              </div>
            </>
          )}

          {/* Sección de firmas */}
          {currentAnnex && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <Label>Firmas</Label>
              <div className="flex items-center gap-2">
                {isSigned ? (
                  <Badge variant="success">Firmado</Badge>
                ) : (
                  <Badge variant="warning">Pendiente de firma</Badge>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={generateToken}
                  disabled={!currentAnnex}
                >
                  <FileSignature className="h-4 w-4" />
                  {currentAnnex.public_token ? "Regenerar enlace" : "Generar enlace de firma"}
                </Button>
                {currentAnnex.public_token && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={toggleLink}
                  >
                    {currentAnnex.link_disabled ? "Reactivar enlace" : "Desactivar enlace"}
                  </Button>
                )}
              </div>
              {signUrl && !currentAnnex.link_disabled && (
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-2 py-1.5">
                  <LinkIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate text-xs text-muted-foreground">{signUrl}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 shrink-0"
                    onClick={() => {
                      navigator.clipboard.writeText(signUrl);
                      toast.success("Enlace copiado");
                    }}
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
              )}
              {currentAnnex.link_disabled && (
                <p className="text-xs text-destructive">El enlace de firma está desactivado.</p>
              )}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
