import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import { exportToExcel } from "@/lib/excel";
import { generateAuditLogPdf, runPdfAction } from "@/lib/pdf";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_TABLE_LABELS,
  ROLE_LABELS,
  type AuditAction,
  type AuditLog,
} from "@/lib/types";
import { Loader2, Download, FileDown, History, Eye } from "lucide-react";

const ALL = "all";

const detailFromRecord = (data: Record<string, unknown> | null): string => {
  if (!data) return "—";
  const candidateKeys = [
    "full_name",
    "name",
    "subject",
    "contract_number",
    "quote_number",
    "question_text",
    "candidate_name",
  ];
  for (const key of candidateKeys) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "—";
};

const AuditLogPage = () => {
  const { companyProfile } = useCompanyProfile();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState(ALL);
  const [actionFilter, setActionFilter] = useState(ALL);
  const [userFilter, setUserFilter] = useState(ALL);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const fetchLogs = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) {
      toast.error("No se pudo cargar el log de auditoría", { description: error.message });
    } else {
      setLogs(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const modules = useMemo(() => {
    const set = new Set<string>();
    Object.values(AUDIT_TABLE_LABELS).forEach((t) => set.add(t.module));
    return Array.from(set);
  }, []);

  const userOptions = useMemo(() => {
    const names = new Set<string>();
    logs.forEach((l) => names.add(l.performed_by_name ?? "Sistema"));
    return Array.from(names).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      const tableInfo = AUDIT_TABLE_LABELS[l.table_name];
      const matchesModule = moduleFilter === ALL || tableInfo?.module === moduleFilter;
      const matchesAction = actionFilter === ALL || l.action === actionFilter;
      const matchesUser = userFilter === ALL || (l.performed_by_name ?? "Sistema") === userFilter;
      const day = l.created_at.slice(0, 10);
      const matchesFrom = !dateFrom || day >= dateFrom;
      const matchesTo = !dateTo || day <= dateTo;
      return matchesModule && matchesAction && matchesUser && matchesFrom && matchesTo;
    });
  }, [logs, moduleFilter, actionFilter, userFilter, dateFrom, dateTo]);

  const exportExcel = () => {
    const rows = filtered.map((l) => {
      const tableInfo = AUDIT_TABLE_LABELS[l.table_name] ?? { module: "—", label: l.table_name };
      return {
        fecha_hora: new Date(l.created_at).toLocaleString("es-CO"),
        usuario: l.performed_by_name ?? "Sistema",
        cargo: l.job_position_name ?? "—",
        rol: l.performed_by_role ? ROLE_LABELS[l.performed_by_role] : "—",
        modulo: tableInfo.module,
        funcionalidad: tableInfo.label,
        accion: AUDIT_ACTION_LABELS[l.action],
        detalle: detailFromRecord((l.new_data as Record<string, unknown>) ?? (l.old_data as Record<string, unknown>)),
      };
    });
    exportToExcel(
      "Log de auditoría",
      [
        { header: "Fecha y hora", key: "fecha_hora", width: 20 },
        { header: "Usuario", key: "usuario", width: 24 },
        { header: "Cargo", key: "cargo", width: 20 },
        { header: "Rol", key: "rol", width: 18 },
        { header: "Módulo", key: "modulo", width: 16 },
        { header: "Funcionalidad", key: "funcionalidad", width: 22 },
        { header: "Acción", key: "accion", width: 14 },
        { header: "Detalle", key: "detalle", width: 28 },
      ],
      rows,
      "log-auditoria",
      companyProfile
    );
  };

  const exportPdf = async (preview = false) => {
    await runPdfAction(() => generateAuditLogPdf(filtered, companyProfile), preview);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <History className="h-6 w-6" />
            Log de auditoría
          </h1>
          <p className="text-sm text-muted-foreground">
            Trazabilidad de quién realizó cada acción, cuándo, con qué cargo y en qué módulo.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportExcel} disabled={filtered.length === 0}>
            <Download className="h-4 w-4" />
            Exportar Excel
          </Button>
          <Button variant="outline" onClick={() => exportPdf()} disabled={filtered.length === 0}>
            <FileDown className="h-4 w-4" />
            Exportar PDF
          </Button>
          <Button variant="outline" onClick={() => exportPdf(true)} disabled={filtered.length === 0}>
            <Eye className="h-4 w-4" />
            Ver
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div>
            <CardTitle className="text-base">Registros</CardTitle>
            <CardDescription>{filtered.length} de {logs.length} eventos (últimos 500)</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select value={moduleFilter} onValueChange={setModuleFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Módulo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos los módulos</SelectItem>
                {modules.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={actionFilter} onValueChange={(v) => setActionFilter(v as AuditAction | "all")}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Acción" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todas las acciones</SelectItem>
                {Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={userFilter} onValueChange={setUserFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Usuario" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos los usuarios</SelectItem>
                {userOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full sm:w-40" />
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full sm:w-40" />
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay eventos que coincidan con los filtros.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha y hora</TableHead>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Módulo / Funcionalidad</TableHead>
                  <TableHead>Acción</TableHead>
                  <TableHead>Detalle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((log) => {
                  const tableInfo = AUDIT_TABLE_LABELS[log.table_name] ?? { module: "—", label: log.table_name };
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(log.created_at).toLocaleString("es-CO")}
                      </TableCell>
                      <TableCell className="font-medium">{log.performed_by_name ?? "Sistema"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{log.job_position_name ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {log.performed_by_role ? ROLE_LABELS[log.performed_by_role] : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {tableInfo.module} · {tableInfo.label}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            log.action === "insert" ? "success" : log.action === "delete" ? "destructive" : "warning"
                          }
                        >
                          {AUDIT_ACTION_LABELS[log.action]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {detailFromRecord((log.new_data as Record<string, unknown>) ?? (log.old_data as Record<string, unknown>))}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AuditLogPage;
