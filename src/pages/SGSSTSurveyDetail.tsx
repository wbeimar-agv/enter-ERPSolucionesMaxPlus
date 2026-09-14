import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Pencil, Loader2 } from "lucide-react";
import { SurveyFormDialog } from "@/components/sgsst/survey-form-dialog";
import { SurveyQuestionEditor } from "@/components/sgsst/survey-question-editor";
import { SurveyRespondentsTab } from "@/components/sgsst/survey-respondents-tab";
import { SurveyResultsTab } from "@/components/sgsst/survey-results-tab";
import {
  CAN_MANAGE_SGSST,
  SGSST_AUDIENCE_LABELS,
  SGSST_STATUS_LABELS,
  type SgsstSurvey,
} from "@/lib/types";

const SGSSTSurveyDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [survey, setSurvey] = useState<SgsstSurvey | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const canManage = !!profile && roleAllows(profile, CAN_MANAGE_SGSST) && can(profile, "operacion", "sgsst", "create");

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const { data, error } = await supabase.from("sgsst_surveys").select("*").eq("id", id).maybeSingle();
    if (error || !data) {
      toast.error("No se pudo cargar la encuesta", { description: error?.message });
      setLoading(false);
      return;
    }
    setSurvey(data);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!survey) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">
        No se encontró la encuesta solicitada.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/sgsst/encuestas")}>
          <ArrowLeft className="h-4 w-4" />
          Volver a SGSST
        </Button>
        {canManage && (
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4" />
            Editar encuesta
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="font-display text-2xl font-semibold text-foreground">{survey.title}</h1>
              {survey.description && (
                <p className="mt-1 text-sm text-muted-foreground">{survey.description}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{SGSST_AUDIENCE_LABELS[survey.audience]}</Badge>
              <Badge variant={survey.status === "abierta" ? "success" : survey.status === "cerrada" ? "secondary" : "warning"}>
                {SGSST_STATUS_LABELS[survey.status]}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="preguntas">
        <TabsList className="flex-wrap">
          <TabsTrigger value="preguntas">Preguntas</TabsTrigger>
          <TabsTrigger value="destinatarios">Destinatarios</TabsTrigger>
          <TabsTrigger value="resultados">Resultados</TabsTrigger>
        </TabsList>
        <TabsContent value="preguntas" className="pt-4">
          <SurveyQuestionEditor surveyId={survey.id} canManage={canManage} />
        </TabsContent>
        <TabsContent value="destinatarios" className="pt-4">
          <SurveyRespondentsTab survey={survey} canManage={canManage} />
        </TabsContent>
        <TabsContent value="resultados" className="pt-4">
          <SurveyResultsTab survey={survey} />
        </TabsContent>
      </Tabs>

      <SurveyFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        survey={survey}
        onSaved={() => {
          load();
        }}
      />
    </div>
  );
};

export default SGSSTSurveyDetail;
