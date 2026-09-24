"use client";

import { useState } from "react";
import { Loader2, Save, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updatePatientProfile } from "@/app/actions/patient";

type Props = {
  patientId: string;
  name: string;
  age: string | null;
  diagnosis: string | null;
  history: string | null;
  onSaved: (next: {
    name: string;
    age: string | null;
    diagnosis: string | null;
    history: string | null;
  }) => void;
};

export function PatientProfileEditPanel({
  patientId,
  name,
  age,
  diagnosis,
  history,
  onSaved,
}: Props) {
  const [nome, setNome] = useState(name);
  const [idade, setIdade] = useState(age ?? "");
  const [diagnostico, setDiagnostico] = useState(diagnosis ?? "");
  const [historico, setHistorico] = useState(history ?? "");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await updatePatientProfile({
        patientId,
        name: nome,
        age: idade,
        diagnosis: diagnostico,
        history: historico,
      });
      if (!result.success || !result.patient) {
        toast.error(result.error || "Não foi possível salvar o cadastro.");
        return;
      }
      onSaved(result.patient);
      toast.success("Cadastro do paciente atualizado.");
    } catch (error) {
      console.error(error);
      toast.error("Erro ao salvar o cadastro.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-foreground">
          <UserRound className="h-5 w-5 text-primary" />
          Cadastro do paciente
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          Edite nome, idade e demais dados da ficha. Vale para pacientes criados na Evolui e
          para os importados de outra plataforma.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="patient-profile-name">Nome</Label>
              <Input
                id="patient-profile-name"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                minLength={2}
                maxLength={200}
                className="bg-card border-border text-foreground"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="patient-profile-age">Idade</Label>
              <Input
                id="patient-profile-age"
                value={idade}
                onChange={(e) => setIdade(e.target.value)}
                maxLength={40}
                placeholder="Ex.: 42 anos"
                className="bg-card border-border text-foreground"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="patient-profile-diagnosis">Diagnóstico / queixa principal</Label>
              <Input
                id="patient-profile-diagnosis"
                value={diagnostico}
                onChange={(e) => setDiagnostico(e.target.value)}
                maxLength={500}
                className="bg-card border-border text-foreground"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="patient-profile-history">Histórico clínico (resumo)</Label>
              <Textarea
                id="patient-profile-history"
                value={historico}
                onChange={(e) => setHistorico(e.target.value)}
                maxLength={8000}
                rows={6}
                className="bg-card border-border text-foreground"
              />
            </div>
          </div>
          <Button type="submit" disabled={saving} className="gap-2">
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Salvando…
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Salvar cadastro
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
