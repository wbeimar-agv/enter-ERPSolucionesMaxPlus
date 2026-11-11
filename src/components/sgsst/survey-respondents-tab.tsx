import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { exportSgsstRespondentsExcel } from "@/lib/excel";
import { generateSgsstRespondentsPdf, runPdfAction } from "@/lib/pdf";
import { copyToClipboard } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Search, Users, CheckCheck, Link2, Copy, CheckCircle2, Share2, RefreshCw, Download, FileDown, Eye } from "lucide-react";
import {
  SGSST_AUDIENCE_LABELS,
  type SgsstRespondentReportRow,
  type SgsstSurvey,
  type SgsstSurveyRespondent,
} from "@/lib/types";

interface Person {
  id: string;
  name: string;
  identifier: string | null;
}

interface SurveyRespondentsTabProps {
  survey: SgsstSurvey;
  canManage: boolean;
}

export function SurveyRespondentsTab({ survey, canManage }: SurveyRespondentsTabProps) {
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [people, setPeople] = useState<Person[]>([]);
  const [respondents, setRespondents] = useState<SgsstSurveyRespondent[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [generating, setGenerating] = useState(false);
  const [shareEnabled, setShareEnabled] = useState(!!survey.share_enabled);
  const [shareToken, setShareToken] = useState<string | null>(survey.share_token ?? null);
  const [shareSaving, setShareSaving] = useState(false);
  const [reportBusy, setReportBusy] = useState<"pdf" | "excel" | null>(null);

  useEffect(() => {
    setShareEnabled(!!survey.share_enabled);
    setShareToken(survey.share_token ?? null);
  }, [survey.share_enabled, survey.share_token]);

  const shareUrl = shareToken ? `${window.location.origin}/encuesta-sgsst/compartida/${shareToken}` : "";

  const toggleShare = async () => {
    setShareSaving(true);
    const next = !shareEnabled;
    const patch: { share_enabled: boolean; share_token?: string } = { share_enabled: next };
    if (next && !shareToken) patch.share_token = crypto.randomUUID();
    const { error } = await supabase.from("sgsst_surveys").update(patch).eq("id", survey.id);
    setShareSaving(false);
    if (error) {
      toast.error("No se pudo actualizar el enlace compartido", { description: error.message });
      return;
    }
    setShareEnabled(next);
    if (patch.share_token) setShareToken(patch.share_token);
    toast.success(next ? "Enlace compartido activado" : "Enlace compartido desactivado");
  };

  const regenerateShare = async () => {
    setShareSaving(true);
    const newToken = crypto.randomUUID();
    const { error } = await supabase
      .from("sgsst_surveys")
      .update({ share_token: newToken, share_enabled: true })
      .eq("id", survey.id);
    setShareSaving(false);
    if (error) {
      toast.error("No se pudo regenerar el enlace", { description: error.message });
      return;
    }
    setShareToken(newToken);
    setShareEnabled(true);
    toast.success("Enlace regenerado");
  };

  const copyShareLink = async () => {
    if (!shareUrl) return;
    const ok = await copyToClipboard(shareUrl);
    if (ok) toast.success("Enlace compartido copiado");
    else toast.error("No se pudo copiar", { description: shareUrl });
  };

  // Construye las filas del reporte de destinatarios, resolviendo la foto del
  // empleado (o cliente) desde la tabla correspondiente.
  const buildReportRows = async (): Promise<SgsstRespondentReportRow[]> => {
    const ids = respondents
      .map((r) => r.employee_id ?? r.client_id)
      .filter((id): id is string => !!id);
    let photoByPerson: Record<string, string> = {};
    if (ids.length > 0) {
      const query =
        survey.audience === "cliente"
          ? supabase.from("clients").select("id, photo_url").in("id", ids)
          : supabase.from("employees").select("id, photo_url").in("id", ids);
      const { data } = await query;
      photoByPerson = Object.fromEntries(
        (data ?? [])
          .filter((r) => (r as { photo_url?: string | null }).photo_url)
          .map((r) => [r.id as string, (r as { photo_url: string }).photo_url])
      );
    }
    return respondents.map((r) => {
      const personId = r.employee_id ?? r.client_id;
      return {
        name: r.respondent_name,
        identifier: r.identifier ?? "",
        submittedAt: r.submitted_at ?? null,
        answered: !!r.link_disabled,
        photoUrl: (personId ? photoByPerson[personId] : null) ?? null,
      };
    });
  };

  const handleExportPdf = async (preview = false) => {
    if (respondents.length === 0) return;
    setReportBusy("pdf");
    try {
      const rows = await buildReportRows();
      await runPdfAction(() => generateSgsstRespondentsPdf(survey, rows, companyProfile), preview);
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: String(err) });
    } finally {
      setReportBusy(null);
    }
  };

  const handleExportExcel = async () => {
    if (respondents.length === 0) return;
    setReportBusy("excel");
    try {
      const rows = await buildReportRows();
      await exportSgsstRespondentsExcel(survey, rows, companyProfile);
    } catch (err) {
      toast.error("No se pudo exportar el Excel", { description: String(err) });
    } finally {
      setReportBusy(null);
    }
  };

  const load = async () => {
    setLoading(true);
    const peopleQuery =
      survey.audience === "cliente"
        ? supabase.from("clients").select("id, name, nit").eq("status", "activo").order("name")
        : supabase.from("employees").select("id, full_name, document_id").eq("status", "activo").order("full_name");
    const [pRes, rRes] = await Promise.all([
      peopleQuery,
      supabase.from("sgsst_survey_respondents").select("*").eq("survey_id", survey.id).order("created_at"),
    ]);
    const idKey = survey.audience === "cliente" ? "name" : "full_name";
    const idField = survey.audience === "cliente" ? "nit" : "document_id";
    setPeople(
      (pRes.data ?? []).map((r) => ({
        id: r.id,
        name: (r as Record<string, unknown>)[idKey] as string,
        identifier: ((r as Record<string, unknown>)[idField] as string | null) ?? null,
      }))
    );
    setRespondents((rRes.data ?? []) as SgsstSurveyRespondent[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [survey.id, survey.audience]);

  const existingIds = useMemo(() => new Set(respondents.map((r) => (r.employee_id ?? r.client_id)!)), [respondents]);

  const filtered = useMemo(
    () => people.filter((p) => !search || p.name.toLowerCase().includes(search.toLowerCase()) || (p.identifier ?? "").includes(search)),
    [people, search]
  );

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    const available = filtered.filter((p) => !existingIds.has(p.id)).map((p) => p.id);
    setSelected((prev) => new Set([...prev, ...available]));
  };

  const clearAll = () => setSelected(new Set());

  const handleGenerate = async () => {
    if (selected.size === 0) {
      toast.error("Selecciona al menos un destinatario");
      return;
    }
    setGenerating(true);
    const rows = people
      .filter((p) => selected.has(p.id) && !existingIds.has(p.id))
      .map((p) => ({
        survey_id: survey.id,
        audience: survey.audience,
        employee_id: survey.audience === "empleado" ? p.id : null,
        client_id: survey.audience === "cliente" ? p.id : null,
        identifier: (p.identifier ?? "").trim(),
        respondent_name: p.name,
        public_token: crypto.randomUUID(),
      }));
    if (rows.length === 0) {
      toast.info("Los destinatarios seleccionados ya tienen enlace");
      setGenerating(false);
      return;
    }
    const { error } = await supabase.from("sgsst_survey_respondents").insert(rows);
    setGenerating(false);
    if (error) {
      toast.error("No se pudieron generar los enlaces", { description: error.message });
      return;
    }
    setSelected(new Set());
    toast.success(`${rows.length} enlace(s) generado(s)`);
    await load();
  };

  const copyLink = async (r: SgsstSurveyRespondent) => {
    const url = `${window.location.origin}/encuesta-sgsst/${r.public_token}`;
    const ok = await copyToClipboard(url);
    if (ok) toast.success("Enlace copiado");
    else toast.error("No se pudo copiar", { description: url });
  };

  const answeredCount = respondents.filter((r) => r.link_disabled).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-border p-4">
        <div className="mb-3 flex items-center gap-2 text-sm">
          <Share2 className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">Enlace único compartido</span>
          <Badge variant={shareEnabled ? "success" : "secondary"}>
            {shareEnabled ? "Activo" : "Inactivo"}
          </Badge>
        </div>
        <p className="mb-3 text-sm text-muted-foreground">
          Genera un solo enlace para todos los {SGSST_AUDIENCE_LABELS[survey.audience].toLowerCase()}.
          Quien lo abra deberá ingresar su{" "}
          {survey.audience === "cliente" ? "NIT" : "documento"} para validar su identidad y responder.
        </p>
        {shareEnabled && shareUrl ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input readOnly value={shareUrl} className="flex-1 text-xs" />
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={copyShareLink}>
                <Copy className="h-3.5 w-3.5" />
                Copiar enlace
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={regenerateShare} disabled={shareSaving}>
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerar
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={toggleShare} disabled={shareSaving}>
                Desactivar
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" size="sm" onClick={toggleShare} disabled={shareSaving || !canManage}>
            {shareSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            <Share2 className="h-4 w-4" />
            Activar enlace compartido
          </Button>
        )}
      </div>

      <div className="rounded-lg border border-border p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <Users className="h-4 w-4 text-muted-foreground" />
            <span>Destinatarios — {SGSST_AUDIENCE_LABELS[survey.audience]}</span>
            <Badge variant="secondary">{respondents.length} invitados</Badge>
            <Badge variant="success">{answeredCount} respondidos</Badge>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nombre o identificación..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {canManage && (
            <>
              <Button type="button" size="sm" variant="outline" onClick={selectAll}>
                <CheckCheck className="h-4 w-4" />
                Seleccionar todos
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={clearAll}>
                Limpiar
              </Button>
              <Button type="button" size="sm" onClick={handleGenerate} disabled={generating || selected.size === 0}>
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                Generar enlaces ({selected.size})
              </Button>
            </>
          )}
        </div>

        <div className="mt-3 max-h-64 space-y-1 overflow-y-auto rounded-md border border-border/60 p-2">
          {filtered.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Sin {SGSST_AUDIENCE_LABELS[survey.audience].toLowerCase()} que mostrar.</p>
          ) : (
            filtered.map((p) => {
              const already = existingIds.has(p.id);
              return (
                <label
                  key={p.id}
                  className={`flex items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent ${already ? "opacity-60" : ""}`}
                >
                  <Checkbox
                    checked={selected.has(p.id)}
                    disabled={!canManage || already}
                    onCheckedChange={() => toggle(p.id)}
                  />
                  <span className="flex-1 font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {survey.audience === "cliente" ? "NIT" : "Documento"}: {p.identifier || "—"}
                  </span>
                  {already && (
                    <Badge variant="secondary" className="text-[10px]">
                      Enlace generado
                    </Badge>
                  )}
                </label>
              );
            })
          )}
        </div>
      </div>

      <div className="rounded-lg border border-border p-4">
        <p className="mb-3 text-sm font-medium text-foreground">Enlaces de respuesta</p>
        {respondents.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Aún no se han generado enlaces. Selecciona destinatarios y pulsa "Generar enlaces".
          </p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Destinatario</TableHead>
                  <TableHead>Identificación</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="w-40" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {respondents.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.respondent_name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{r.identifier || "—"}</TableCell>
                    <TableCell>
                      {r.link_disabled ? (
                        <Badge variant="success">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Respondido
                        </Badge>
                      ) : (
                        <Badge variant="warning">Pendiente</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button type="button" size="sm" variant="outline" onClick={() => copyLink(r)}>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar enlace
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex flex-wrap justify-end gap-2 border-t border-border/60 pt-3">
              <Button type="button" size="sm" variant="outline" onClick={handleExportExcel} disabled={reportBusy !== null}>
                {reportBusy === "excel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Exportar Excel
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => handleExportPdf()} disabled={reportBusy !== null}>
                {reportBusy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                Generar PDF
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => handleExportPdf(true)} disabled={reportBusy !== null}>
                {reportBusy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                Ver
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
