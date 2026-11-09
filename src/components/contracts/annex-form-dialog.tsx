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
import { Loader2, Plus, Pencil, FileSignature, Link as LinkIcon, Copy } from "lucide-react";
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
      } else {
        setTitle("");
        setAnnexDate(new Date().toISOString().slice(0, 10));
        setTemplateId("");
        setContent("");
        setCurrentAnnex(null);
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
    setSubmitting(true);
    const fkField = appliesTo === "cliente" ? "client_contract_id" : "employee_contract_id";
    const payload = {
      applies_to: appliesTo,
      [fkField]: contractId,
      title: title.trim(),
      annex_date: annexDate,
      template_id: templateId || null,
      content: content.trim() || null,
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
          <div className="grid grid-cols-2 gap-3">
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
