import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { QuoteFormDialog } from "@/components/clients/quote-form-dialog";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_QUOTES,
  QUOTE_STATUS_LABELS,
  type Client,
  type Quote,
} from "@/lib/types";
import { Loader2, Plus, FileSpreadsheet, Trash2 } from "lucide-react";

const STATUS_BADGE: Record<string, "success" | "warning" | "secondary" | "destructive"> = {
  borrador: "secondary",
  enviada: "warning",
  aprobada: "success",
  rechazada: "destructive",
  convertida: "success",
};

const Quotes = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Quote | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = profile ? CAN_MANAGE_QUOTES.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);

  const fetchData = async () => {
    setLoading(true);
    const [quotesRes, clientsRes] = await Promise.all([
      supabase.from("quotes").select("*").order("created_at", { ascending: false }),
      supabase.from("clients").select("*").order("name"),
    ]);
    if (quotesRes.error) {
      toast.error("No se pudieron cargar las cotizaciones", { description: quotesRes.error.message });
    } else {
      setQuotes(quotesRes.data ?? []);
    }
    setClients(clientsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("quotes").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar la cotización", { description: error.message });
    } else {
      toast.success("Cotización eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <FileSpreadsheet className="h-6 w-6" />
            Cotizaciones
          </h1>
          <p className="text-sm text-muted-foreground">
            Genera cotizaciones de servicios, envíalas al cliente para su firma y conviértelas en contrato.
          </p>
        </div>
        {canManage && (
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" />
            Nueva cotización
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cotizaciones registradas</CardTitle>
          <CardDescription>{quotes.length} registradas</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : quotes.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay cotizaciones registradas.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>N.º cotización</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Fecha emisión</TableHead>
                  <TableHead>Tarifa mensual</TableHead>
                  <TableHead>Estado</TableHead>
                  {canDelete && <TableHead className="w-10" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {quotes.map((q) => (
                  <TableRow
                    key={q.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/cotizaciones/${q.id}`)}
                  >
                    <TableCell className="font-medium">{q.quote_number || "Sin número"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {clientsMap.get(q.client_id) ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{q.issue_date}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {q.monthly_rate != null ? `$ ${q.monthly_rate.toLocaleString("es-CO")}` : "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE[q.status] ?? "secondary"}>
                        {QUOTE_STATUS_LABELS[q.status] ?? q.status}
                      </Badge>
                    </TableCell>
                    {canDelete && (
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(q);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <QuoteFormDialog open={formOpen} onOpenChange={setFormOpen} clients={clients} onSaved={fetchData} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar cotización?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Quotes;
