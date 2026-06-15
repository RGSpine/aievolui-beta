"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Send,
  Loader2,
  CheckCircle2,
  MessageSquareText,
  Bug,
  HelpCircle,
  AlertCircle,
  Lightbulb,
  Crown,
  MessageCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { sendFeedbackAction } from "@/app/actions/support";
import { getMyPlanLimits } from "@/app/actions/billing";
import {
  buildProSupportWhatsAppUrl,
  PRO_PRIORITY_SUPPORT_SLA_LABEL,
} from "@/lib/pro-priority-support";

const CATEGORIES = [
  { value: "feedback", label: "Feedback geral", icon: MessageSquareText, color: "text-blue-500" },
  { value: "bug", label: "Reportar problema", icon: Bug, color: "text-red-500" },
  { value: "duvida", label: "Dúvida", icon: HelpCircle, color: "text-green-600" },
  { value: "reclamacao", label: "Reclamação", icon: AlertCircle, color: "text-green-700 dark:text-green-500" },
  { value: "sugestao", label: "Sugestão", icon: Lightbulb, color: "text-emerald-500" },
] as const;

export default function SuportePage() {
  const [category, setCategory] = useState("feedback");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [planLoading, setPlanLoading] = useState(true);
  const [canUsePrioritySupport, setCanUsePrioritySupport] = useState(false);
  const [userName, setUserName] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    void getMyPlanLimits().then((r) => {
      if (r.success) {
        setCanUsePrioritySupport(r.canUsePrioritySupport === true);
        setUserName(r.userName ?? null);
        setUserEmail(r.userEmail ?? null);
      }
      setPlanLoading(false);
    });
  }, []);

  const whatsappUrl = useMemo(
    () =>
      buildProSupportWhatsAppUrl({
        userName,
        userEmail,
      }),
    [userName, userEmail],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;

    setIsSending(true);
    try {
      const result = await sendFeedbackAction({ category, subject, message });
      if (!result.success) {
        toast.error(result.error ?? "Erro ao enviar mensagem.");
        return;
      }
      setSent(true);
      toast.success("Mensagem enviada com sucesso!");
    } catch {
      toast.error("Erro de conexão. Tente novamente.");
    } finally {
      setIsSending(false);
    }
  };

  const handleReset = () => {
    setSent(false);
    setCategory("feedback");
    setSubject("");
    setMessage("");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            Suporte & Feedback
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            {canUsePrioritySupport
              ? "Como assinante PRO, você tem atendimento prioritário via WhatsApp. Também pode enviar mensagem por e-mail."
              : "Envie sua mensagem — dúvidas, sugestões, problemas ou elogios. Responderemos por e-mail."}
          </p>
        </div>

        {!planLoading && canUsePrioritySupport ? (
          <Card className="mb-6 border-2 border-green-600/40 bg-gradient-to-b from-green-50/80 to-white shadow-sm dark:border-green-500/35 dark:from-green-950/40 dark:to-slate-900">
            <CardHeader className="pb-3">
              <CardTitle className="flex flex-wrap items-center gap-2 text-slate-900 dark:text-slate-100">
                <Crown className="h-5 w-5 text-green-600 dark:text-green-400" aria-hidden />
                Suporte prioritário PRO
                <Badge className="border-green-500/30 bg-green-500/15 text-green-800 dark:text-green-300">
                  WhatsApp
                </Badge>
              </CardTitle>
              <CardDescription>
                Canal direto com a equipe. Compromisso de resposta {PRO_PRIORITY_SUPPORT_SLA_LABEL}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">
                Toque no botão abaixo para abrir o WhatsApp com uma mensagem pré-preenchida. Ideal para
                dúvidas urgentes, bugs em produção ou orientação personalizada.
              </p>
              <Button
                asChild
                className="w-full bg-[#25D366] text-white hover:bg-[#1ebe57] sm:w-auto"
              >
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="mr-2 h-4 w-4" aria-hidden />
                  Falar no WhatsApp (suporte PRO)
                </a>
              </Button>
            </CardContent>
          </Card>
        ) : null}

        {!planLoading && !canUsePrioritySupport ? (
          <Link href="/dashboard/upgrade?feature=priority-support" className="mb-6 block">
            <Card className="cursor-pointer border-2 border-dashed border-green-500/40 bg-gradient-to-b from-green-50/60 to-white transition-all hover:border-green-500/60 hover:shadow-md dark:from-green-950/20 dark:to-slate-900 dark:hover:border-green-500/50">
              <CardHeader className="pb-3">
                <CardTitle className="flex flex-wrap items-center gap-2 text-slate-900 dark:text-slate-100">
                  <Crown className="h-5 w-5 text-green-600 dark:text-green-400" aria-hidden />
                  Suporte prioritário PRO
                  <Badge className="border-green-500/30 bg-green-500/15 text-green-800 dark:text-green-300">
                    WhatsApp
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Resposta {PRO_PRIORITY_SUPPORT_SLA_LABEL}. Toque para conhecer e fazer upgrade.
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ) : null}

        {sent ? (
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="py-12 text-center space-y-6">
              <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto" />
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                Mensagem enviada!
              </h2>
              <p className="text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                Recebemos sua mensagem e responderemos o mais breve possível no seu e-mail.
                {canUsePrioritySupport
                  ? " Para assuntos urgentes, use também o WhatsApp prioritário acima."
                  : null}
              </p>
              <div className="flex gap-3 justify-center pt-4">
                <Button
                  onClick={handleReset}
                  variant="outline"
                  className="border-slate-300 dark:border-slate-700"
                >
                  Enviar outra mensagem
                </Button>
                <Link href="/dashboard">
                  <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                    Voltar ao Dashboard
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle className="text-slate-900 dark:text-slate-100">
                {canUsePrioritySupport ? "Enviar por e-mail" : "Como podemos ajudar?"}
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                {canUsePrioritySupport
                  ? "Alternativa ao WhatsApp para registros formais ou anexos longos"
                  : "Selecione a categoria e descreva sua mensagem"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <Label className="text-slate-700 dark:text-slate-300">Categoria</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CATEGORIES.map((cat) => {
                      const Icon = cat.icon;
                      const isSelected = category === cat.value;
                      return (
                        <button
                          key={cat.value}
                          type="button"
                          onClick={() => setCategory(cat.value)}
                          className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-all ${
                            isSelected
                              ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 ring-1 ring-blue-500/50"
                              : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800"
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${isSelected ? cat.color : ""}`} />
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="subject" className="text-slate-700 dark:text-slate-300">
                    Assunto *
                  </Label>
                  <Input
                    id="subject"
                    type="text"
                    required
                    placeholder="Resumo da sua mensagem"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:ring-blue-500"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="message" className="text-slate-700 dark:text-slate-300">
                    Mensagem *
                  </Label>
                  <textarea
                    id="message"
                    required
                    rows={6}
                    minLength={10}
                    placeholder="Descreva em detalhes..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-md border border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-y min-h-[120px]"
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mínimo de 10 caracteres
                  </p>
                </div>

                <Button
                  type="submit"
                  disabled={isSending || !subject.trim() || message.trim().length < 10}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white h-11"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Enviando...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Enviar Mensagem
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
