import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  DELIVERY_MODE_LABELS,
  ITEM_CONDITION_LABELS,
  type Client,
  type ClientContract,
  type ClientDeliveryAct,
  type ClientDeliveryActItem,
  type ContractAddonOption,
  type InventoryItem,
  type ItemCondition,
} from "@/lib/types";
import { generateDeliveryActPdf } from "@/lib/pdf";
import { SignaturePad } from "@/components/clients/signature-pad";
import { CameraCaptureDialog } from "@/components/clients/camera-capture-dialog";
import { Loader2, Plus, Upload, FileText, X, Camera } from "lucide-react";

type Mode = "entrega" | "devolucion";
const NONE = "none";

interface ItemDraft {
  key: string;
  inventory_item_id: string | null;
  description: string;
  quantity: string;
  condition: ItemCondition | "";
  photoUrl: string | null;
  photoFile: File | null;
}

interface DeliveryActFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  contractId?: string | null;
  editingAct?: ClientDeliveryAct | null;
  mode?: Mode;
  parentActaId?: string | null;
  parentActNumber?: string | null;
  onSaved: () => void;
}

const CONDITIONS: ItemCondition[] = ["bueno", "regular", "danado"];

let itemKeySeq = 0;
const nextKey = () => `item-${Date.now()}-${itemKeySeq++}`;

async function uploadToDeliveryActs(file: File, prefix: string): Promise<string | null> {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || "jpg"}`;
  const { error } = await supabase.storage.from("delivery-acts").upload(path, file, { upsert: true });
  if (error) {
    toast.error("No se pudo subir el archivo", { description: error.message });
    return null;
  }
  return supabase.storage.from("delivery-acts").getPublicUrl(path).data.publicUrl;
}

function dataUrlToFile(dataUrl: string, filename: string): File {
  const [meta, b64] = dataUrl.split(",");
  const mime = meta.match(/data:(.*?);base64/)?.[1] ?? "image/png";
  const bin = atob(b64 ?? "");
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], filename, { type: mime });
}

function FileImagePreview({
  file,
  url,
  onClear,
  className,
}: {
  file: File | null;
  url: string | null;
  onClear?: () => void;
  className?: string;
}) {
  const [objUrl, setObjUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setObjUrl(null);
      return;
    }
    const u = URL.createObjectURL(file);
    setObjUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  const src = objUrl ?? url;
  if (!src) return null;
  return (
    <div className="relative inline-block">
      <img
        src={src}
        alt="Vista previa"
        className={`rounded-md border border-border object-cover ${className ?? "h-20 w-20"}`}
      />
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow"
          aria-label="Quitar"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

type CameraTarget = { kind: "signature" } | { kind: "acceptance" } | { kind: "item"; key: string };

export function DeliveryActFormDialog({
  open,
  onOpenChange,
  clientId,
  contractId: initialContractId,
  editingAct,
  mode = "entrega",
  parentActaId,
  parentActNumber,
  onSaved,
}: DeliveryActFormDialogProps) {
  const { user, profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const isDevolucion = mode === "devolucion";

  const [client, setClient] = useState<Client | null>(null);
  const [contracts, setContracts] = useState<ClientContract[]>([]);
  const [contractId, setContractId] = useState<string>("");
  const [addonNames, setAddonNames] = useState<string[]>([]);
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [deliveryMode, setDeliveryMode] = useState<"prestamo" | "comodato" | "definitivo" | "">("");
  const [deliveryDate, setDeliveryDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [deliveredByName, setDeliveredByName] = useState<string>("");
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [acceptanceUrl, setAcceptanceUrl] = useState<string | null>(null);
  const [acceptanceFile, setAcceptanceFile] = useState<File | null>(null);
  const [clientRepName, setClientRepName] = useState<string>("");
  const [clientRepDocument, setClientRepDocument] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);

  useEffect(() => {
    if (!open) return;
    setDeliveredByName(profile?.full_name ?? "");
    setDeliveryDate(new Date().toISOString().slice(0, 10));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Load client + contracts.
  useEffect(() => {
    if (!open || !clientId) return;
    (async () => {
      const [clientRes, contractsRes] = await Promise.all([
        supabase.from("clients").select("*").eq("id", clientId).maybeSingle(),
        supabase.from("client_contracts").select("*").eq("client_id", clientId).order("start_date", { ascending: false }),
      ]);
      if (clientRes.data) setClient(clientRes.data as Client);
      setContracts((contractsRes.data ?? []) as ClientContract[]);
      const preselect = initialContractId ?? editingAct?.contract_id ?? "";
      if (preselect) setContractId(preselect);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clientId]);

  // When editing, load the acta fields + its items.
  useEffect(() => {
    if (!open || !editingAct) return;
    setDeliveryMode((editingAct.delivery_mode ?? "") as typeof deliveryMode);
    setDeliveryDate(editingAct.delivery_date ?? new Date().toISOString().slice(0, 10));
    setDeliveredByName(editingAct.delivered_by_name ?? profile?.full_name ?? "");
    setSignatureUrl(editingAct.delivery_user_signature_url ?? null);
    setSignatureFile(null);
    setAcceptanceUrl(editingAct.client_acceptance_photo_url ?? null);
    setAcceptanceFile(null);
    setClientRepName(editingAct.client_rep_name ?? "");
    setClientRepDocument(editingAct.client_rep_document ?? "");
    setNotes(editingAct.notes ?? "");
    (async () => {
      const { data } = await supabase
        .from("client_delivery_act_items")
        .select("*")
        .eq("act_id", editingAct.id)
        .order("created_at");
      setItems(
        ((data ?? []) as ClientDeliveryActItem[]).map((it) => ({
          key: nextKey(),
          inventory_item_id: it.inventory_item_id ?? null,
          description: it.description ?? "",
          quantity: String(it.quantity ?? 1),
          condition: it.condition ?? "",
          photoUrl: it.photo_url ?? null,
          photoFile: null,
        }))
      );
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingAct]);

  // When contract changes (and not editing), preload items from the contract's
  // inventory-linked addon values.
  useEffect(() => {
    if (!open || editingAct || !contractId) return;
    (async () => {
      const { data: links } = await supabase
        .from("contract_addons")
        .select("addon_id")
        .eq("contract_id", contractId);
      const addonIds = (links ?? []).map((l) => l.addon_id);
      if (addonIds.length === 0) {
        setAddonNames([]);
        setItems([]);
        return;
      }
      const { data: addons } = await supabase
        .from("contract_addon_options")
        .select("*")
        .in("id", addonIds)
        .eq("status", "activo");
      const linked = (addons ?? []) as ContractAddonOption[];
      setAddonNames(linked.map((a) => a.name));
      const categoryIds = Array.from(
        new Set(linked.map((a) => a.inventory_category_id).filter((c): c is string => !!c))
      );
      if (categoryIds.length === 0) {
        setItems([]);
        return;
      }
      const { data: invItems } = await supabase
        .from("inventory_items")
        .select("*")
        .in("category_id", categoryIds)
        .order("name");
      setItems(
        ((invItems ?? []) as InventoryItem[]).map((it) => ({
          key: nextKey(),
          inventory_item_id: it.id,
          description: it.name,
          quantity: "1",
          condition: "" as ItemCondition | "",
          photoUrl: null,
          photoFile: null,
        }))
      );
    })();
  }, [open, contractId, editingAct]);

  const updateItem = (key: string, patch: Partial<ItemDraft>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  const removeItem = (key: string) => setItems((prev) => prev.filter((it) => it.key !== key));
  const addBlankItem = () =>
    setItems((prev) => [
      ...prev,
      { key: nextKey(), inventory_item_id: null, description: "", quantity: "1", condition: "", photoUrl: null, photoFile: null },
    ]);

  const contract = contracts.find((c) => c.id === contractId) ?? null;

  const openCamera = (target: CameraTarget) => {
    setCameraTarget(target);
    setCameraOpen(true);
  };

  const handleCameraCapture = (dataUrl: string) => {
    if (!cameraTarget) return;
    if (cameraTarget.kind === "signature") {
      setSignatureFile(dataUrlToFile(dataUrl, "firma.png"));
      setSignatureUrl(null);
    } else if (cameraTarget.kind === "acceptance") {
      setAcceptanceFile(dataUrlToFile(dataUrl, "aceptacion.png"));
      setAcceptanceUrl(null);
    } else {
      updateItem(cameraTarget.key, {
        photoFile: dataUrlToFile(dataUrl, `elemento-${cameraTarget.key}.png`),
        photoUrl: null,
      });
    }
    setCameraTarget(null);
  };

  const buildPdfInput = async (act: ClientDeliveryAct, itemPhotos: (string | null)[]) => ({
    act,
    client: client!,
    contract,
    addonNames,
    items: items.map((it, i) => ({
      description: it.description,
      quantity: Number(it.quantity) || 1,
      condition: (it.condition || null) as ItemCondition | null,
      photoUrl: itemPhotos[i],
    })),
    company: companyProfile,
    parentActNumber: parentActNumber ?? null,
  });

  const handleSave = async (generatePdf: boolean) => {
    if (!client) return;
    if (!contractId) {
      toast.error("Selecciona un contrato");
      return;
    }
    if (items.length === 0) {
      toast.error("Agrega al menos un elemento entregado");
      return;
    }
    setSubmitting(true);

    // Upload pending evidence files.
    let finalSignatureUrl = signatureUrl;
    if (signatureFile) finalSignatureUrl = await uploadToDeliveryActs(signatureFile, "firma");
    let finalAcceptanceUrl = acceptanceUrl;
    if (acceptanceFile) finalAcceptanceUrl = await uploadToDeliveryActs(acceptanceFile, "aceptacion");
    const itemPhotos: (string | null)[] = [];
    for (const it of items) {
      if (it.photoFile) {
        const url = await uploadToDeliveryActs(it.photoFile, `elemento-${it.key}`);
        itemPhotos.push(url);
      } else {
        itemPhotos.push(it.photoUrl);
      }
    }

    // Act number for new actas.
    let actNumber = editingAct?.act_number ?? null;
    if (!editingAct && !actNumber) {
      const { count } = await supabase
        .from("client_delivery_acts")
        .select("*", { count: "exact", head: true });
      const seq = (count ?? 0) + 1;
      actNumber = `${isDevolucion ? "ACTA-DEV" : "ACTA"}-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;
    }

    const actPayload = {
      act_number: actNumber,
      kind: mode,
      parent_acta_id: parentActaId ?? null,
      client_id: clientId,
      contract_id: contractId || null,
      delivery_date: deliveryDate || null,
      delivery_mode: (deliveryMode || null) as ClientDeliveryAct["delivery_mode"],
      delivered_by_user_id: user?.id ?? null,
      delivered_by_name: deliveredByName || null,
      delivery_user_signature_url: finalSignatureUrl,
      client_rep_name: clientRepName || null,
      client_rep_document: clientRepDocument || null,
      client_acceptance_photo_url: finalAcceptanceUrl,
      notes: notes || null,
    };

    let savedAct: ClientDeliveryAct | null = null;
    if (editingAct) {
      const { data, error } = await supabase
        .from("client_delivery_acts")
        .update(actPayload)
        .eq("id", editingAct.id)
        .select("*")
        .maybeSingle();
      if (error) {
        setSubmitting(false);
        toast.error("No se pudo guardar el acta", { description: error.message });
        return;
      }
      savedAct = (data as ClientDeliveryAct) ?? null;
      await supabase.from("client_delivery_act_items").delete().eq("act_id", editingAct.id);
    } else {
      const { data, error } = await supabase
        .from("client_delivery_acts")
        .insert(actPayload)
        .select("*")
        .maybeSingle();
      if (error) {
        setSubmitting(false);
        toast.error("No se pudo crear el acta", { description: error.message });
        return;
      }
      savedAct = (data as ClientDeliveryAct) ?? null;
    }
    if (!savedAct) {
      setSubmitting(false);
      toast.error("No se pudo guardar el acta");
      return;
    }

    const itemRows = items.map((it, i) => ({
      act_id: savedAct!.id,
      inventory_item_id: it.inventory_item_id ?? null,
      description: it.description || null,
      quantity: Number(it.quantity) || 1,
      condition: (it.condition || null) as ClientDeliveryActItem["condition"],
      photo_url: itemPhotos[i] ?? null,
    }));
    if (itemRows.length > 0) {
      const { error: itemsError } = await supabase.from("client_delivery_act_items").insert(itemRows);
      if (itemsError) {
        setSubmitting(false);
        toast.error("No se guardaron los elementos", { description: itemsError.message });
        return;
      }
    }

    // Ajuste automático de stock: solo al crear el acta (evita doble conteo
    // en ediciones). Entrega resta, devolución suma.
    let stockFailures: string[] = [];
    if (!editingAct) {
      const stockItems = items.filter((it) => !!it.inventory_item_id);
      if (stockItems.length > 0) {
        stockFailures = (
          await Promise.all(
            stockItems.map(async (it) => {
              const qty = Number(it.quantity) || 1;
              const delta = isDevolucion ? qty : -qty;
              const { error } = await supabase.rpc("adjust_inventory_stock", {
                p_item_id: it.inventory_item_id as string,
                p_delta: delta,
              });
              return error ? it.description || "elemento" : null;
            })
          )
        ).filter((x): x is string => x !== null);
      }
    }

    let finalStatus = editingAct?.status ?? "borrador";
    if (generatePdf) {
      try {
        const pdfInput = await buildPdfInput(savedAct, itemPhotos);
        const doc = await generateDeliveryActPdf(pdfInput);
        const blob = doc.output("blob");
        const pdfPath = `acta-${savedAct.id}.pdf`;
        const { error: pdfErr } = await supabase.storage
          .from("delivery-acts")
          .upload(pdfPath, blob, { upsert: true, contentType: "application/pdf" });
        if (pdfErr) {
          toast.error("No se pudo subir el PDF", { description: pdfErr.message });
        } else {
          const pdfUrl = supabase.storage.from("delivery-acts").getPublicUrl(pdfPath).data.publicUrl;
          finalStatus = isDevolucion ? "devuelto" : "entregado";
          await supabase
            .from("client_delivery_acts")
            .update({ pdf_url: pdfUrl, status: finalStatus, updated_at: new Date().toISOString() })
            .eq("id", savedAct.id);
          if (isDevolucion && parentActaId) {
            await supabase
              .from("client_delivery_acts")
              .update({ status: "devuelto", updated_at: new Date().toISOString() })
              .eq("id", parentActaId);
          }
        }
      } catch (err) {
        toast.error("No se pudo generar el PDF", { description: String(err) });
      }
    }

    setSubmitting(false);
    const hadStockItems = items.some((it) => !!it.inventory_item_id);
    toast.success(editingAct ? "Acta actualizada" : isDevolucion ? "Acta de devolución creada" : "Acta de entrega creada", {
      description: stockFailures.length
        ? `No se pudo ajustar el stock de: ${stockFailures.join(", ")}`
        : !editingAct && hadStockItems
          ? isDevolucion
            ? "Stock de inventario repuesto automáticamente"
            : "Stock de inventario descontado automáticamente"
          : undefined,
    });
    onSaved();
    onOpenChange(false);
  };

  const hasSignature = !!signatureFile || !!signatureUrl;
  const hasAcceptance = !!acceptanceFile || !!acceptanceUrl;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingAct ? "Editar acta" : isDevolucion ? "Nueva acta de devolución" : "Nueva acta de entrega"}
            </DialogTitle>
            <DialogDescription>
              {isDevolucion
                ? "Complemento de devolución que se adhiere al acta de entrega original. Devuelve el stock al inventario."
                : "Recibo de los valores agregados entregados al cliente. Descuenta el stock del inventario automáticamente."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Contrato</Label>
                <Select
                  value={contractId || NONE}
                  onValueChange={(v) => setContractId(v === NONE ? "" : v)}
                  disabled={!!editingAct || isDevolucion}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona un contrato" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin contrato</SelectItem>
                    {contracts.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.contract_number || "Sin número"} ({c.start_date})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Modo de entrega</Label>
                <Select value={deliveryMode || NONE} onValueChange={(v) => setDeliveryMode(v === NONE ? "" : (v as typeof deliveryMode))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona el modo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {(["prestamo", "comodato", "definitivo"] as const).map((m) => (
                      <SelectItem key={m} value={m}>
                        {DELIVERY_MODE_LABELS[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {addonNames.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Valores agregados del contrato: {addonNames.join(", ")}
              </p>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Elementos entregados</Label>
                <Button type="button" size="sm" variant="outline" onClick={addBlankItem}>
                  <Plus className="h-3.5 w-3.5" />
                  Agregar
                </Button>
              </div>
              {items.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Al seleccionar un contrato con valores agregados vinculados a inventario, los ítems se cargan
                  automáticamente. También puedes agregarlos manualmente.
                </p>
              ) : (
                <div className="space-y-3">
                  {items.map((it) => (
                    <div key={it.key} className="space-y-2 rounded-lg border border-border p-3">
                      <div className="flex items-center gap-2">
                        <Input
                          placeholder="Descripción del elemento"
                          value={it.description}
                          onChange={(e) => updateItem(it.key, { description: e.target.value })}
                          className="flex-1"
                        />
                        <Input
                          type="number"
                          min="1"
                          placeholder="Cant."
                          value={it.quantity}
                          onChange={(e) => updateItem(it.key, { quantity: e.target.value })}
                          className="w-20"
                        />
                        <Select
                          value={it.condition || NONE}
                          onValueChange={(v) => updateItem(it.key, { condition: v === NONE ? "" : (v as ItemCondition) })}
                        >
                          <SelectTrigger className="w-32">
                            <SelectValue placeholder="Condición" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>—</SelectItem>
                            {CONDITIONS.map((c) => (
                              <SelectItem key={c} value={c}>
                                {ITEM_CONDITION_LABELS[c]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => removeItem(it.key)}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <FileImagePreview
                          file={it.photoFile}
                          url={it.photoUrl}
                          onClear={() => updateItem(it.key, { photoFile: null, photoUrl: null })}
                          className="h-16 w-16"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => openCamera({ kind: "item", key: it.key })}
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Tomar foto
                        </Button>
                        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-xs hover:bg-accent">
                          <Upload className="h-3.5 w-3.5" />
                          {it.photoFile ? "Cambiar" : it.photoUrl ? "Reemplazar" : "Subir foto"}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              updateItem(it.key, { photoFile: e.target.files?.[0] ?? null, photoUrl: null })
                            }
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="act-date">Fecha de entrega</Label>
                <Input id="act-date" type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="act-delivered-by">Entrega (usuario del sistema)</Label>
                <Input id="act-delivered-by" value={deliveredByName} onChange={(e) => setDeliveredByName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="act-client-rep">Recibe (representante del cliente)</Label>
                <Input id="act-client-rep" value={clientRepName} onChange={(e) => setClientRepName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="act-client-doc">Documento del representante</Label>
                <Input id="act-client-doc" value={clientRepDocument} onChange={(e) => setClientRepDocument(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Firma de quien entrega</Label>
                {hasSignature ? (
                  <FileImagePreview
                    file={signatureFile}
                    url={signatureUrl}
                    onClear={() => {
                      setSignatureFile(null);
                      setSignatureUrl(null);
                    }}
                    className="h-24 w-48"
                  />
                ) : (
                  <SignaturePad
                    onChange={(dataUrl) => {
                      if (dataUrl) {
                        setSignatureFile(dataUrlToFile(dataUrl, "firma.png"));
                        setSignatureUrl(null);
                      } else {
                        setSignatureFile(null);
                      }
                    }}
                  />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => openCamera({ kind: "signature" })}>
                    <Camera className="h-3.5 w-3.5" />
                    Tomar foto
                  </Button>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-xs hover:bg-accent">
                    <Upload className="h-3.5 w-3.5" />
                    Subir archivo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        setSignatureFile(e.target.files?.[0] ?? null);
                        setSignatureUrl(null);
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Foto de aceptación del cliente</Label>
                {hasAcceptance ? (
                  <FileImagePreview
                    file={acceptanceFile}
                    url={acceptanceUrl}
                    onClear={() => {
                      setAcceptanceFile(null);
                      setAcceptanceUrl(null);
                    }}
                    className="h-24 w-32"
                  />
                ) : (
                  <p className="text-xs text-muted-foreground">Sin foto de aceptación.</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => openCamera({ kind: "acceptance" })}>
                    <Camera className="h-3.5 w-3.5" />
                    Tomar foto
                  </Button>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-xs hover:bg-accent">
                    <Upload className="h-3.5 w-3.5" />
                    Subir archivo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        setAcceptanceFile(e.target.files?.[0] ?? null);
                        setAcceptanceUrl(null);
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="act-notes">Observaciones</Label>
              <textarea
                id="act-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="outline" disabled={submitting} onClick={() => handleSave(false)}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar borrador
            </Button>
            <Button type="button" disabled={submitting} onClick={() => handleSave(true)}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <FileText className="h-4 w-4" />
              Guardar y generar PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CameraCaptureDialog
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        onCapture={handleCameraCapture}
        title={cameraTarget?.kind === "signature" ? "Tomar foto de la firma" : "Tomar foto"}
      />
    </>
  );
}
