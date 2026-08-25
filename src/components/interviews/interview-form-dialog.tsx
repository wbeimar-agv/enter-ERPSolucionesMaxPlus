import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Loader2 } from "lucide-react";
import {
  EDUCATION_LEVEL_LABELS,
  type City,
  type Department,
  type EducationLevel,
  type Employee,
  type InterviewType,
  type JobPosition,
  type Neighborhood,
} from "@/lib/types";

interface InterviewFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const NONE = "none";

export function InterviewFormDialog({ open, onOpenChange }: InterviewFormDialogProps) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [isExistingEmployee, setIsExistingEmployee] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [candidateDocument, setCandidateDocument] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [jobPositionId, setJobPositionId] = useState("");
  const [interviewTypes, setInterviewTypes] = useState<InterviewType[]>([]);
  const [interviewTypeId, setInterviewTypeId] = useState("");
  const [interviewDate, setInterviewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [experienceYears, setExperienceYears] = useState("");
  const [educationLevel, setEducationLevel] = useState<EducationLevel | "">("");
  const [salaryExpectation, setSalaryExpectation] = useState("");

  const [departments, setDepartments] = useState<Department[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [departmentId, setDepartmentId] = useState("");
  const [cityId, setCityId] = useState("");
  const [neighborhoodId, setNeighborhoodId] = useState("");

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    supabase
      .from("employees")
      .select("*")
      .eq("status", "activo")
      .order("full_name")
      .then(({ data }) => setEmployees(data ?? []));
    supabase
      .from("job_positions")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setJobPositions(data ?? []));
    supabase
      .from("interview_types")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setInterviewTypes(data ?? []));
    supabase
      .from("departments")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setDepartments(data ?? []));
  }, [open]);

  useEffect(() => {
    if (!departmentId) {
      setCities([]);
      return;
    }
    supabase
      .from("cities")
      .select("*")
      .eq("department_id", departmentId)
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setCities(data ?? []));
  }, [departmentId]);

  useEffect(() => {
    if (!cityId) {
      setNeighborhoods([]);
      return;
    }
    supabase
      .from("neighborhoods")
      .select("*")
      .eq("city_id", cityId)
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setNeighborhoods(data ?? []));
  }, [cityId]);

  const selectedEmployee = employees.find((e) => e.id === employeeId);

  useEffect(() => {
    if (selectedEmployee) {
      setCandidateName(selectedEmployee.full_name);
      setCandidateDocument(selectedEmployee.document_id);
      setCandidatePhone(selectedEmployee.phone ?? "");
      if (selectedEmployee.job_position_id) setJobPositionId(selectedEmployee.job_position_id);
    }
  }, [selectedEmployee]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const selectedPositionName = jobPositions.find((p) => p.id === jobPositionId)?.name ?? null;
    const { data, error } = await supabase
      .from("interviews")
      .insert({
        candidate_name: candidateName,
        candidate_document: candidateDocument || null,
        candidate_phone: candidatePhone || null,
        position_applied: selectedPositionName,
        job_position_id: jobPositionId || null,
        interview_type_id: interviewTypeId || null,
        employee_id: isExistingEmployee && employeeId ? employeeId : null,
        interview_date: interviewDate,
        interviewer_id: profile?.id,
        status: "en_progreso",
        experience_years: experienceYears ? Number(experienceYears) : null,
        education_level: educationLevel || null,
        salary_expectation: salaryExpectation ? Number(salaryExpectation) : null,
        residence_department_id: departmentId || null,
        residence_city_id: cityId || null,
        residence_neighborhood_id: neighborhoodId || null,
      })
      .select()
      .single();

    setSubmitting(false);
    if (error || !data) {
      toast.error("No se pudo crear la entrevista", { description: error?.message });
      return;
    }
    toast.success("Entrevista creada");
    onOpenChange(false);
    navigate(`/entrevistas/${data.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva entrevista</DialogTitle>
          <DialogDescription>
            Registra los datos del aspirante o selecciona un empleado activo para evaluar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={isExistingEmployee}
              onCheckedChange={(checked) => {
                setIsExistingEmployee(!!checked);
                if (!checked) setEmployeeId("");
              }}
            />
            Es un empleado activo (no un aspirante externo)
          </label>

          {isExistingEmployee && (
            <div className="space-y-2">
              <Label>Empleado</Label>
              <Select value={employeeId || NONE} onValueChange={(v) => setEmployeeId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un empleado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin seleccionar</SelectItem>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="candidate-name">Nombre completo</Label>
              <Input
                id="candidate-name"
                required
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="candidate-document">Documento</Label>
              <Input
                id="candidate-document"
                value={candidateDocument}
                onChange={(e) => setCandidateDocument(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="candidate-phone">Teléfono</Label>
              <Input id="candidate-phone" value={candidatePhone} onChange={(e) => setCandidatePhone(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Cargo aspirado</Label>
              <Select value={jobPositionId || NONE} onValueChange={(v) => setJobPositionId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el cargo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {jobPositions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo de entrevista</Label>
              <Select value={interviewTypeId || NONE} onValueChange={(v) => setInterviewTypeId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el tipo de entrevista" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {interviewTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="interview-date">Fecha de entrevista</Label>
              <Input
                id="interview-date"
                type="date"
                required
                value={interviewDate}
                onChange={(e) => setInterviewDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="experience-years">Años de experiencia</Label>
              <Input
                id="experience-years"
                type="number"
                min="0"
                step="0.5"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Nivel educativo</Label>
              <Select
                value={educationLevel || NONE}
                onValueChange={(v) => setEducationLevel(v === NONE ? "" : (v as EducationLevel))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el nivel educativo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {Object.entries(EDUCATION_LEVEL_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="salary-expectation">Aspiración salarial (COP)</Label>
              <Input
                id="salary-expectation"
                type="number"
                min="0"
                step="10000"
                value={salaryExpectation}
                onChange={(e) => setSalaryExpectation(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label>Lugar de residencia</Label>
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Departamento</Label>
                <Select
                  value={departmentId || NONE}
                  onValueChange={(v) => {
                    setDepartmentId(v === NONE ? "" : v);
                    setCityId("");
                    setNeighborhoodId("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Departamento" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Ciudad</Label>
                <Select
                  value={cityId || NONE}
                  onValueChange={(v) => {
                    setCityId(v === NONE ? "" : v);
                    setNeighborhoodId("");
                  }}
                  disabled={!departmentId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Ciudad" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {cities.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Barrio</Label>
                <Select
                  value={neighborhoodId || NONE}
                  onValueChange={(v) => setNeighborhoodId(v === NONE ? "" : v)}
                  disabled={!cityId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Barrio" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {neighborhoods.map((n) => (
                      <SelectItem key={n.id} value={n.id}>
                        {n.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Crear y aplicar entrevista
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
