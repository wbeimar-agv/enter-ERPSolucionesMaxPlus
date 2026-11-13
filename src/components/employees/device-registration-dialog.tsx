import { useEffect, useState } from "react";
import { toast } from "sonner";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Smartphone, Copy } from "lucide-react";
import type { Employee } from "@/lib/types";

async function sha256hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface DeviceRegistrationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
}

/**
 * El supervisor genera un enlace de un solo uso (30 min) para que el empleado
 * registre su celular. Muestra un QR y el enlace para abrir en el celular del empleado.
 */
export function DeviceRegistrationDialog({ open, onOpenChange, employee }: DeviceRegistrationDialogProps) {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !employee) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      setQrUrl(null);
      setQrDataUrl(null);
      try {
        const regToken = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
        const hash = await sha256hex(regToken);
        const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();
        const { error: insErr } = await supabase.from("employee_devices").insert({
          employee_id: employee.id,
          registered_by: profile?.id ?? null,
          registration_token_hash: hash,
          registration_expires_at: expires,
          active: false,
        });
        if (insErr) throw insErr;
        if (cancelled) return;
        const url = `${window.location.origin}/registrar-celular/${regToken}`;
        setQrUrl(url);
        const dataUrl = await QRCode.toDataURL(url, { width: 480, margin: 1 });
        if (!cancelled) setQrDataUrl(dataUrl);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : (typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e)));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, employee, profile?.id]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-primary" />
            Registrar celular
          </DialogTitle>
          <DialogDescription>
            {employee ? `Pídele a ${employee.full_name} que escanee este código con su celular.` : ""}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        )}

        {error && (
          <p className="py-6 text-center text-sm text-destructive">
            No se pudo generar el enlace. {error}
          </p>
        )}

        {qrDataUrl && (
          <div className="space-y-3">
            <div className="flex justify-center">
              <img src={qrDataUrl} alt="QR de registro" className="h-56 w-56 rounded-md border border-border" />
            </div>
            <p className="text-center text-xs text-muted-foreground">
              El enlace expira en 30 minutos. Al escanearlo, el empleado escucha la autorización
              de tratamiento de datos, toca "Acepto", toma una foto de referencia y queda listo para marcar.
            </p>
            {qrUrl && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  navigator.clipboard.writeText(qrUrl);
                  toast.success("Enlace copiado");
                }}
              >
                <Copy className="h-4 w-4" />
                Copiar enlace
              </Button>
            )}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
      </Dialog>
  );
}
