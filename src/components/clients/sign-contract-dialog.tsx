import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { useAuth } from "@/hooks/use-auth";
import { CAN_SIGN_REP_SIGNATURE } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SignaturePad } from "@/components/shared/signature-pad";
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";
import { Loader2, PenLine, CheckCircle2, Camera, X, Lock } from "lucide-react";

interface SignContractDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  table: "client_contracts" | "employee_contracts";
  contractId: string | null;
  counterpartLabel: string; // "Cliente" or "Empleado"
  defaultCounterpartName?: string;
  defaultRepName?: string;
  onSigned: () => void;
}

export function SignContractDialog({
  open,
  onOpenChange,
  table,
  contractId,
  counterpartLabel,
  defaultCounterpartName,
  defaultRepName,
  onSigned,
}: SignContractDialogProps) {
  const { companyProfile } = useCompanyProfile();
  const { profile } = useAuth();
  const requireRepAuth = table === "employee_contracts";
  const canSignRepRole = !!profile && CAN_SIGN_REP_SIGNATURE.includes(profile.role);
  const [repSignature, setRepSignature] = useState<string | null>(null);
  const [repName, setRepName] = useState(defaultRepName ?? "");
  const [repAuthorized, setRepAuthorized] = useState(false);
  const [authToken, setAuthToken] = useState("");
  const [authorizing, setAuthorizing] = useState(false);
  const [counterpartSignature, setCounterpartSignature] = useState<string | null>(null);
  const [counterpartName, setCounterpartName] = useState(defaultCounterpartName ?? "");
  const [counterpartPhotoFile, setCounterpartPhotoFile] = useState<File | null>(null);
  const [counterpartPhotoPreview, setCounterpartPhotoPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Auto-fill the company's legal representative name and registered signature from "Mi empresa"
  // as soon as the dialog opens, so the user doesn't need to click an extra button.
  useEffect(() => {
    if (!open) return;
    setRepName(defaultRepName ?? companyProfile?.legal_rep_name ?? "");
    // Para contratos de empleados, la firma del representante legal requiere
    // autorización (rol + clave de borrado): no se carga hasta que se autorice.
    setRepSignature(requireRepAuth ? null : (companyProfile?.legal_rep_signature_url ?? null));
    setRepAuthorized(false);
    setAuthToken("");
    setCounterpartName(defaultCounterpartName ?? "");
    setCounterpartSignature(null);
    setCounterpartPhotoFile(null);
    setCounterpartPhotoPreview(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, companyProfile?.legal_rep_signature_url]);

  const useRegisteredSignature = () => {
    if (companyProfile?.legal_rep_signature_url) {
      setRepSignature(companyProfile.legal_rep_signature_url);
      setRepName(companyProfile?.legal_rep_name ?? repName);
    }
  };

  // Para contratos de empleados, cargar la firma del representante legal exige
  // rol admin/coordinador_rrhh y la clave de borrado del usuario (mismo token
  // que se usa para eliminar datos). Solo tras validarla se carga la firma.
  const authorizeRepSignature = async () => {
    if (!profile) return;
    if (!canSignRepRole) {
      toast.error("Tu rol no tiene permiso para cargar la firma del representante legal");
      return;
    }
    if (!authToken) {
      toast.error("Ingresa tu clave de borrado");
      return;
    }
    setAuthorizing(true);
    try {
      const { data: prof, error: profErr } = await supabase
        .from("profiles")
        .select("deletion_password")
        .eq("id", profile.id)
        .maybeSingle();
      if (profErr || !prof) {
        toast.error("No se pudo validar la clave", { description: profErr?.message });
        return;
      }
      if (!prof.deletion_password) {
        toast.error("No tienes una clave de borrado configurada", {
          description: "Pide al administrador que la asigne desde Usuarios y accesos.",
        });
        return;
      }
      if (prof.deletion_password !== authToken) {
        toast.error("Clave de autorización incorrecta");
        return;
      }
      setRepSignature(companyProfile?.legal_rep_signature_url ?? null);
      setRepName(defaultRepName ?? companyProfile?.legal_rep_name ?? repName);
      setRepAuthorized(true);
      toast.success("Firma del representante legal autorizada");
    } finally {
      setAuthorizing(false);
    }
  };

  const setCounterpartPhoto = (file: File) => {
    setCounterpartPhotoFile(file);
    setCounterpartPhotoPreview(URL.createObjectURL(file));
  };

  const handleCounterpartPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCounterpartPhoto(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractId) return;
    if (requireRepAuth && repSignature && !repAuthorized) {
      toast.error("Autoriza la carga de la firma del representante legal");
      return;
    }
    if (!repSignature && !counterpartSignature) {
      toast.error("Registra al menos una firma antes de guardar");
      return;
    }
    setSubmitting(true);
    const payload: Record<string, unknown> = {};
    if (repSignature) {
      payload.company_rep_signature_data = repSignature;
      payload.company_rep_signed_by_name = repName;
      payload.company_rep_signed_at = new Date().toISOString();
    }
    if (counterpartSignature) {
      payload.counterpart_signature_data = counterpartSignature;
      payload.counterpart_signed_by_name = counterpartName;
      payload.counterpart_signed_at = new Date().toISOString();

      if (counterpartPhotoFile) {
        const ext = (counterpartPhotoFile.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
        const path = `${contractId}-${Date.now()}.${ext || "jpg"}`;
        const { error: uploadError } = await supabase.storage
          .from("contract-evidence")
          .upload(path, counterpartPhotoFile, { upsert: true });
        if (uploadError) {
          setSubmitting(false);
          toast.error("No se pudo subir la foto", { description: uploadError.message });
          return;
        }
        const { data: publicUrlData } = supabase.storage.from("contract-evidence").getPublicUrl(path);
        payload.counterpart_photo_url = publicUrlData.publicUrl;
      }
    }

    const { error } = await supabase.from(table).update(payload).eq("id", contractId);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la firma", { description: error.message });
      return;
    }
    toast.success("Firma registrada correctamente");
    onOpenChange(false);
    onSigned();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PenLine className="h-4 w-4" />
            Firmar contrato
          </DialogTitle>
          <DialogDescription>
            Registra la firma del representante legal de la empresa y/o la firma de {counterpartLabel.toLowerCase()}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label>Representante legal de la empresa</Label>
            {requireRepAuth && !repAuthorized ? (
              <div className="space-y-2">
                {canSignRepRole ? (
                  <>
                    <p className="text-xs text-muted-foreground">
                      Ingresa tu clave de borrado para autorizar la carga de la firma del representante legal.
                    </p>
                    <div className="flex items-end gap-2">
                      <div className="flex-1 space-y-1">
                        <Label className="flex items-center gap-1.5 text-xs">
                          <Lock className="h-3.5 w-3.5" /> Clave de autorización
                        </Label>
                        <Input
                          type="password"
                          value={authToken}
                          onChange={(e) => setAuthToken(e.target.value)}
                          placeholder="Tu clave de borrado"
                          autoFocus
                          disabled={authorizing}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              authorizeRepSignature();
                            }
                          }}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={authorizeRepSignature}
                        disabled={authorizing || !authToken}
                      >
                        {authorizing && <Loader2 className="h-4 w-4 animate-spin" />}
                        Autorizar
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-destructive">
                    Solo el Director de Recursos Humanos o el Administrador del sistema pueden cargar la firma del representante legal.
                  </p>
                )}
              </div>
            ) : (
              <>
                <Input
                  placeholder="Nombre de quien firma"
                  value={repName}
                  onChange={(e) => setRepName(e.target.value)}
                />
                {companyProfile?.legal_rep_signature_url && (
                  <Button type="button" size="sm" variant="outline" onClick={useRegisteredSignature}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Usar firma registrada en "Mi empresa"
                  </Button>
                )}
                {repSignature && repSignature === companyProfile?.legal_rep_signature_url ? (
                  <img src={repSignature} alt="Firma representante legal" className="h-24 rounded-md border border-border bg-white object-contain p-2" />
                ) : (
                  <SignaturePad onChange={setRepSignature} height={120} />
                )}
                {requireRepAuth && repAuthorized && (
                  <p className="text-xs text-muted-foreground">Firma del representante legal autorizada. Puedes usar la registrada o dibujar una nueva.</p>
                )}
              </>
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label>Firma de {counterpartLabel.toLowerCase()}</Label>
            <Input
              placeholder="Nombre de quien firma"
              value={counterpartName}
              onChange={(e) => setCounterpartName(e.target.value)}
            />
            <SignaturePad onChange={setCounterpartSignature} height={120} />
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Foto de {counterpartLabel.toLowerCase()} (opcional)</Label>
              {counterpartPhotoPreview ? (
                <div className="relative w-fit">
                  <img
                    src={counterpartPhotoPreview}
                    alt={`Foto de ${counterpartLabel.toLowerCase()}`}
                    className="h-28 rounded-lg border border-border object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCounterpartPhotoFile(null);
                      setCounterpartPhotoPreview(null);
                    }}
                    className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground hover:bg-accent">
                    <Camera className="h-4 w-4" />
                    Subir foto
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleCounterpartPhotoChange}
                    />
                  </label>
                  <CameraCaptureButton onCapture={setCounterpartPhoto} />
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar firmas
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
