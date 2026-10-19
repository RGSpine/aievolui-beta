"use client";

import { useEffect, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  getShowcaseConversation,
  sendShowcaseInquiry,
  type ShowcaseChatMessage,
} from "@/app/actions/marketplace-showcase-profile";
import { Button } from "@/components/ui/button";
import { DualBookingCommand, type DualBookingView } from "@/components/b2c/DualBookingCommand";

export function ShowcaseConversation({ profileId }: { profileId: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ShowcaseChatMessage[]>([]);
  const [bookings, setBookings] = useState<DualBookingView[]>([]);
  const [body, setBody] = useState("");
  const [isPending, startTransition] = useTransition();
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    void getShowcaseConversation(profileId).then((result) => {
      if (!result.success) return;
      setMessages(result.messages);
      setBookings(result.bookings);
    });
  }, [open, profileId, reloadKey]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await sendShowcaseInquiry({ profileId, body });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setMessages((current) => [
        ...current,
        {
          id: `local-${Date.now()}`,
          author: "PATIENT",
          body: body.trim(),
          createdAt: new Date().toISOString(),
        },
      ]);
      setBody("");
      toast.success("Mensagem enviada. O profissional responde nesta conversa.");
    });
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="mt-4 min-h-[2.75rem]"
        onClick={() => setOpen(true)}
      >
        Conversar para marcar
      </Button>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm font-medium text-foreground">Conversar para marcar</p>
      <p className="text-sm text-muted-foreground">
        A mensagem chega para o profissional. Ele responde aqui. O comando abaixo marca a consulta na agenda dele e na sua.
      </p>
      <DualBookingCommand
        mode="patient"
        profileId={profileId}
        bookings={bookings}
        onChanged={() => setReloadKey((value) => value + 1)}
      />
      {messages.length > 0 ? (
        <ul className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
          {messages.map((message) => (
            <li key={message.id} className="text-sm">
              <p className="text-muted-foreground">
                {message.author === "PATIENT" ? "Você" : "Profissional"}
              </p>
              <p className="whitespace-pre-wrap text-foreground">{message.body}</p>
            </li>
          ))}
        </ul>
      ) : null}
      <form onSubmit={handleSubmit} className="space-y-2">
        <label htmlFor={`inquiry-${profileId}`} className="sr-only">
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
    </div>
  );
}
