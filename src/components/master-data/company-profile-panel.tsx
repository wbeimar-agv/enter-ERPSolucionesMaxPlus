import { useEffect, useState } from "react";
import { toast } from "sonner";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  CAN_MANAGE_COMPANY_PROFILE,
  type CompanyBankAccount,
  type CompanyProfile,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { usePaymentFormats } from "@/hooks/use-payment-formats";
import { Loader2, Upload, Plus, Trash2, QrCode, Building2, ImageIcon, Pencil, FileText } from "lucide-react";

const NONE = "none";

/** Storage object keys must be ASCII-safe: strip accents/diacritics and any other unsafe chars. */
function sanitizeStorageKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function uploadAsset(file: File, prefix: string): Promise<string | null> {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${sanitizeStorageKey(prefix)}-${Date.now()}.${ext || "png"}`;
  const { error } = await supabase.storage.from("company-assets").upload(path, file, { upsert: true });
  if (error) {
    toast.error("No se pudo subir el archivo", { description: error.message });
    return null;
  }
  const { data } = supabase.storage.from("company-assets").getPublicUrl(path);
  return data.publicUrl;
}

function ImageUploadField({
  label,
  value,
  onUploaded,
  canManage,
}: {
  label: string;
  value: string | null | undefined;
  onUploaded: (url: string) => void;
  canManage: boolean;
}) {
  const [uploading, setUploading] = useState(false);

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const url = await uploadAsset(file, label);
    setUploading(false);
    if (url) onUploaded(url);
  };

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        {value ? (
          <img src={value} alt={label} className="h-16 w-16 rounded-md border border-border object-contain bg-white" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">
            <ImageIcon className="h-5 w-5" />
          </div>
        )}
        {canManage && (
          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm hover:bg-accent">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            Subir imagen
            <input type="file" accept="image/*" className="hidden" onChange={handleChange} />
          </label>
        )}
      </div>
    </div>
  );
}

function PdfUploadField({
  label,
  value,
  onUploaded,
  onClear,
  canManage,
}: {
  label: string;
  value: string;
  onUploaded: (url: string) => void;
  onClear: () => void;
  canManage: boolean;
}) {
  const [uploading, setUploading] = useState(false);

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast.error("Solo se permiten archivos PDF");
      return;
    }
    setUploading(true);
    const url = await uploadAsset(file, label);
    setUploading(false);
    if (url) onUploaded(url);
  };

  return (
    <div className="space-y-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-2">
        {value ? (
          <>
            <a
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm hover:bg-accent"
            >
              <FileText className="h-4 w-4 text-primary" />
              Ver PDF
            </a>
            {canManage && (
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={onClear}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </>
        ) : (
          <div className="flex h-10 w-full items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">
            <FileText className="h-4 w-4" />
          </div>
        )}
      </div>
      {canManage && (
        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-xs hover:bg-accent">
          {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
          Subir PDF
          <input type="file" accept="application/pdf" className="hidden" onChange={handleChange} />
        </label>
      )}
    </div>
  );
}

interface CompanyProfilePanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function CompanyProfilePanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "mi_empresa",
}: CompanyProfilePanelProps = {}) {
  const { profile } = useAuth();
  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_COMPANY_PROFILE
  );
  const { formats: paymentFormats } = usePaymentFormats();

  const [companyProfile, setCompanyProfile] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    legal_name: "",
    nit: "",
    website_url: "",
    address: "",
    email: "",
    mobile_phone: "",
    office_phone: "",
    hr_phone: "",
    admin_phone: "",
    operations_phone: "",
    legal_rep_name: "",
    logo_url: "",
    legal_rep_signature_url: "",
    company_legal_signature_url: "",
    rrhh_coordinator_signature_url: "",
    rrhh_coordinator_name: "",
    legal_coordinator_name: "",
    header_color: "#12433F",
    presentation_pdf_1_url: "",
    presentation_pdf_2_url: "",
    presentation_pdf_3_url: "",
  });

  const [accounts, setAccounts] = useState<CompanyBankAccount[]>([]);
  const [accountFormOpen, setAccountFormOpen] = useState(false);
  const [bankName, setBankName] = useState("");
  const [accountType, setAccountType] = useState("ahorros");
  const [accountNumber, setAccountNumber] = useState("");
  const [payrollAccountNumber, setPayrollAccountNumber] = useState("");
  const [qrData, setQrData] = useState("");
  const [isPayrollAccount, setIsPayrollAccount] = useState(false);
  const [isPaymentAccount, setIsPaymentAccount] = useState(false);
  const [paymentFormatCode, setPaymentFormatCode] = useState("");
  const [bankEntityId, setBankEntityId] = useState("");
  const [bankEntities, setBankEntities] = useState<{ id: string; name: string }[]>([]);
  const [editingAccount, setEditingAccount] = useState<CompanyBankAccount | null>(null);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [deleteAccountTarget, setDeleteAccountTarget] = useState<CompanyBankAccount | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    const [profileRes, accountsRes, bankRes] = await Promise.all([
      supabase.from("company_profile").select("*").maybeSingle(),
      supabase.from("company_bank_accounts").select("*").order("created_at"),
      supabase.from("bank_entities").select("id, name").eq("status", "activo").order("name"),
    ]);
    setBankEntities((bankRes.data ?? []) as { id: string; name: string }[]);
    if (profileRes.data) {
      setCompanyProfile(profileRes.data);
      setForm({
        legal_name: profileRes.data.legal_name ?? "",
        nit: profileRes.data.nit ?? "",
        website_url: profileRes.data.website_url ?? "",
        address: profileRes.data.address ?? "",
        email: profileRes.data.email ?? "",
        mobile_phone: profileRes.data.mobile_phone ?? "",
        office_phone: profileRes.data.office_phone ?? "",
        hr_phone: profileRes.data.hr_phone ?? "",
        admin_phone: profileRes.data.admin_phone ?? "",
        operations_phone: profileRes.data.operations_phone ?? "",
        legal_rep_name: profileRes.data.legal_rep_name ?? "",
        logo_url: profileRes.data.logo_url ?? "",
        legal_rep_signature_url: profileRes.data.legal_rep_signature_url ?? "",
        company_legal_signature_url: profileRes.data.company_legal_signature_url ?? "",
        rrhh_coordinator_signature_url: profileRes.data.rrhh_coordinator_signature_url ?? "",
        rrhh_coordinator_name: profileRes.data.rrhh_coordinator_name ?? "",
        legal_coordinator_name: profileRes.data.legal_coordinator_name ?? "",
        header_color: profileRes.data.header_color ?? "#12433F",
        presentation_pdf_1_url: profileRes.data.presentation_pdf_1_url ?? "",
        presentation_pdf_2_url: profileRes.data.presentation_pdf_2_url ?? "",
        presentation_pdf_3_url: profileRes.data.presentation_pdf_3_url ?? "",
      });
    }
    setAccounts(accountsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  useEffect(() => {
    accounts.forEach((acc) => {
      if (acc.qr_data && !qrPreviews[acc.id]) {
        QRCode.toDataURL(acc.qr_data, { width: 160 }).then((url) => {
          setQrPreviews((prev) => ({ ...prev, [acc.id]: url }));
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      legal_name: form.legal_name || null,
      nit: form.nit || null,
      website_url: form.website_url || null,
      address: form.address || null,
      email: form.email || null,
      mobile_phone: form.mobile_phone || null,
      office_phone: form.office_phone || null,
      hr_phone: form.hr_phone || null,
      admin_phone: form.admin_phone || null,
      operations_phone: form.operations_phone || null,
      legal_rep_name: form.legal_rep_name || null,
      logo_url: form.logo_url || null,
      legal_rep_signature_url: form.legal_rep_signature_url || null,
      company_legal_signature_url: form.company_legal_signature_url || null,
      rrhh_coordinator_signature_url: form.rrhh_coordinator_signature_url || null,
      rrhh_coordinator_name: form.rrhh_coordinator_name || null,
      legal_coordinator_name: form.legal_coordinator_name || null,
      header_color: form.header_color || null,
      presentation_pdf_1_url: form.presentation_pdf_1_url || null,
      presentation_pdf_2_url: form.presentation_pdf_2_url || null,
      presentation_pdf_3_url: form.presentation_pdf_3_url || null,
      updated_at: new Date().toISOString(),
    };

    const { error } = companyProfile
      ? await supabase.from("company_profile").update(payload).eq("id", companyProfile.id)
      : await supabase.from("company_profile").insert(payload);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la configuración", { description: error.message });
      return;
    }
    toast.success("Configuración de la empresa guardada");
    fetchAll();
  };

  const openCreateAccount = () => {
    setEditingAccount(null);
    setBankName("");
    setAccountType("ahorros");
    setAccountNumber("");
    setPayrollAccountNumber("");
    setQrData("");
    setIsPayrollAccount(false);
    setIsPaymentAccount(false);
    setPaymentFormatCode("");
    setBankEntityId("");
    setAccountFormOpen(true);
  };

  const openEditAccount = (acc: CompanyBankAccount) => {
    setEditingAccount(acc);
    setBankName(acc.bank_name ?? "");
    setAccountType(acc.account_type ?? "ahorros");
    setAccountNumber(acc.account_number ?? "");
    setPayrollAccountNumber(acc.payroll_account_number ?? "");
    setQrData(acc.qr_data ?? "");
    setIsPayrollAccount(!!acc.is_payroll_account);
    setIsPaymentAccount(!!acc.is_payment_account);
    setPaymentFormatCode(acc.payment_format_code ?? "");
    setBankEntityId(acc.bank_entity_id ?? "");
    setAccountFormOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim()) {
      toast.error("Selecciona el banco");
      return;
    }
    const payload = {
      bank_name: bankName,
      account_type: accountType,
      account_number: accountNumber,
      payroll_account_number: payrollAccountNumber || null,
      qr_data: qrData || null,
      is_payroll_account: isPayrollAccount,
      is_payment_account: isPaymentAccount,
      payment_format_code: isPaymentAccount ? paymentFormatCode || null : null,
      bank_entity_id: bankEntityId || null,
    };
    const { error } = editingAccount
      ? await supabase.from("company_bank_accounts").update(payload).eq("id", editingAccount.id)
      : await supabase.from("company_bank_accounts").insert(payload);
    if (error) {
      toast.error("No se pudo guardar la cuenta", { description: error.message });
      return;
    }
    toast.success(editingAccount ? "Cuenta bancaria actualizada" : "Cuenta bancaria agregada");
    setBankName("");
    setAccountType("ahorros");
    setAccountNumber("");
    setPayrollAccountNumber("");
    setQrData("");
    setIsPayrollAccount(false);
    setIsPaymentAccount(false);
    setPaymentFormatCode("");
    setBankEntityId("");
    setEditingAccount(null);
    setAccountFormOpen(false);
    fetchAll();
  };

  const handleDeleteAccount = async () => {
    if (!deleteAccountTarget) return;
    const { error } = await supabase.from("company_bank_accounts").delete().eq("id", deleteAccountTarget.id);
    if (error) {
      toast.error("No se pudo eliminar la cuenta", { description: error.message });
    } else {
      toast.success("Cuenta eliminada");
      fetchAll();
    }
    setDeleteAccountTarget(null);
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
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4" />
            Datos de la empresa
          </CardTitle>
          <CardDescription>
            Esta información se usa para personalizar los documentos PDF generados (contratos, recibos, reportes).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Razón social</Label>
                <Input
                  required
                  disabled={!canManage}
                  value={form.legal_name}
                  onChange={(e) => setForm((f) => ({ ...f, legal_name: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>NIT</Label>
                <Input
                  disabled={!canManage}
                  value={form.nit}
                  onChange={(e) => setForm((f) => ({ ...f, nit: e.target.value }))}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Dirección</Label>
                <Input
                  disabled={!canManage}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Sitio web</Label>
                <Input
                  disabled={!canManage}
                  placeholder="https://..."
                  value={form.website_url}
                  onChange={(e) => setForm((f) => ({ ...f, website_url: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Correo electrónico</Label>
                <Input
                  type="email"
                  disabled={!canManage}
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Celular</Label>
                <Input
                  disabled={!canManage}
                  value={form.mobile_phone}
                  onChange={(e) => setForm((f) => ({ ...f, mobile_phone: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Teléfono oficina</Label>
                <Input
                  disabled={!canManage}
                  value={form.office_phone}
                  onChange={(e) => setForm((f) => ({ ...f, office_phone: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Teléfono Recursos Humanos</Label>
                <Input
                  disabled={!canManage}
                  value={form.hr_phone}
                  onChange={(e) => setForm((f) => ({ ...f, hr_phone: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Teléfono Administrador</Label>
                <Input
                  disabled={!canManage}
                  value={form.admin_phone}
                  onChange={(e) => setForm((f) => ({ ...f, admin_phone: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Teléfono área operativa</Label>
                <Input
                  disabled={!canManage}
                  value={form.operations_phone}
                  onChange={(e) => setForm((f) => ({ ...f, operations_phone: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Representante legal</Label>
                <Input
                  disabled={!canManage}
                  value={form.legal_rep_name}
                  onChange={(e) => setForm((f) => ({ ...f, legal_rep_name: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Color de encabezado de documentos PDF</Label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    disabled={!canManage}
                    value={form.header_color}
                    onChange={(e) => setForm((f) => ({ ...f, header_color: e.target.value }))}
                    className="h-10 w-14 cursor-pointer rounded-md border border-input bg-background p-1 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                  <div
                    className="h-10 flex-1 rounded-md border border-border"
                    style={{ backgroundColor: form.header_color }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Se usa como color de fondo del encabezado en contratos, dotación, hoja de vida y reportes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <ImageUploadField
                label="Logo de la empresa"
                value={form.logo_url}
                canManage={canManage}
                onUploaded={(url) => setForm((f) => ({ ...f, logo_url: url }))}
              />
              <ImageUploadField
                label="Firma representante legal"
                value={form.legal_rep_signature_url}
                canManage={canManage}
                onUploaded={(url) => setForm((f) => ({ ...f, legal_rep_signature_url: url }))}
              />
              <ImageUploadField
                label="Firma Coordinador Jurídico"
                value={form.company_legal_signature_url}
                canManage={canManage}
                onUploaded={(url) => setForm((f) => ({ ...f, company_legal_signature_url: url }))}
              />
              <ImageUploadField
                label="Firma Coordinador RRHH"
                value={form.rrhh_coordinator_signature_url}
                canManage={canManage}
                onUploaded={(url) => setForm((f) => ({ ...f, rrhh_coordinator_signature_url: url }))}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Nombre Coordinador Jurídico</Label>
                <Input
                  disabled={!canManage}
                  placeholder="Ej. Abg. Juan Pérez"
                  value={form.legal_coordinator_name}
                  onChange={(e) => setForm((f) => ({ ...f, legal_coordinator_name: e.target.value }))}
                />
                <p className="text-xs text-muted-foreground">
                  Se imprime bajo la firma del Coordinador Jurídico en los documentos donde interviene el área jurídica.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Nombre Coordinador RRHH</Label>
                <Input
                  disabled={!canManage}
                  placeholder="Ej. María Gómez"
                  value={form.rrhh_coordinator_name}
                  onChange={(e) => setForm((f) => ({ ...f, rrhh_coordinator_name: e.target.value }))}
                />
                <p className="text-xs text-muted-foreground">
                  Se imprime bajo la firma del Coordinador de RRHH en los PDFs de empleados (excepto contrato).
                </p>
              </div>
            </div>

            <p className="-mt-1 text-xs text-muted-foreground">
              La firma del Coordinador de Recursos Humanos se inserta automáticamente en los PDFs de empleados
              (certificado laboral, aceptación de renuncia, hoja de vida, carta de presentación, carta de
              apertura de nómina, acta de compromiso, recibo de nómina y dotación), excepto en el contrato.
              La firma del Coordinador Jurídico se inserta en la aceptación de renuncia y demás documentos
              jurídicos.
            </p>

            <div className="space-y-3 rounded-lg border border-border p-4">
              <div>
                <Label className="text-sm font-medium">Anexos de presentación de la empresa</Label>
                <p className="text-xs text-muted-foreground">
                  Documentos PDF que se adjuntan automáticamente al imprimir cotizaciones.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {([1, 2, 3] as const).map((n) => {
                  const key = `presentation_pdf_${n}_url` as keyof typeof form;
                  const value = form[key] as string;
                  return (
                    <PdfUploadField
                      key={n}
                      label={`Anexo ${n}`}
                      value={value}
                      canManage={canManage}
                      onUploaded={(url) => setForm((f) => ({ ...f, [key]: url }))}
                      onClear={() => setForm((f) => ({ ...f, [key]: "" }))}
                    />
                  );
                })}
              </div>
            </div>

            {canManage && (
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar configuración
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">Cuentas bancarias</CardTitle>
            <CardDescription>Registra al menos 3 cuentas con su código QR de pago.</CardDescription>
          </div>
          {canCreate && (
            <Button size="sm" onClick={openCreateAccount}>
              <Plus className="h-4 w-4" />
              Agregar cuenta
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {accounts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No hay cuentas bancarias registradas.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Banco</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Número</TableHead>
                  <TableHead className="text-center">Matriz nómina</TableHead>
                  <TableHead className="text-center">Cuenta para pago</TableHead>
                  <TableHead>QR</TableHead>
                  {(canManage || canDelete) && <TableHead className="w-16" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.map((acc) => (
                  <TableRow key={acc.id}>
                    <TableCell className="font-medium">{acc.bank_name}</TableCell>
                <TableCell className="capitalize text-sm text-muted-foreground">{acc.account_type}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{acc.account_number}</TableCell>
                <TableCell className="text-center">
                  <Checkbox checked={!!acc.is_payroll_account} disabled />
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex flex-col items-center gap-1">
                    <Checkbox checked={!!acc.is_payment_account} disabled />
                    {acc.is_payment_account && acc.payment_format_code && (
                      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {paymentFormats.find((f) => f.code === acc.payment_format_code)?.label ?? acc.payment_format_code}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell>
                      {qrPreviews[acc.id] ? (
                        <a href={qrPreviews[acc.id]} download={`qr-${acc.bank_name}.png`}>
                          <img src={qrPreviews[acc.id]} alt="QR" className="h-14 w-14" />
                        </a>
                      ) : acc.qr_data ? (
                        <QrCode className="h-5 w-5 text-muted-foreground" />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    {(canManage || canDelete) && (
                      <TableCell>
                        <div className="flex gap-1">
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openEditAccount(acc)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteAccountTarget(acc)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={accountFormOpen} onOpenChange={setAccountFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingAccount ? "Editar cuenta bancaria" : "Nueva cuenta bancaria"}</DialogTitle>
            <DialogDescription>
              El QR se genera automáticamente a partir del texto o enlace de pago que ingreses.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAccount} className="space-y-4">
            <div className="space-y-2">
              <Label>Banco</Label>
              <Select
                value={bankEntityId || (bankName ? bankEntities.find((b) => b.name === bankName)?.id ?? NONE : NONE)}
                onValueChange={(v) => {
                  if (v === NONE) {
                    setBankEntityId("");
                    setBankName("");
                  } else {
                    const ent = bankEntities.find((b) => b.id === v);
                    setBankEntityId(v);
                    setBankName(ent?.name ?? "");
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el banco" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {bankEntities.map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Selecciona el banco desde la tabla maestra de entidades bancarias.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Tipo de cuenta</Label>
              <Select value={accountType} onValueChange={setAccountType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ahorros">Ahorros</SelectItem>
                  <SelectItem value="corriente">Corriente</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Número de cuenta</Label>
              <Input required value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Cuenta de nómina</Label>
              <Input
                placeholder="Número de cuenta de nómina para la carta de apertura"
                value={payrollAccountNumber}
                onChange={(e) => setPayrollAccountNumber(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Se usa en la carta de apertura de nómina cuando la cuenta está marcada como matriz de nómina.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Enlace o datos de pago para el QR (opcional)</Label>
              <Input
                placeholder="https://... o datos de la cuenta"
                value={qrData}
                onChange={(e) => setQrData(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={isPayrollAccount}
                onCheckedChange={(chk) => setIsPayrollAccount(!!chk)}
              />
              Cuenta matriz de nómina
            </label>
            <p className="text-xs text-muted-foreground">
              Si marcas esta opción, la cuenta se usará como cuenta matriz para generar la carta
              de apertura de cuenta de nómina del empleado, con la firma automática del representante
              legal. Se guarda en la hoja de vida del empleado.
            </p>

            <div className="space-y-3 rounded-md border border-border p-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={isPaymentAccount}
                  onCheckedChange={(chk) => setIsPaymentAccount(!!chk)}
                />
                Cuenta para pago (reporte bancario)
              </label>
              <p className="text-xs text-muted-foreground">
                Si marcas esta opción, la cuenta se podrá usar como cuenta origen al generar el
                reporte de pago/banco. Asóciala al formato bancario correspondiente.
              </p>
              {isPaymentAccount && (
                <div className="space-y-2">
                  <Label>Formato de pago</Label>
                  <Select value={paymentFormatCode || NONE} onValueChange={(v) => setPaymentFormatCode(v === NONE ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un formato" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Sin formato</SelectItem>
                      {paymentFormats.map((f) => (
                        <SelectItem key={f.id} value={f.code}>{f.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAccountFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">Guardar cuenta</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteAccountTarget} onOpenChange={(open) => !open && setDeleteAccountTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar cuenta bancaria?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la cuenta de {deleteAccountTarget?.bank_name}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteAccount}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
