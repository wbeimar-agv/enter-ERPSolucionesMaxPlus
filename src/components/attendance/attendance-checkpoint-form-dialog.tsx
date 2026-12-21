import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { useSpecialMode } from "@/contexts/special-mode";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
  CAN_MANAGE_ATTENDANCE_CHECKPOINTS,
  type AttendanceCheckpoint,
  type Client,
  type ClientSite,
} from "@/lib/types";
import { generateCheckpointQrPdf, runPdfAction } from "@/lib/pdf";
import { Loader2, Plus, Pencil, Trash2, Download, QrCode, MapPin, Upload, Eye } from "lucide-react";

type CheckpointRow = AttendanceCheckpoint & {
  clients: { name: string } | null;
  client_sites: { name: string; address: string | null } | null;
};

export function AttendanceCheckpointFormDialog() {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const isSpecial = useSpecialMode();
  const canManage = (!!profile?.access_profile) || (profile ? CAN_MANAGE_ATTENDANCE_CHECKPOINTS.includes(profile.role) : false);
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;

  const [rows, setRows] = useState<CheckpointRow[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [sites, setSites] = useState<ClientSite[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CheckpointRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CheckpointRow | null>(null);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [downloading, setDownloading] = useState<string | null>(null);

  // IDs de clientes del modo actual (normal o especial) para filtrar los puntos.
  const validClientIdsRef = useRef<Set<string> | null>(null);

  const [clientId, setClientId] = useState("");
  const [siteId, setSiteId] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const fetchRows = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("attendance_checkpoints")
      .select("*, clients(name), client_sites(name, address)")
      .order("created_at");
    if (error) {
      toast.error("No se pudieron cargar los puntos de marcación", { description: error.message });
    } else {
      const all = (data ?? []) as unknown as CheckpointRow[];
      // Filtrar para mostrar solo los puntos de los clientes del modo actual.
      const valid = validClientIdsRef.current;
      setRows(valid ? all.filter((r) => valid.has(r.client_id)) : all);
    }
    setLoading(false);
  };

  useEffect(() => {
    // Cargar solo los clientes del modo actual (is_special según el contexto).
    supabase
      .from("clients")
      .select("*")
      .eq("status", "activo")
      .eq("is_special", isSpecial)
      .order("name")
      .then(({ data }) => {
        const clientList = data ?? [];
        setClients(clientList);
        validClientIdsRef.current = new Set(clientList.map((c) => c.id));
        fetchRows();
      });
  }, [isSpecial]);

  // Previews de QR por punto (mismo patrón que company-profile-panel).
  useEffect(() => {
    rows.forEach((row) => {
      if (row.qr_token && !qrPreviews[row.id]) {
        QRCode.toDataURL(row.qr_token, { width: 160 }).then((url) => {
          setQrPreviews((prev) => ({ ...prev, [row.id]: url }));
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  // Sedes del cliente seleccionado en el formulario.
  useEffect(() => {
    if (!clientId) {
      setSites([]);
      setSiteId("");
      return;
    }
    supabase
      .from("client_sites")
      .select("*")
      .eq("client_id", clientId)
      .order("name")
      .then(({ data }) => {
        setSites(data ?? []);
        setSiteId("");
      });
  }, [clientId]);

  const openCreate = () => {
    setEditing(null);
    setClientId("");
    setSiteId("");
    setName("");
    setStatus("activo");
    setImageUrl(null);
    setImageFile(null);
    setFormOpen(true);
  };

  const openEdit = (row: CheckpointRow) => {
    setEditing(row);
    setClientId(row.client_id);
    // Cargar sedes del cliente antes de fijar la seleccionada.
    supabase
      .from("client_sites")
      .select("*")
      .eq("client_id", row.client_id)
      .order("name")
      .then(({ data }) => {
        setSites(data ?? []);
        setSiteId(row.site_id ?? "");
      });
    setName(row.name);
    setStatus(row.status);
    setImageUrl(row.image_url ?? null);
    setImageFile(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      toast.error("Selecciona un cliente");
      return;
    }
    setSubmitting(true);

    let finalImageUrl = imageUrl;
    if (imageFile) {
      const ext = (imageFile.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `checkpoint-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || "jpg"}`;
      const { error: upErr } = await supabase.storage
        .from("attendance-checkpoints")
        .upload(path, imageFile, { upsert: true });
      if (upErr) {
        setSubmitting(false);
        toast.error("No se pudo subir la imagen", { description: upErr.message });
        return;
      }
      finalImageUrl = supabase.storage.from("attendance-checkpoints").getPublicUrl(path).data.publicUrl;
    }

    const payload = {
      client_id: clientId,
      site_id: siteId || null,
      name,
      status,
      image_url: finalImageUrl,
    };
    const { error } = editing
      ? await supabase.from("attendance_checkpoints").update(payload).eq("id", editing.id)
      : await supabase.from("attendance_checkpoints").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el punto de marcación", { description: error.message });
      return;
    }
    toast.success(editing ? "Punto de marcación actualizado" : "Punto de marcación creado");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase
      .from("attendance_checkpoints")
      .delete()
      .eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Punto de marcación eliminado");
      fetchRows();
    }
    setDeleteTarget(null);
  };

  const handleDownloadQr = async (row: CheckpointRow, preview = false) => {
    setDownloading(row.id);
    await runPdfAction(() => generateCheckpointQrPdf({
      name: row.name,
      qrToken: row.qr_token,
      clientName: row.clients?.name ?? "",
      siteName: row.client_sites?.name ?? null,
      siteAddress: row.client_sites?.address ?? null,
      imageUrl: row.image_url ?? null,
      company: companyProfile,
    }), preview);
    setDownloading(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Cada punto de marcación tiene un QR fijo (único por sede/cliente) que se imprime y pega en
          la entrada. El empleado lo escanea para identificar dónde marca; cédula, nombre, cargo y
          cliente se resuelven automáticamente desde su sesión y sus asignaciones activas.
        </p>
        {canManage && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo punto
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No hay puntos de marcación registrados.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Punto</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Sede</TableHead>
              <TableHead>QR</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.clients?.name ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {row.client_sites ? (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {row.client_sites.name}
                    </span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  {qrPreviews[row.id] ? (
                    <img src={qrPreviews[row.id]} alt="QR" className="h-12 w-12" />
                  ) : (
                    <QrCode className="h-5 w-5 text-muted-foreground" />
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={row.status === "activo" ? "success" : "secondary"}>
                    {row.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title="Descargar QR para imprimir"
                      disabled={downloading === row.id}
                      onClick={() => handleDownloadQr(row)}
                    >
                      {downloading === row.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      title="Ver QR (PDF)"
                      disabled={downloading === row.id}
                      onClick={() => handleDownloadQr(row, true)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    {canManage && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(row)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar punto de marcación" : "Nuevo punto de marcación"}</DialogTitle>
            <DialogDescription>
              El QR se genera automáticamente al crear el punto. Descárgalo desde la tabla para imprimirlo.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Cliente</Label>
              <Select value={clientId} onValueChange={setClientId} disabled={!!editing}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Sede (opcional)</Label>
              <Select value={siteId} onValueChange={setSiteId} disabled={!clientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Sin sede específica" />
                </SelectTrigger>
                <SelectContent>
                  {sites.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp-name">Nombre del punto</Label>
              <Input
                id="cp-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ej. Entrada principal"
              />
            </div>
            <div className="space-y-2">
              <Label>Imagen para compartir (opcional)</Label>
              <div className="flex items-center gap-3">
                {imageUrl && !imageFile ? (
                  <img
                    src={imageUrl}
                    alt="Imagen del punto"
                    className="h-16 w-16 rounded-md border border-border object-cover"
                  />
                ) : null}
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-xs hover:bg-accent">
                  <Upload className="h-3.5 w-3.5" />
                  {imageFile ? imageFile.name : imageUrl ? "Cambiar imagen" : "Subir imagen"}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                  />
                </label>
                {(imageUrl || imageFile) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setImageUrl(null);
                      setImageFile(null);
                    }}
                  >
                    Quitar
                  </Button>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="cp-status"
                type="checkbox"
                checked={status === "activo"}
                onChange={(e) => setStatus(e.checked ? "activo" : "inactivo")}
                className="h-4 w-4 accent-primary"
              />
              <Label htmlFor="cp-status">Activo</Label>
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
            <AlertDialogTitle>¿Eliminar punto de marcación?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el punto "{deleteTarget?.name}". Los registros de marcación asociados
              también se eliminarán.
            </AlertDialogDescription>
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
