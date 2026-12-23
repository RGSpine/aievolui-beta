"use client";

/**
 * Pedido opcional de feedback do profissional (aparece depois do 5º documento
 * gerado por IA). Inclui consentimento explícito e possibilidade de revogar.
 *
 * NADA aqui inventa dados: é a coleta real que alimenta a prova social do
 * site (só entra lá se o profissional consentir E o admin aprovar).
 */

import { useCallback, useEffect, useState } from "react";
import { Loader2, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  getMyFeedback,
  revokeFeedbackConsent,
  shouldShowFeedbackPrompt,
  submitFeedback,
} from "@/app/actions/feedback";
import { FEEDBACK_COMMENT_MAX_LENGTH } from "@/lib/feedback/social-proof";

const DISMISS_KEY = "aievolui:feedback-prompt-dismissed:v1";

export function FeedbackPromptDialog() {
  const [visible, setVisible] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [profession, setProfession] = useState("");
  const [city, setCity] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(true);

  const [existingStatus, setExistingStatus] = useState<string | null>(null);
  const [consented, setConsented] = useState(false);
  const [revoked, setRevoked] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const mine = await getMyFeedback();
        if (!mounted) return;
        if (mine.success && mine.feedback) {
          setExistingStatus(mine.feedback.status);
          setConsented(Boolean(mine.feedback.displayConsent));
          setRevoked(Boolean(mine.feedback.displayConsentRevokedAt));
          setChecking(false);
          return;
        }
        // Sem feedback ainda: checa se já bateu o 5º documento.
        const dismissed =
          typeof window !== "undefined" &&
          window.sessionStorage.getItem(DISMISS_KEY) === "1";
        if (dismissed) {
          setChecking(false);
          return;
        }
        const prompt = await shouldShowFeedbackPrompt();
        if (!mounted) return;
        if (prompt.show) setVisible(true);
      } catch {
        // silencioso: um pedido de feedback nunca quebra o dashboard
      } finally {
        if (mounted) setChecking(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const dismiss = useCallback(() => {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
    setVisible(false);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (rating === null) {
      toast.error("Escolha uma nota de 0 a 10.");
      return;
    }
    setSubmitting(true);
    const result = await submitFeedback({
      rating,
      comment: comment.slice(0, FEEDBACK_COMMENT_MAX_LENGTH),
      displayConsent: consent,
      profession: profession.trim(),
      city: city.trim(),
    });
    setSubmitting(false);
    if (result.success) {
      toast.success(
        consent
          ? "Obrigado! Seu depoimento entra em moderação antes de aparecer no site."
          : "Obrigado pelo feedback!",
      );
      setExistingStatus("PENDING");
      setConsented(consent);
      setVisible(false);
    } else {
      toast.error(result.error);
    }
  }, [rating, comment, consent, profession, city]);

  const handleRevoke = useCallback(async () => {
    setSubmitting(true);
    const result = await revokeFeedbackConsent();
    setSubmitting(false);
    if (result.success) {
      setConsented(false);
      setRevoked(true);
      toast.success("Consentimento revogado. Seu depoimento saiu do site.");
    } else {
      toast.error(result.error);
    }
  }, []);

  if (checking) return null;

  // Já respondeu e consentiu: mostra pequeno controle de revogação.
  if (existingStatus && consented && !revoked) {
    return (
      <div className="rounded-lg border border-border bg-card px-4 py-2 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
        <span>
          Seu depoimento está {existingStatus === "APPROVED" ? "publicado" : "em moderação"} no site.
        </span>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          onClick={() => void handleRevoke()}
          disabled={submitting}
        >
          {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
          Revogar exibição
        </Button>
      </div>
    );
  }

  if (!visible) return null;

  return (
    <Card className="border-primary/30 shadow-sm">
      <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Star className="h-4 w-4 text-primary" />
            Como está sendo usar a AI.Evolui?
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            Pedido opcional, só uma vez. Você decide se o seu depoimento pode
            aparecer no site.
          </p>
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 shrink-0"
          aria-label="Fechar pedido de feedback"
          onClick={dismiss}
        >
          <X className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-xs">Sua nota (0 a 10)</Label>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {Array.from({ length: 11 }, (_, n) => n).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                aria-label={`Nota ${n}`}
                aria-pressed={rating === n}
                className={`h-8 w-8 rounded-md border text-sm font-medium transition-colors ${
                  rating === n
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:border-primary/60"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label htmlFor="feedback-comment" className="text-xs">
            Comentário (opcional)
          </Label>
          <textarea
            id="feedback-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={FEEDBACK_COMMENT_MAX_LENGTH}
            rows={3}
            placeholder="O que você mais gosta? O que poderia melhorar?"
            className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="feedback-profession" className="text-xs">
              Profissão (opcional)
            </Label>
            <Input
              id="feedback-profession"
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
              maxLength={120}
              placeholder="Ex.: Fisioterapeuta"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="feedback-city" className="text-xs">
              Cidade (opcional)
            </Label>
            <Input
              id="feedback-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              maxLength={120}
              placeholder="Ex.: São Paulo"
              className="mt-1"
            />
          </div>
        </div>

        <label className="flex items-start gap-2 text-xs text-foreground/90">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4"
          />
          <span>
            Autorizo exibir meu depoimento com nome, profissão e cidade no site.
            Posso revogar essa autorização quando quiser.
          </span>
        </label>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={dismiss} disabled={submitting}>
            Agora não
          </Button>
          <Button size="sm" onClick={() => void handleSubmit()} disabled={submitting}>
            {submitting ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : null}
            Enviar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
