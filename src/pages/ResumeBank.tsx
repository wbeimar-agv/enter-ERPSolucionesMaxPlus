import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ResumeFormDialog } from "@/components/personal/resume-form-dialog";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_RESUME_BANK,
  type ResumeBankEntry,
} from "@/lib/types";
import { Loader2, Plus, Search, FolderOpen, Pencil, Trash2, FileText, Download } from "lucide-react";

const NONE = "none";

const ResumeBank = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<ResumeBankEntry[]>([]);
  const [resumeJobs, setResumeJobs] = useState<Record<string, string[]>>({});
  const [jobPositions, setJobPositions] = useState<{ id: string; name: string }[]>([]);
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [cities, setCities] = useState<{ id: string; name: string; department_id: string }[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<{ id: string; name: string; city_id: string }[]>([]);
  const [search, setSearch] = useState("");
  const [jobFilter, setJobFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [nbFilter, setNbFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ResumeBankEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ResumeBankEntry | null>(null);

  const canManage = !!profile && roleAllows(profile, CAN_MANAGE_RESUME_BANK) && can(profile, "personal", "banco_hojas_vida", "create");
  const canDelete = !!profile && CAN_DELETE_RECORDS.includes(profile.role) && can(profile, "personal", "banco_hojas_vida", "delete");

  const fetchData = async () => {
    setLoading(true);
    const [entriesRes, jpRes, depRes, cityRes, nbRes, rjpRes] = await Promise.all([
      supabase.from("resume_bank").select("*").order("created_at", { ascending: false }),
      supabase.from("job_positions").select("id, name").eq("status", "activo").order("name"),
      supabase.from("departments").select("id, name").eq("status", "activo").order("name"),
      supabase.from("cities").select("id, name, department_id").eq("status", "activo").order("name"),
      supabase.from("neighborhoods").select("id, name, city_id").eq("status", "activo").order("name"),
      supabase.from("resume_job_positions").select("resume_id, job_position_id"),
    ]);
    if (entriesRes.error) {
      toast.error("No se pudieron cargar las hojas de vida", { description: entriesRes.error.message });
    } else {
      setEntries(entriesRes.data ?? []);
    }
    // Agrupar los cargos de cada hoja de vida en un mapa resume_id -> [job_position_id].
    const jobsByResume: Record<string, string[]> = {};
    for (const r of rjpRes.data ?? []) {
      if (!jobsByResume[r.resume_id]) jobsByResume[r.resume_id] = [];
      jobsByResume[r.resume_id].push(r.job_position_id);
    }
    setResumeJobs(jobsByResume);
    setJobPositions(jpRes.data ?? []);
    setDepartments(depRes.data ?? []);
    setCities(cityRes.data ?? []);
    setNeighborhoods(nbRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const jobMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);
  const deptMap = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);
  const cityMap = useMemo(() => new Map(cities.map((c) => [c.id, c.name])), [cities]);
  const nbMap = useMemo(() => new Map(neighborhoods.map((n) => [n.id, n.name])), [neighborhoods]);

  const filteredCities = deptFilter ? cities.filter((c) => c.department_id === deptFilter) : cities;
  const filteredNeighborhoods = cityFilter ? neighborhoods.filter((n) => n.city_id === cityFilter) : neighborhoods;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      // Cargo: coincide si el filtro está entre los cargos del aspirante
      // (tabla de relación resume_job_positions) o en el cargo principal.
      if (jobFilter) {
        const jobs = resumeJobs[e.id] ?? (e.job_position_id ? [e.job_position_id] : []);
        if (!jobs.includes(jobFilter)) return false;
      }
      if (deptFilter && e.department_id !== deptFilter) return false;
      if (cityFilter && e.city_id !== cityFilter) return false;
      if (nbFilter && e.neighborhood_id !== nbFilter) return false;
      if (q) {
        const name = (e.full_name ?? "").toLowerCase();
        const doc = (e.document_id ?? "").toLowerCase();
        const phone = (e.phone ?? "").toLowerCase();
        const email = (e.email ?? "").toLowerCase();
        if (!name.includes(q) && !doc.includes(q) && !phone.includes(q) && !email.includes(q)) return false;
      }
      return true;
    });
  }, [entries, resumeJobs, search, jobFilter, deptFilter, cityFilter, nbFilter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("resume_bank").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
      return;
    }
    toast.success("Hoja de vida eliminada");
    setDeleteTarget(null);
    fetchData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FolderOpen className="h-4 w-4" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-foreground">Banco CV</h1>
            <p className="text-sm text-muted-foreground">
              Aspirantes registrados con cargo aspirado, residencia y hoja de vida adjunta.
            </p>
          </div>
        </div>
        {canManage && (
          <Button onClick={() => { setEditing(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4" />
            Nueva hoja de vida
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Aspirantes</CardTitle>
              <CardDescription>{filtered.length} de {entries.length} registrados</CardDescription>
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre, documento, teléfono o correo"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 sm:w-80"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 border-t border-border/60 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select value={jobFilter || NONE} onValueChange={(v) => setJobFilter(v === NONE ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Todos los cargos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Todos los cargos</SelectItem>
                {jobPositions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={deptFilter || NONE} onValueChange={(v) => { setDeptFilter(v === NONE ? "" : v); setCityFilter(""); setNbFilter(""); }}>
              <SelectTrigger><SelectValue placeholder="Todos los departamentos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Todos los departamentos</SelectItem>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={cityFilter || NONE}
              onValueChange={(v) => { setCityFilter(v === NONE ? "" : v); setNbFilter(""); }}
              disabled={!deptFilter}
            >
              <SelectTrigger><SelectValue placeholder={deptFilter ? "Todas las ciudades" : "Selecciona departamento"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Todas las ciudades</SelectItem>
                {filteredCities.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={nbFilter || NONE} onValueChange={(v) => setNbFilter(v === NONE ? "" : v)} disabled={!cityFilter}>
              <SelectTrigger><SelectValue placeholder={cityFilter ? "Todos los barrios" : "Selecciona ciudad"} /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Todos los barrios</SelectItem>
                {filteredNeighborhoods.map((n) => (
                  <SelectItem key={n.id} value={n.id}>{n.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No hay hojas de vida que coincidan con los filtros.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Cargo aspirado</TableHead>
                  <TableHead>Residencia</TableHead>
                  <TableHead>Contacto</TableHead>
                  <TableHead>Hoja de vida</TableHead>
                  <TableHead className="w-24" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((e) => {
                  const jobs = resumeJobs[e.id] ?? (e.job_position_id ? [e.job_position_id] : []);
                  return (
                  <TableRow key={e.id}>
                    <TableCell className="font-medium">{e.full_name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{e.document_id || "—"}</TableCell>
                    <TableCell>
                      {jobs.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {jobs.map((jid) => (
                            <Badge key={jid} variant="secondary" className="font-normal">
                              {jobMap.get(jid) ?? "—"}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {[
                        e.neighborhood_id ? nbMap.get(e.neighborhood_id) : null,
                        e.city_id ? cityMap.get(e.city_id) : null,
                        e.department_id ? deptMap.get(e.department_id) : null,
                      ].filter(Boolean).join(", ") || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      <div>{e.phone || "—"}</div>
                      <div className="text-xs">{e.email || ""}</div>
                    </TableCell>
                    <TableCell>
                      {e.resume_url ? (
                        <a href={e.resume_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                            <FileText className="h-3.5 w-3.5" />
                            {e.resume_name ? "Ver PDF" : "Ver"}
                          </a>
                        ) : (
                          <Badge variant="secondary">Sin adjuntar</Badge>
                        )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => { setEditing(e); setFormOpen(true); }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => setDeleteTarget(e)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ResumeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        entry={editing}
        onSaved={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar hoja de vida?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción eliminará el registro de {deleteTarget?.full_name} y no se puede deshacer.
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
};

export default ResumeBank;
