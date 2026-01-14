"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { updateUserProfile } from "@/app/actions/user";
import { PageHeader } from "@/components/ui/PageHeader";
import { toast } from "sonner";

// Mapeamento de profissões para conselhos profissionais (ordem alfabética)
const PROFESSION_COUNCIL_MAP: Record<string, string> = {
  "Cirurgião-Dentista": "CRO",
  "Enfermeiro": "COREN",
  "Fisioterapeuta": "CREFITO",
  "Fonoaudiólogo": "CREFONO",
  "Médico": "CRM",
  "Nutricionista": "CRN",
  "Profissional de Educação Física": "CREF",
  "Psicólogo": "CRP",
  "Terapeuta Ocupacional": "CREFITO",
  "Veterinário": "CRMV",
};

const PROFESSIONS = Object.keys(PROFESSION_COUNCIL_MAP);

export default function ProfilePage() {
  const { data: session } = useSession();
  const [isLoading, setIsLoading] = useState(false);
  
  const [profession, setProfession] = useState("");
  const [councilType, setCouncilType] = useState("");
  const [councilNumber, setCouncilNumber] = useState("");
  const [officeAddress, setOfficeAddress] = useState("");
  const [phone, setPhone] = useState("");

  // Carregar dados do perfil da sessão ao montar o componente
  useEffect(() => {
    if (session?.user) {
      setProfession(session.user.profession || "");
      setCouncilType(session.user.councilType || "");
      setCouncilNumber(session.user.councilNumber || "");
    }
  }, [session]);

  // Atualizar conselho automaticamente quando a profissão mudar
  const handleProfessionChange = (selectedProfession: string) => {
    setProfession(selectedProfession);
    const council = PROFESSION_COUNCIL_MAP[selectedProfession] || "";
    setCouncilType(council);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    setIsLoading(true);

    try {
      const result = await updateUserProfile({
        profession: profession || "",
        councilType: councilType || "",
        councilNumber: councilNumber || "",
      });

      if (result.success) {
        toast.success("Dados atualizados", {
          description: "Seu perfil foi atualizado com sucesso.",
        });
        // Atualizar sessão para refletir mudanças
        window.location.reload();
      } else {
        toast.error("Erro ao atualizar", {
          description: result.error || "Não foi possível atualizar o perfil.",
        });
      }
    } catch (error) {
      console.error("Erro ao salvar perfil:", error);
      toast.error("Erro ao atualizar", {
        description: "Ocorreu um erro inesperado. Tente novamente.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          <PageHeader title="Meu Perfil" />

          <Card className="bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="text-2xl text-slate-100">
                Dados Profissionais
              </CardTitle>
              <CardDescription className="text-slate-400">
                Essas informações serão usadas nos PDFs das evoluções. Todos os campos são opcionais.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Profissão */}
                <div className="space-y-2">
                  <Label htmlFor="profession" className="text-slate-300">
                    Profissão
                  </Label>
                  <select
                    id="profession"
                    value={profession}
                    onChange={(e) => handleProfessionChange(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-700 rounded-lg text-slate-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  >
                    <option value="">Selecione sua profissão (opcional)</option>
                    {PROFESSIONS.map((prof) => (
                      <option key={prof} value={prof}>
                        {prof}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Conselho Profissional (Preenchido automaticamente) */}
                <div className="space-y-2">
                  <Label htmlFor="councilType" className="text-slate-300">
                    Conselho Profissional
                  </Label>
                  <Input
                    id="councilType"
                    value={councilType}
                    readOnly
                    className="bg-slate-800 border-slate-700 text-slate-400 cursor-not-allowed"
                    placeholder="Será preenchido automaticamente"
                  />
                  <p className="text-xs text-slate-500">
                    Preenchido automaticamente baseado na profissão selecionada
                  </p>
                </div>

                {/* Número do Conselho */}
                <div className="space-y-2">
                  <Label htmlFor="councilNumber" className="text-slate-300">
                    Número do Conselho
                  </Label>
                  <Input
                    id="councilNumber"
                    type="text"
                    value={councilNumber}
                    onChange={(e) => setCouncilNumber(e.target.value)}
                    placeholder="Ex: 123456-F (opcional)"
                    className="bg-slate-950 border-slate-700 text-slate-100"
                  />
                </div>

                {/* Local de Atendimento */}
                <div className="space-y-2">
                  <Label htmlFor="officeAddress" className="text-slate-300">
                    Local de Atendimento
                  </Label>
                  <Input
                    id="officeAddress"
                    type="text"
                    value={officeAddress}
                    onChange={(e) => setOfficeAddress(e.target.value)}
                    placeholder="Ex: Rua Exemplo, 123 - São Paulo/SP (opcional)"
                    className="bg-slate-950 border-slate-700 text-slate-100"
                  />
                  <p className="text-xs text-slate-500">
                    Este campo será usado apenas no PDF. Não será salvo no banco de dados.
                  </p>
                </div>

                {/* Telefone */}
                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-slate-300">
                    Telefone/WhatsApp
                  </Label>
                  <Input
                    id="phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ex: (11) 98765-4321 (opcional)"
                    className="bg-slate-950 border-slate-700 text-slate-100"
                  />
                  <p className="text-xs text-slate-500">
                    Este campo será usado apenas no PDF. Não será salvo no banco de dados.
                  </p>
                </div>

                {/* Botão Salvar */}
                <div className="pt-4">
                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="w-full bg-sky-500 hover:bg-sky-600 h-12 text-lg"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      "Salvar Dados"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

