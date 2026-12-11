import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Landmark, Save, ShieldAlert, KeyRound, FileCertificate } from "lucide-react";
import { DIAN_AMBIENTES, type DianConfig } from "@/lib/types";

const DianConfigPage = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<DianConfig | null>(null);
  const [form, setForm] = useState({
    software_name: "",
    software_id: "",
    test_set_id: "",
    ambiente: 2,
    ws_url_hab: "",
    ws_url_prod: "",
    qr_url_hab: "",
    qr_url_prod: "",
    reception_email: "",
    simulation_mode: true,
    cert_expires_at: "",
  });

  const fetchConfig = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("dian_config").select("*").maybeSingle();
    if (error) {
      toast.error("No se pudo cargar la configuración DIAN", { description: error.message });
    }
    setConfig(data);
    if (data) {
      setForm({
        software_name: data.software_name ?? "",
        software_id: data.software_id ?? "",
        test_set_id: data.test_set_id ?? "",
        ambiente: data.ambiente,
        ws_url_hab: data.ws_url_hab,
        ws_url_prod: data.ws_url_prod,
        qr_url_hab: data.qr_url_hab,
        qr_url_prod: data.qr_url_prod,
        reception_email: data.reception_email ?? "",
        simulation_mode: data.simulation_mode,
        cert_expires_at: data.cert_expires_at ?? "",
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    const payload = {
      software_name: form.software_name || null,
      software_id: form.software_id || null,
      test_set_id: form.test_set_id || null,
      ambiente: form.ambiente,
      ws_url_hab: form.ws_url_hab,
      ws_url_prod: form.ws_url_prod,
      qr_url_hab: form.qr_url_hab,
      qr_url_prod: form.qr_url_prod,
      reception_email: form.reception_email || null,
      simulation_mode: form.simulation_mode,
      cert_expires_at: form.cert_expires_at || null,
    };
    const { data, error } = config
      ? await supabase.from("dian_config").update(payload).eq("id", config.id).select().single()
      : await supabase.from("dian_config").insert(payload).select().single();
    setSaving(false);
    if (error || !data) {
      toast.error("No se pudo guardar", { description: error?.message });
      return;
    }
    setConfig(data);
    toast.success("Configuración DIAN guardada");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  const certConfigured = !!config?.cert_secret_name;
  const pinConfigured = !!config?.pin_secret_name;
  const claveConfigured = !!config?.clave_tecnica_secret_name;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
          <Landmark className="h-6 w-6" />
          Configuración DIAN – Software propio
        </h1>
        <p className="text-sm text-muted-foreground">
          Datos del facturador electrónico en modalidad de software propio. Solo el Administrador puede editar.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Datos del software</CardTitle>
          <CardDescription>
            Software ID, PIN y TestSetId se obtienen en el portal de habilitación de la DIAN.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="software_name">Nombre del software</Label>
            <Input
              id="software_name"
              value={form.software_name}
              onChange={(e) => setForm({ ...form, software_name: e.target.value })}
              placeholder="Ej. Facturador Propio"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="software_id">Software ID</Label>
            <Input
              id="software_id"
              value={form.software_id}
              onChange={(e) => setForm({ ...form, software_id: e.target.value })}
              placeholder="Asignado por la DIAN"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="test_set_id">TestSetId (habilitación)</Label>
            <Input
              id="test_set_id"
              value={form.test_set_id}
              onChange={(e) => setForm({ ...form, test_set_id: e.target.value })}
              placeholder="Set de pruebas"
            />
          </div>
          <div className="space-y-2">
            <Label>Ambiente activo</Label>
            <Select
              value={String(form.ambiente)}
              onValueChange={(v) => setForm({ ...form, ambiente: Number(v) })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2">{DIAN_AMBIENTES[2]}</SelectItem>
                <SelectItem value="1">{DIAN_AMBIENTES[1]}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="reception_email">Correo de recepción de facturas</Label>
            <Input
              id="reception_email"
              type="email"
              value={form.reception_email}
              onChange={(e) => setForm({ ...form, reception_email: e.target.value })}
              placeholder="recepcion@empresa.com"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Web services y consulta QR</CardTitle>
          <CardDescription>URLs por ambiente (editables).</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="ws_url_hab">WS Habilitación</Label>
            <Input id="ws_url_hab" value={form.ws_url_hab} onChange={(e) => setForm({ ...form, ws_url_hab: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ws_url_prod">WS Producción</Label>
            <Input id="ws_url_prod" value={form.ws_url_prod} onChange={(e) => setForm({ ...form, ws_url_prod: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qr_url_hab">QR Habilitación</Label>
            <Input id="qr_url_hab" value={form.qr_url_hab} onChange={(e) => setForm({ ...form, qr_url_hab: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qr_url_prod">QR Producción</Label>
            <Input id="qr_url_prod" value={form.qr_url_prod} onChange={(e) => setForm({ ...form, qr_url_prod: e.target.value })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Certificado digital y credenciales (secretos)</CardTitle>
          <CardDescription>
            El certificado (.p12/.pfx), el PIN del software y la clave técnica se almacenan cifrados como secretos
            del backend; nunca se guardan en texto plano ni en el código.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div className="flex items-center gap-2 text-sm">
              <FileCertificate className="h-4 w-4 text-muted-foreground" />
              <span>Certificado de firma digital</span>
              {certConfigured ? (
                <Badge variant="success">Cargado</Badge>
              ) : (
                <Badge variant="secondary">No cargado</Badge>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div className="flex items-center gap-2 text-sm">
              <KeyRound className="h-4 w-4 text-muted-foreground" />
              <span>PIN del software</span>
              {pinConfigured ? <Badge variant="success">Cargado</Badge> : <Badge variant="secondary">No cargado</Badge>}
            </div>
          </div>
          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <div className="flex items-center gap-2 text-sm">
              <KeyRound className="h-4 w-4 text-muted-foreground" />
              <span>Clave técnica</span>
              {claveConfigured ? <Badge variant="success">Cargado</Badge> : <Badge variant="secondary">No cargado</Badge>}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cert_expires">Fecha de vencimiento del certificado</Label>
            <Input
              id="cert_expires"
              type="date"
              value={form.cert_expires_at}
              onChange={(e) => setForm({ ...form, cert_expires_at: e.target.value })}
            />
          </div>
          <p className="flex items-start gap-2 rounded-md bg-warning/10 p-3 text-xs text-warning">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            Los secretos se cargan al pasar a la habilitación. Mientras el modo simulado esté activo, el motor
            genera el XML y el CUFE y simula la respuesta de la DIAN sin transmitir.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Modo de operación</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="simulation_mode">Modo simulado</Label>
            <p className="text-xs text-muted-foreground">
              Simula las respuestas de la DIAN para desarrollo. Desactívalo al pasar a producción.
            </p>
          </div>
          <Switch
            id="simulation_mode"
            checked={form.simulation_mode}
            onCheckedChange={(v) => setForm({ ...form, simulation_mode: v })}
          />
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar configuración
        </Button>
      </div>
    </div>
  );
};

export default DianConfigPage;
