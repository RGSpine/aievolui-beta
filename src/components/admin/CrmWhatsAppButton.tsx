"use client";

import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  buildCrmWhatsAppOutreachUrl,
  defaultCrmOutreachMessage,
} from "@/lib/crm/whatsapp-outreach";
import { addCrmConversationLog } from "@/app/actions/crm";

type Props = {
  phone: string | null | undefined;
  name?: string | null;
  planLabel?: string | null;
  /** Texto pré-preenchido (ex.: suggestedMessage do alerta). */
  message?: string | null;
  profileId?: string;
  /** Registrar OUTBOUND no CRM ao abrir. */
  logOnOpen?: boolean;
  size?: "default" | "sm" | "lg" | "icon";
  variant?: "default" | "outline" | "secondary" | "ghost";
  className?: string;
  label?: string;
};

export function CrmWhatsAppButton({
  phone,
  name,
  planLabel,
  message,
  profileId,
  logOnOpen = true,
  size = "default",
  variant = "default",
  className,
  label = "Abrir WhatsApp",
}: Props) {
  const text =
    message?.trim() ||
    defaultCrmOutreachMessage({ name, planLabel });

  const built = buildCrmWhatsAppOutreachUrl({ phone, text });

  const handleClick = async () => {
    if (!built.ok) {
      toast.error(built.reason);
      return;
    }

    window.open(built.url, "_blank", "noopener,noreferrer");

    if (logOnOpen && profileId) {
      const res = await addCrmConversationLog({
        profileId,
        channel: "WHATSAPP",
        direction: "OUTBOUND",
        content: `[wa.me aberto] ${text}`,
      });
      if (!res.success) {
        toast.message("WhatsApp aberto; não deu para registrar no CRM.");
      } else {
        toast.success("WhatsApp aberto — confirme o Enviar no app.");
      }
    } else {
      toast.success("WhatsApp aberto — confirme o Enviar no app.");
    }
  };

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={className}
      disabled={!built.ok}
      title={
        built.ok
          ? `Conversar com +${built.digits}`
          : "Cadastre o telefone/WhatsApp do profissional"
      }
      onClick={() => void handleClick()}
    >
      <MessageCircle className="h-4 w-4 mr-1.5" />
      {label}
    </Button>
  );
}
