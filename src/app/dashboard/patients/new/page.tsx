"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { createPatient } from "@/app/actions/patient";

const patientSchema = z.object({
  nome: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  idade: z.string().optional(),
  diagnostico: z.string().optional(),
  historico: z.string().optional(),
});

type PatientFormData = z.infer<typeof patientSchema>;

export default function NewPatientPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<PatientFormData>({
    resolver: zodResolver(patientSchema),
  });

  const onSubmit = async (data: PatientFormData) => {
    setIsSubmitting(true);

    try {
      // userId é obrigatório no schema, mas como MVP não exige auth, 
      // retornar erro se não houver sessão
      if (!session?.user?.id) {
        alert("É necessário estar logado para cadastrar pacientes.");
        setIsSubmitting(false);
        return;
      }

      const result = await createPatient({
        ...data,
        userId: session.user.id,
      });

      if (result.success) {
        alert("Paciente cadastrado com sucesso!");
        reset();
        router.push("/dashboard/patients");
      } else {
        alert(result.error || "Erro ao cadastrar paciente");
      }
    } catch (error) {
      alert("Erro ao cadastrar paciente");
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="mb-6">
          <Link href="/dashboard">
            <Button variant="ghost" className="mb-4">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Voltar
            </Button>
          </Link>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Novo Paciente
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Cadastre um novo paciente no sistema
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Informações do Paciente</CardTitle>
            <CardDescription>
              Preencha os dados do paciente. Campos marcados com * são obrigatórios.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              {/* Nome */}
              <div className="space-y-2">
                <Label htmlFor="nome">
                  Nome Completo <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="nome"
                  {...register("nome")}
                  placeholder="Ex: João Silva"
                  aria-invalid={errors.nome ? "true" : "false"}
                />
                {errors.nome && (
                  <p className="text-sm text-red-500">{errors.nome.message}</p>
                )}
              </div>

              {/* Idade */}
              <div className="space-y-2">
                <Label htmlFor="idade">Idade</Label>
                <Input
                  id="idade"
                  {...register("idade")}
                  placeholder="Ex: 45 anos"
                />
              </div>

              {/* Diagnóstico */}
              <div className="space-y-2">
                <Label htmlFor="diagnostico">Diagnóstico</Label>
                <Input
                  id="diagnostico"
                  {...register("diagnostico")}
                  placeholder="Ex: Hipertensão arterial"
                />
              </div>

              {/* Histórico */}
              <div className="space-y-2">
                <Label htmlFor="historico">Histórico Médico</Label>
                <Textarea
                  id="historico"
                  {...register("historico")}
                  placeholder="Descreva o histórico médico do paciente..."
                  rows={6}
                />
              </div>

              {/* Botões */}
              <div className="flex gap-4 pt-4">
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    "Salvar Paciente"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.back()}
                  disabled={isSubmitting}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

