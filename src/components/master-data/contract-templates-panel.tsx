import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_CONTRACT_TEMPLATES,
  type ContractTemplate,
  type ContractTemplateAppliesTo,
  type ContractType,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

const CLIENT_VARIABLES = [
  "{{cliente_nombre}}",
  "{{cliente_nit}}",
  "{{cliente_direccion}}",
  "{{cliente_telefono}}",
  "{{cliente_correo}}",
  "{{cliente_representante_legal}}",
  "{{cliente_representante_legal_documento}}",
  "{{cliente_representante_legal_telefono}}",
  "{{cliente_representante_legal_departamento}}",
  "{{cliente_representante_legal_ciudad}}",
  "{{empresa_nombre}}",
  "{{empresa_nit}}",
  "{{empresa_direccion}}",
  "{{empresa_representante_legal}}",
  "{{fecha_inicio}}",
  "{{fecha_fin}}",
  "{{servicios}}",
  "{{tarifa_mensual}}",
  "{{tarifa_mensual_letras}}",
  "{{condiciones_facturacion}}",
];

const EMPLOYEE_VARIABLES = [
  "{{empleado_nombre}}",
  "{{empleado_documento}}",
  "{{empresa_nombre}}",
  "{{empresa_nit}}",
  "{{empresa_direccion}}",
  "{{empresa_representante_legal}}",
  "{{cargo}}",
  "{{fecha_inicio}}",
  "{{salario_mensual}}",
  "{{salario_mensual_letras}}",
  "{{horario}}",
  "{{periodo_prueba}}",
  "{{empleado_numero_cuenta}}",
  "{{empleado_tipo_cuenta}}",
  "{{empleado_banco}}",
];

const CLIENT_PLACEHOLDER = [
  "OBJETO: El presente contrato tiene por objeto la prestación de servicios de {{servicios}} por parte de la empresa a favor de {{cliente_nombre}}.",
  "DURACIÓN: El presente contrato tendrá vigencia desde {{fecha_inicio}} hasta {{fecha_fin}}.",
  "VALOR Y FORMA DE PAGO: El valor mensual del contrato es de {{tarifa_mensual}}, bajo las siguientes condiciones de facturación: {{condiciones_facturacion}}.",
  "OBLIGACIONES DE LAS PARTES:",
  "CONFIDENCIALIDAD:",
  "TERMINACIÓN:",
].join("\n\n");

const EMPLOYEE_PLACEHOLDER = [
  "OBJETO DEL CONTRATO: {{empleado_nombre}}, identificado con documento {{empleado_documento}}, se vincula laboralmente para desempeñar el cargo de {{cargo}}.",
  "DURACIÓN: Contrato con inicio el {{fecha_inicio}}, con periodo de prueba de {{periodo_prueba}} conforme al artículo 76 y siguientes del Código Sustantivo del Trabajo.",
  "JORNADA: {{horario}}.",
  "REMUNERACIÓN: Salario mensual de {{salario_mensual}}.",
  "OBLIGACIONES DEL TRABAJADOR:",
  "TERMINACIÓN DEL CONTRATO:",
].join("\n\n");

const NONE = "none";

interface ContractTemplatesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function ContractTemplatesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "contratos",
}: ContractTemplatesPanelProps = {}) {
  const { profile } = useAuth();
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [contractTypes, setContractTypes] = useState<ContractType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContractTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContractTemplate | null>(null);

  const [name, setName] = useState("");
  const [appliesTo, setAppliesTo] = useState<ContractTemplateAppliesTo>("cliente");
  const [contractTypeId, setContractTypeId] = useState("");
  const [content, setContent] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_CONTRACT_TEMPLATES,
    CAN_DELETE_RECORDS
  );

  const fetchData = async () => {
    setLoading(true);
    const [templatesRes, typesRes] = await Promise.all([
      supabase.from("contract_templates").select("*").order("name"),
      supabase.from("contract_types").select("*").order("name"),
    ]);
    if (templatesRes.error) {
      toast.error("No se pudieron cargar las plantillas de contrato", { description: templatesRes.error.message });
    } else {
      setTemplates(templatesRes.data ?? []);
    }
    setContractTypes(typesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const contractTypesMap = new Map(contractTypes.map((t) => [t.id, t.name]));
  const filteredContractTypes = contractTypes.filter((t) => t.applies_to === appliesTo);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setAppliesTo("cliente");
    setContractTypeId("");
    setContent("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (template: ContractTemplate) => {
    setEditing(template);
    setName(template.name);
    setAppliesTo(template.applies_to);
    setContractTypeId(template.contract_type_id ?? "");
    setContent(template.content);
    setStatus(template.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      name,
      applies_to: appliesTo,
      contract_type_id: contractTypeId || null,
      content,
      status,
    };
    const { error } = editing
      ? await supabase.from("contract_templates").update(payload).eq("id", editing.id)
      : await supabase.from("contract_templates").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la plantilla", { description: error.message });
      return;
    }
    toast.success(editing ? "Plantilla actualizada" : "Plantilla creada");
    setFormOpen(false);
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("contract_templates").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Plantilla eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  const variables = appliesTo === "cliente" ? CLIENT_VARIABLES : EMPLOYEE_VARIABLES;
  const placeholder = appliesTo === "cliente" ? CLIENT_PLACEHOLDER : EMPLOYEE_PLACEHOLDER;

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Redacta el texto contractual parametrizado (con variables) que sirve de base para los contratos de
          clientes o empleados, según la estructura típica de un contrato de servicios/laboral en Colombia.
        </p>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nueva plantilla
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : templates.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay plantillas de contrato registradas.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Aplica a</TableHead>
              <TableHead>Tipo de contrato</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {templates.map((template) => (
              <TableRow key={template.id}>
                <TableCell className="font-medium">{template.name}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{template.applies_to === "cliente" ? "Cliente" : template.applies_to === "empleado" ? "Empleado" : "Otro sí"}</Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {template.contract_type_id ? contractTypesMap.get(template.contract_type_id) ?? "—" : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant={template.status === "activo" ? "success" : "secondary"}>
                    {template.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(template)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(template)}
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

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar plantilla" : "Nueva plantilla de contrato"}</DialogTitle>
            <DialogDescription>
              Este texto se puede cargar como cláusula particular al crear un contrato del tipo correspondiente.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="template-name">Nombre</Label>
                <Input id="template-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Aplica a</Label>
                <Select
                  value={appliesTo}
                  onValueChange={(v) => {
                    setAppliesTo(v as ContractTemplateAppliesTo);
                    setContractTypeId("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cliente">Contrato de servicios (cliente)</SelectItem>
                    <SelectItem value="empleado">Contrato laboral (empleado)</SelectItem>
                    <SelectItem value="otro_si">Anexo — Otro sí</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tipo de contrato (opcional)</Label>
                <Select
                  value={contractTypeId || NONE}
                  onValueChange={(v) => setContractTypeId(v === NONE ? "" : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sin definir" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir (aplica a todos)</SelectItem>
                    {filteredContractTypes.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label className="text-xs text-muted-foreground">Variables disponibles</Label>
              <div className="flex flex-wrap gap-1.5">
                {variables.map((v) => (
                  <Badge key={v} variant="secondary" className="font-mono text-[11px]">
                    {v}
                  </Badge>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="template-content">
                Texto del contrato ({appliesTo === "cliente" ? "servicios" : "laboral"})
              </Label>
              <Textarea
                id="template-content"
                rows={14}
                required
                placeholder={placeholder}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                className="font-mono text-sm"
              />
            </div>

            <div className="flex items-center gap-2">
              <Label htmlFor="template-status">Activo</Label>
              <input
                id="template-status"
                type="checkbox"
                checked={status === "activo"}
                onChange={(e) => setStatus(e.target.checked ? "activo" : "inactivo")}
                className="h-4 w-4 accent-primary"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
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

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar plantilla?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará "{deleteTarget?.name}".</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
