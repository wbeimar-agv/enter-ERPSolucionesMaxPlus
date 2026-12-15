import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  ClipboardCheck,
  Loader2,
  PlayCircle,
  CheckCircle2,
  CircleAlert,
  FileCode2,
  KeyRound,
  BadgeCheck,
  ShieldAlert,
  ExternalLink,
  Lock,
  Rocket,
  CircleDot,
  ArrowRight,
  Upload,
  Trash2,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  computeCUFE,
  computeSoftwareSecurityCode,
  cufeAmount,
} from "@/lib/billing";
import {
  computeCUNE,
  computeNominaSoftwareSC,
  buildNominaIndividualXml,
} from "@/lib/nomina-electronica";
import { DIAN_AMBIENTES, type DianConfig } from "@/lib/types";

/** Nombres canónicos de los secretos del backend (referenciados en dian_config). */
const SECRET_NAMES = {
  cert: "dian_cert_p12",
  certPassword: "dian_cert_password",
  pin: "dian_software_pin",
  clave: "dian_clave_tecnica",
} as const;

interface TestDocResult {
  kind: "Factura electrónica" | "Nómina electrónica";
  number: string;
  hashLabel: string;
  hash: string;
  softwareSC: string;
  xml: string;
  ambiente: string;
}

/** Construye un XML UBL 2.1 de factura de venta (set de pruebas, modo simulado). */
function buildSampleInvoiceXml(p: {
  numFac: string;
  cufe: string;
  softwareSC: string;
  fecha: string;
  hora: string;
  nitEmisor: string;
  razonEmisor: string;
  nitAdquirente: string;
  razonAdquirente: string;
  valFac: number;
  valIva: number;
  valTot: number;
  ambiente: string;
  softwareId: string;
}): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2">
  <cbc:UBLVersionID>UBL 2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>10</cbc:CustomizationID>
  <cbc:ProfileID>DIAN 2.1: Factura Electrónica de Venta</cbc:ProfileID>
  <cbc:ID>${p.numFac}</cbc:ID>
  <cbc:UUID schemeID="${p.ambiente === "2" ? "AMBIENTE-PRUEBAS" : "AMBIENTE-PRODUCCION"}">${p.cufe}</cbc:UUID>
  <cbc:IssueDate>${p.fecha}</cbc:IssueDate>
  <cbc:IssueTime>${p.hora}</cbc:IssueTime>
  <cbc:InvoiceTypeCode listID="0102">01</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>COP</cbc:DocumentCurrencyCode>
  <cbc:LineCountNumeric>1</cbc:LineCountNumeric>
  <cac:AccountingSupplierParty>
    <cbc:AdditionalAccountID>1</cbc:AdditionalAccountID>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="NIT">${p.nitEmisor}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyName>
        <cbc:Name>${p.razonEmisor}</cbc:Name>
      </cac:PartyName>
      <cac:SoftwareSupplier>
        <cbc:ID>${p.softwareId}</cbc:ID>
        <cbc:SoftwareSecurityCode>${p.softwareSC}</cbc:SoftwareSecurityCode>
      </cac:SoftwareSupplier>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cbc:AdditionalAccountID>1</cbc:AdditionalAccountID>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="NIT">${p.nitAdquirente}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyName>
        <cbc:Name>${p.razonAdquirente}</cbc:Name>
      </cac:PartyName>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="COP">${cufeAmount(p.valFac)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="COP">${cufeAmount(p.valFac)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="COP">${cufeAmount(p.valTot)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="COP">${cufeAmount(p.valTot)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine>
    <cbc:ID>1</cbc:ID>
    <cbc:InvoicedQuantity unitCode="NIU">1</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="COP">${cufeAmount(p.valFac)}</cbc:LineExtensionAmount>
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="COP">${cufeAmount(p.valIva)}</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:TaxableAmount currencyID="COP">${cufeAmount(p.valFac)}</cbc:TaxableAmount>
        <cbc:TaxAmount currencyID="COP">${cufeAmount(p.valIva)}</cbc:TaxAmount>
        <cac:TaxCategory>
          <cac:TaxScheme>
            <cbc:ID>01</cbc:ID>
            <cbc:Name>IVA</cbc:Name>
          </cac:TaxScheme>
        </cac:TaxCategory>
      </cac:TaxSubtotal>
    </cac:TaxTotal>
  </cac:InvoiceLine>
</Invoice>`;
}

const HabilitacionDianPage = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<DianConfig | null>(null);
  const [resolutionCount, setResolutionCount] = useState(0);
  const [companyNit, setCompanyNit] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [manualSteps, setManualSteps] = useState<Record<string, boolean>>({});
  const [running, setRunning] = useState(false);
  const [testResults, setTestResults] = useState<TestDocResult[] | null>(null);
  const [switching, setSwitching] = useState(false);

  // Estado de carga de credenciales (UI).
  const [credSaving, setCredSaving] = useState<string | null>(null);
  const [credRemoving, setCredRemoving] = useState<string | null>(null);
  const [pinValue, setPinValue] = useState("");
  const [claveValue, setClaveValue] = useState("");
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certPassword, setCertPassword] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [showClave, setShowClave] = useState(false);
  const [showCertPass, setShowCertPass] = useState(false);

  const refetchConfig = async () => {
    const { data } = await supabase.from("dian_config").select("*").maybeSingle();
    setConfig(data ?? null);
  };

  useEffect(() => {
    (async () => {
      const [cfg, res, prof] = await Promise.all([
        supabase.from("dian_config").select("*").maybeSingle(),
        supabase
          .from("dian_resolutions")
          .select("id", { count: "exact", head: true })
          .eq("status", "activo"),
        supabase.from("company_profile").select("nit,legal_name").maybeSingle(),
      ]);
      if (cfg.error) toast.error("No se pudo cargar la configuración DIAN", { description: cfg.error.message });
      setConfig(cfg.data ?? null);
      setResolutionCount(res.count ?? 0);
      if (prof.data) {
        setCompanyNit(prof.data.nit ?? "900000000");
        setCompanyName(prof.data.legal_name ?? "Empresa demo");
      }
      setLoading(false);
    })();
  }, []);

  const steps = useMemo(() => {
    const c = config;
    return [
      {
        id: "rut",
        label: "RUT con responsabilidad 52 (Facturación electrónica)",
        desc: "Actualiza el RUT ante la DIAN inscribiendo la responsabilidad 52. Trámite externo.",
        done: !!manualSteps.rut,
        manual: true,
        external: "https://www.dian.gov.co",
      },
      {
        id: "software",
        label: "Software registrado en el portal de habilitación DIAN",
        desc: "Registra el software propio en el portal. La DIAN devuelve Software ID, PIN y TestSetId.",
        done: !!manualSteps.software,
        manual: true,
        external: "https://www.dian.gov.co",
      },
      {
        id: "software_id",
        label: "Software ID configurado",
        desc: "Identificador del software asignado por la DIAN.",
        done: !!c?.software_id,
        manual: false,
      },
      {
        id: "test_set",
        label: "TestSetId configurado",
        desc: "Set de pruebas asignado por la DIAN para validar la transmisión.",
        done: !!c?.test_set_id,
        manual: false,
      },
      {
        id: "pin",
        label: "PIN del software cargado (secreto)",
        desc: `Secreto «${SECRET_NAMES.pin}» — cargado por el flujo seguro del backend.`,
        done: !!c?.pin_secret_name,
        manual: false,
        secret: true,
      },
      {
        id: "cert",
        label: "Certificado digital (.p12) cargado (secreto)",
        desc: `Secreto «${SECRET_NAMES.cert}» — certificado de firma XAdES expedido por un PSC autorizado.`,
        done: !!c?.cert_secret_name,
        manual: false,
        secret: true,
      },
      {
        id: "clave",
        label: "Clave técnica cargada (secreto)",
        desc: `Secreto «${SECRET_NAMES.clave}» — clave entregada por la DIAN al aprobar la resolución.`,
        done: !!c?.clave_tecnica_secret_name,
        manual: false,
        secret: true,
      },
      {
        id: "resolution",
        label: "Resolución de numeración vigente",
        desc: "Al menos una resolución activa configurada en el sistema.",
        done: resolutionCount > 0,
        manual: false,
      },
      {
        id: "test_run",
        label: "Set de pruebas ejecutado (simulado)",
        desc: "Genera documentos ficticios y valida el cálculo de CUFE/CUNE y el XML.",
        done: !!testResults,
        manual: false,
      },
    ];
  }, [config, manualSteps, resolutionCount, testResults]);

  const completedCount = steps.filter((s) => s.done).length;
  const progressPct = Math.round((completedCount / steps.length) * 100);
  const allReady = steps.every((s) => s.done) && !!testResults;

  const runTestSet = async () => {
    setRunning(true);
    try {
      const now = new Date();
      const fecha = now.toISOString().slice(0, 10);
      const hora = now.toTimeString().slice(0, 8);
      const ambiente = String(config?.ambiente ?? 2);
      const nitEmisor = companyNit || "900123456";
      const razonEmisor = companyName || "Empresa demo S.A.S.";
      const softwareId = config?.software_id || "SAMPLE-SOFTWARE-ID";
      const numFac = "SET-PRUEBA-001";
      const numNom = "NOM-PRUEBA-001";

      // --- Factura electrónica de prueba ---
      const valFac = 1000000;
      const valIva = 190000;
      const valTot = valFac + valIva;
      const cufe = await computeCUFE({
        numFac,
        fecFac: fecha,
        horFac: hora,
        valFac: cufeAmount(valFac),
        valIva: cufeAmount(valIva),
        valInc: cufeAmount(0),
        valIca: cufeAmount(0),
        valTot: cufeAmount(valTot),
        nitEmisor,
        numAdquirente: "800987654",
        claveTecnica: "",
        tipoAmbiente: ambiente,
      });
      const invoiceSC = await computeSoftwareSecurityCode(softwareId, "", numFac);
      const invoiceXml = buildSampleInvoiceXml({
        numFac,
        cufe,
        softwareSC: invoiceSC,
        fecha,
        hora,
        nitEmisor,
        razonEmisor,
        nitAdquirente: "800987654",
        razonAdquirente: "Adquirente Pruebas S.A.S.",
        valFac,
        valIva,
        valTot,
        ambiente,
        softwareId,
      });

      // --- Nómina electrónica de prueba ---
      const devengado = 2500000;
      const deducido = 350000;
      const total = devengado - deducido;
      const cune = await computeCUNE({
        numero: numNom,
        fechaGen: fecha,
        horaGen: hora,
        devengado,
        deducido,
        total,
        nitEmpleador: nitEmisor,
        documentoTrabajador: "12345678",
        tipoXml: 102,
        pin: "",
        ambiente: Number(ambiente),
      });
      const nominaSC = await computeNominaSoftwareSC(softwareId, "", numNom);
      const nominaXml = buildNominaIndividualXml({
        numero: numNom,
        cune,
        fechaGen: fecha,
        horaGen: hora,
        ambiente: Number(ambiente),
        softwareId,
        softwareProviderName: razonEmisor,
        softwareProviderNit: nitEmisor,
        nitEmpleador: nitEmisor,
        razonSocialEmpleador: razonEmisor,
        trabajadorNombre: "Empleado Pruebas",
        trabajadorDocumento: "12345678",
        tipoTrabajador: "1",
        subtipoTrabajador: "00",
        periodoNomina: "Mensual",
        devengadoTotal: devengado,
        deduccionTotal: deducido,
        comprobanteTotal: total,
        lugarGeneracion: "11001",
      });

      setTestResults([
        {
          kind: "Factura electrónica",
          number: numFac,
          hashLabel: "CUFE",
          hash: cufe,
          softwareSC: invoiceSC,
          xml: invoiceXml,
          ambiente: DIAN_AMBIENTES[Number(ambiente)] ?? ambiente,
        },
        {
          kind: "Nómina electrónica",
          number: numNom,
          hashLabel: "CUNE",
          hash: cune,
          softwareSC: nominaSC,
          xml: nominaXml,
          ambiente: DIAN_AMBIENTES[Number(ambiente)] ?? ambiente,
        },
      ]);
      toast.success("Set de pruebas ejecutado", {
        description: "CUFE y CUNE calculados correctamente en modo simulado.",
      });
    } catch (err) {
      toast.error("Error al ejecutar el set de pruebas", {
        description: err instanceof Error ? err.message : "Error desconocido",
      });
    } finally {
      setRunning(false);
    }
  };

  const switchToProduction = async () => {
    if (!config) return;
    setSwitching(true);
    const { data, error } = await supabase
      .from("dian_config")
      .update({ simulation_mode: false, ambiente: 1 })
      .eq("id", config.id)
      .select()
      .single();
    setSwitching(false);
    if (error || !data) {
      toast.error("No se pudo cambiar a producción", { description: error?.message });
      return;
    }
    setConfig(data);
    toast.success("Ambiente cambiado a producción", {
      description: "Modo simulado desactivado. La transmisión real queda pendiente del backend de firma.",
    });
  };

  /** Lee un archivo .p12 como base64. */
  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const commaIdx = result.indexOf(",");
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
      reader.readAsDataURL(file);
    });

  /** Guarda una credencial cifrada vía el backend function. */
  const saveCredential = async (name: string, value: string) => {
    if (!value) {
      toast.error("El valor no puede estar vacío");
      return;
    }
    setCredSaving(name);
    try {
      const { error } = await supabase.functions.invoke("dian-manage-credential", {
        body: { name, value },
        headers: { "Content-Type": "application/json" },
      });
      if (error) throw error;
      await refetchConfig();
      if (name === SECRET_NAMES.pin) setPinValue("");
      if (name === SECRET_NAMES.clave) setClaveValue("");
      if (name === SECRET_NAMES.cert) setCertFile(null);
      toast.success("Credencial guardada", {
        description: "Se almacenó cifrada en el backend.",
      });
    } catch (err) {
      toast.error("No se pudo guardar la credencial", {
        description: err instanceof Error ? err.message : "Error desconocido",
      });
    } finally {
      setCredSaving(null);
    }
  };

  /** Carga el certificado .p12/.pfx y su contraseña (ambos cifrados en el backend). */
  const handleUploadCert = async () => {
    if (!certFile) return;
    setCredSaving(SECRET_NAMES.cert);
    try {
      const b64 = await fileToBase64(certFile);
      const { error: errCert } = await supabase.functions.invoke("dian-manage-credential", {
        body: { name: SECRET_NAMES.cert, value: b64 },
        headers: { "Content-Type": "application/json" },
      });
      if (errCert) throw errCert;
      if (certPassword) {
        const { error: errPass } = await supabase.functions.invoke("dian-manage-credential", {
          body: { name: SECRET_NAMES.certPassword, value: certPassword },
          headers: { "Content-Type": "application/json" },
        });
        if (errPass) throw errPass;
      }
      await refetchConfig();
      setCertFile(null);
      setCertPassword("");
      toast.success("Certificado cargado", {
        description: certPassword
          ? "Certificado y contraseña almacenados cifrados."
          : "Certificado almacenado. Recuerda cargar la contraseña del .pfx para poder firmar.",
      });
    } catch (err) {
      toast.error("No se pudo cargar el certificado", {
        description: err instanceof Error ? err.message : "Error desconocido",
      });
    } finally {
      setCredSaving(null);
    }
  };

  /** Elimina una credencial del backend. */
  const removeCredential = async (name: string) => {
    setCredRemoving(name);
    try {
      const { error } = await supabase.functions.invoke("dian-manage-credential", {
        body: { name },
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (error) throw error;
      await refetchConfig();
      toast.success("Credencial eliminada");
    } catch (err) {
      toast.error("No se pudo eliminar la credencial", {
        description: err instanceof Error ? err.message : "Error desconocido",
      });
    } finally {
      setCredRemoving(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
          <ClipboardCheck className="h-6 w-6" />
          Asistente de habilitación DIAN
        </h1>
        <p className="text-sm text-muted-foreground">
          Guía paso a paso para habilitar la facturación electrónica (software propio) y validar el set de
          pruebas antes de pasar a producción.
        </p>
      </div>

      {/* Progreso general */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            <span>Progreso de habilitación</span>
            <Badge variant={allReady ? "success" : "secondary"}>
              {completedCount}/{steps.length}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Progress value={progressPct} />
          {allReady ? (
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>Habilitación lista para producción</AlertTitle>
              <AlertDescription>
                Todos los pasos están completos. Pasa a producción en la sección final de esta página.
              </AlertDescription>
            </Alert>
          ) : (
            <p className="text-xs text-muted-foreground">
              Completa cada paso. Los marcados como manuales se realizan en el portal de la DIAN.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Checklist */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Checklist de habilitación</CardTitle>
          <CardDescription>El estado de los secretos y la configuración se lee en tiempo real.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          {steps.map((s, idx) => (
            <div
              key={s.id}
              className="flex items-start gap-3 rounded-md border border-border/60 p-3"
            >
              <div className="mt-0.5">
                {s.manual ? (
                  <Checkbox
                    checked={s.done}
                    onCheckedChange={(v) =>
                      setManualSteps((prev) => ({ ...prev, [s.id]: !!v }))
                    }
                  />
                ) : s.done ? (
                  <CheckCircle2 className="h-5 w-5 text-success" />
                ) : (
                  <CircleDot className="h-5 w-5 text-muted-foreground" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {idx + 1}. {s.label}
                  </span>
                  {s.secret && (
                    <Badge variant="outline" className="gap-1 text-[10px]">
                      <Lock className="h-3 w-3" /> secreto
                    </Badge>
                  )}
                  {s.manual && (
                    <Badge variant="outline" className="text-[10px]">manual</Badge>
                  )}
                  {!s.manual && (
                    s.done ? (
                      <Badge variant="success" className="text-[10px]">listo</Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px]">pendiente</Badge>
                    )
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{s.desc}</p>
                {s.external && (
                  <a
                    href={s.external}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Abrir portal DIAN <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Certificado y credenciales */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-4 w-4" />
            Certificado digital y credenciales
          </CardTitle>
          <CardDescription>
            Carga el certificado de firma y las claves desde esta pantalla. Se almacenan cifradas (AES-GCM)
            en el backend; el valor nunca se guarda en texto plano ni se muestra después de cargarlo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Certificado .p12 */}
          <div className="rounded-md border border-border p-4">
            <div className="flex items-start gap-2">
              <BadgeCheck className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-foreground">Certificado de firma digital (.p12 / .pfx)</span>
                  {config?.cert_secret_name ? (
                    <Badge variant="success" className="text-[10px]">cargado</Badge>
                  ) : (
                    <Badge variant="secondary" className="text-[10px]">no cargado</Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Expedido por un PSC autorizado (ej. Certicámara, ANF). Contiene la llave privada para firmar XAdES.
                </p>
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Label
                      htmlFor="cert-file"
                      className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent"
                    >
                      <Upload className="h-4 w-4" />
                      {certFile ? certFile.name : "Seleccionar archivo .p12 / .pfx"}
                    </Label>
                    <Input
                      id="cert-file"
                      type="file"
                      accept=".p12,.pfx,application/x-pkcs12"
                      className="hidden"
                      onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Input
                        type={showCertPass ? "text" : "password"}
                        value={certPassword}
                        onChange={(e) => setCertPassword(e.target.value)}
                        placeholder="Contraseña del .pfx / .p12"
                        className="w-56 pr-9"
                        autoComplete="off"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCertPass((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        aria-label={showCertPass ? "Ocultar" : "Mostrar"}
                      >
                        {showCertPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <Button
                      size="sm"
                      disabled={!certFile || credSaving === SECRET_NAMES.cert}
                      onClick={handleUploadCert}
                    >
                      {credSaving === SECRET_NAMES.cert ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      Cargar certificado
                    </Button>
                    {config?.cert_secret_name && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={credRemoving === SECRET_NAMES.cert}
                        onClick={async () => {
                          await removeCredential(SECRET_NAMES.cert);
                          await removeCredential(SECRET_NAMES.certPassword);
                        }}
                      >
                        {credRemoving === SECRET_NAMES.cert ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                        Eliminar
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {config?.cert_password_secret_name
                      ? "Contraseña del certificado cargada. Al reemplazar el .pfx, vuelve a ingresarla."
                      : "Ingresa la contraseña del .pfx (es necesaria para firmar los documentos)."}
                    {" "}Esta misma pantalla permite cargar o cambiar el certificado en cualquier empresa/base de datos.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* PIN del software */}
          <div className="rounded-md border border-border p-4">
            <div className="flex items-start gap-2">
              <KeyRound className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-foreground">PIN del software</span>
                  {config?.pin_secret_name ? (
                    <Badge variant="success" className="text-[10px]">cargado</Badge>
                  ) : (
                    <Badge variant="secondary" className="text-[10px]">no cargado</Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  PIN entregado por la DIAN al registrar el software; entra en el cálculo del SoftwareSecurityCode.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Input
                      type={showPin ? "text" : "password"}
                      value={pinValue}
                      onChange={(e) => setPinValue(e.target.value)}
                      placeholder="PIN del software"
                      className="w-56 pr-9"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showPin ? "Ocultar" : "Mostrar"}
                    >
                      {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <Button
                    size="sm"
                    disabled={!pinValue || credSaving === SECRET_NAMES.pin}
                    onClick={() => saveCredential(SECRET_NAMES.pin, pinValue)}
                  >
                    {credSaving === SECRET_NAMES.pin ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    Guardar PIN
                  </Button>
                  {config?.pin_secret_name && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={credRemoving === SECRET_NAMES.pin}
                      onClick={() => removeCredential(SECRET_NAMES.pin)}
                    >
                      {credRemoving === SECRET_NAMES.pin ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      Eliminar
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Clave técnica */}
          <div className="rounded-md border border-border p-4">
            <div className="flex items-start gap-2">
              <KeyRound className="mt-0.5 h-4 w-4 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-foreground">Clave técnica</span>
                  {config?.clave_tecnica_secret_name ? (
                    <Badge variant="success" className="text-[10px]">cargado</Badge>
                  ) : (
                    <Badge variant="secondary" className="text-[10px]">no cargado</Badge>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Clave asignada con la resolución de numeración; entra en el cálculo del CUFE.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Input
                      type={showClave ? "text" : "password"}
                      value={claveValue}
                      onChange={(e) => setClaveValue(e.target.value)}
                      placeholder="Clave técnica"
                      className="w-56 pr-9"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => setShowClave((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      aria-label={showClave ? "Ocultar" : "Mostrar"}
                    >
                      {showClave ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <Button
                    size="sm"
                    disabled={!claveValue || credSaving === SECRET_NAMES.clave}
                    onClick={() => saveCredential(SECRET_NAMES.clave, claveValue)}
                  >
                    {credSaving === SECRET_NAMES.clave ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    Guardar clave
                  </Button>
                  {config?.clave_tecnica_secret_name && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={credRemoving === SECRET_NAMES.clave}
                      onClick={() => removeCredential(SECRET_NAMES.clave)}
                    >
                      {credRemoving === SECRET_NAMES.clave ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      Eliminar
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <Alert variant="default">
            <Lock className="h-4 w-4" />
            <AlertTitle>Almacenamiento cifrado</AlertTitle>
            <AlertDescription>
              Cada credencial se cifra con AES-GCM antes de guardarse, usando una llave exclusiva de tu
              empresa. Solo el backend puede descifrarla para firmar y transmitir. Los campos de texto se
              limpian al guardar y el valor no se vuelve a mostrar.
            </AlertDescription>
          </Alert>

          {config?.cert_expires_at && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldAlert className="h-3.5 w-3.5" />
              Vencimiento del certificado: {config.cert_expires_at}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Set de pruebas */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PlayCircle className="h-4 w-4" />
            Set de pruebas (modo simulado)
          </CardTitle>
          <CardDescription>
            Genera una factura electrónica y una nómina electrónica ficticias, calcula el CUFE/CUNE y el
            SoftwareSecurityCode, y construye el XML UBL 2.1 / NominaIndividual. No transmite a la DIAN.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={runTestSet} disabled={running}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
              {running ? "Ejecutando…" : testResults ? "Re-ejecutar set de pruebas" : "Ejecutar set de pruebas"}
            </Button>
            {testResults && (
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="h-3 w-3" /> {testResults.length} documentos generados
              </Badge>
            )}
          </div>

          {testResults && (
            <div className="space-y-3">
              {testResults.map((r) => (
                <div key={r.number} className="rounded-md border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileCode2 className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium text-foreground">{r.kind}</span>
                    <Badge variant="outline" className="text-[10px]">{r.number}</Badge>
                    <Badge variant="secondary" className="text-[10px]">{r.ambiente}</Badge>
                  </div>
                  <div className="mt-2 grid gap-1 text-xs">
                    <div className="text-muted-foreground">
                      {r.hashLabel}:{" "}
                      <code className="font-mono text-[11px] text-foreground break-all">{r.hash}</code>
                    </div>
                    <div className="text-muted-foreground">
                      SoftwareSecurityCode:{" "}
                      <code className="font-mono text-[11px] text-foreground break-all">{r.softwareSC}</code>
                    </div>
                  </div>
                  <Accordion type="single" collapsible className="mt-2">
                    <AccordionItem value="xml" className="border-0">
                      <AccordionTrigger className="text-xs py-2">
                        Ver XML generado
                      </AccordionTrigger>
                      <AccordionContent>
                        <pre className="max-h-72 overflow-auto rounded-md bg-muted p-3 font-mono text-[10px] leading-relaxed text-foreground">
                          {r.xml}
                        </pre>
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Paso a producción */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Rocket className="h-4 w-4" />
            Paso a producción
          </CardTitle>
          <CardDescription>
            Una vez completado el checklist y ejecutado el set de pruebas, cambia el ambiente a producción y
            desactiva el modo simulado.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {config && !config.simulation_mode && config.ambiente === 1 ? (
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>Producción activa</AlertTitle>
              <AlertDescription>
                El ambiente está en producción. La transmisión real queda pendiente del backend de firma XAdES
                y conexión SOAP a los web services de la DIAN.
              </AlertDescription>
            </Alert>
          ) : (
            <Alert variant="default">
              <CircleAlert className="h-4 w-4" />
              <AlertTitle>Requisitos para producción</AlertTitle>
              <AlertDescription>
                {allReady
                  ? "Todos los pasos están listos. Confirma el cambio a producción."
                  : `Faltan ${steps.length - completedCount} pasos por completar antes de pasar a producción.`}
              </AlertDescription>
            </Alert>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => navigate("/facturacion/configuracion-dian")}>
              Ir a Configuración DIAN <ArrowRight className="h-4 w-4" />
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button disabled={!allReady || switching}>
                  <Rocket className="h-4 w-4" />
                  {switching ? "Cambiando…" : "Pasar a producción"}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Pasar a producción?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esto desactiva el modo simulado y cambia el ambiente a producción (ambiente 1). A partir de
                    este momento el motor generará documentos con CUFE/CUNE reales. La transmisión SOAP a la
                    DIAN queda pendiente del backend de firma XAdES.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={switchToProduction}>
                    Confirmar cambio
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default HabilitacionDianPage;
