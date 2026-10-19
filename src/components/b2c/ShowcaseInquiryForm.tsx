"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { sendShowcaseInquiry } from "@/app/actions/marketplace-showcase-profile";
import { Button } from "@/components/ui/button";

export function ShowcaseInquiryForm({ profileId }: { profileId: string }) {
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await sendShowcaseInquiry({ profileId, body });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setBody("");
      setSent(true);
      toast.success("Mensagem enviada ao profissional.");
    });
  }

  if (sent) {
    return (
      <p className="mt-4 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground">
        Mensagem enviada. O profissional vê o pedido em Meu perfil.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-2">
      <label htmlFor={`inquiry-${profileId}`} className="text-sm font-medium text-foreground">
        Mensagem para agendar
      </label>
      <textarea
        id={`inquiry-${profileId}`}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={800}
        rows={3}
        required
        minLength={10}
        placeholder="Conte o dia ou o período em que você quer ser atendido."
        className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Button
        type="submit"
        disabled={isPending}
        className="min-h-[2.75rem] bg-clinical text-white hover:bg-clinical/90 hover:text-white"
      >
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        Enviar mensagem
      </Button>
    </form>
  );
}
