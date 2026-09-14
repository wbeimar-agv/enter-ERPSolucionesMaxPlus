import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SurveyFormDialog } from "@/components/sgsst/survey-form-dialog";
import { Plus, Search, Loader2, HardHat } from "lucide-react";
import {
  CAN_MANAGE_SGSST,
  SGSST_AUDIENCE_LABELS,
  SGSST_STATUS_LABELS,
  type SgsstAudience,
  type SgsstSurvey,
  type SgsstSurveyStatus,
} from "@/lib/types";

const STATUS_BADGE: Record<SgsstSurveyStatus, "success" | "warning" | "secondary"> = {
  borrador: "warning",
  abierta: "success",
  cerrada: "secondary",
};

const SGSST = () => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [surveys, setSurveys] = useState<SgsstSurvey[]>([]);
  const [search, setSearch] = useState("");
  const [audienceFilter, setAudienceFilter] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);

  const canManage = !!profile && roleAllows(profile, CAN_MANAGE_SGSST) && can(profile, "operacion", "sgsst", "create");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("sgsst_surveys")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      toast.error("No se pudieron cargar las encuestas", { description: error.message });
    }
    setSurveys((data ?? []) as SgsstSurvey[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = surveys.filter((s) => {
    const matchesSearch = !search || s.title.toLowerCase().includes(search.toLowerCase());
    const matchesAudience = audienceFilter === "all" || s.audience === audienceFilter;
    return matchesSearch && matchesAudience;
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <HardHat className="h-4 w-4" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-foreground">SGSST</h1>
            <p className="text-sm text-muted-foreground">
              Sistema de Gestión de Seguridad y Salud en el Trabajo — encuestas a empleados y clientes.
            </p>
          </div>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Buscar encuesta..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={audienceFilter} onValueChange={setAudienceFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las audiencias</SelectItem>
                  {(Object.keys(SGSST_AUDIENCE_LABELS) as SgsstAudience[]).map((a) => (
                    <SelectItem key={a} value={a}>
                      {SGSST_AUDIENCE_LABELS[a]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {canManage && (
              <Button onClick={() => setFormOpen(true)}>
                <Plus className="h-4 w-4" />
                Nueva encuesta
              </Button>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No hay encuestas registradas. {canManage ? "Crea la primera encuesta." : ""}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Encuesta</TableHead>
                  <TableHead>Audiencia</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Creada</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((s) => (
                  <TableRow
                    key={s.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/sgsst/encuestas/${s.id}`)}
                  >
                    <TableCell className="font-medium text-primary hover:underline">{s.title}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{SGSST_AUDIENCE_LABELS[s.audience]}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE[s.status]}>{SGSST_STATUS_LABELS[s.status]}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(s.created_at).toLocaleDateString("es-CO")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <SurveyFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={(newId) => navigate(`/sgsst/encuestas/${newId}`)}
      />
    </div>
  );
};

export default SGSST;
