import type { CommandResult } from "@/lib/commands/types";

/**
 * Renderiza um CommandResult no formato do canal.
 * WhatsApp (Onda 2) implementa botões/listas; app devolve JSON.
 */
export type ChannelRenderOutput =
  | { format: "json"; body: CommandResult }
  | {
      format: "whatsapp_text";
      text: string;
      /** Placeholders para botões Confirmar/Ajustar/Descartar (Onda 2). */
      buttons?: Array<{ id: string; title: string }>;
    }
  | { format: "noop"; reason: string };

export interface ChannelRenderer {
  readonly channel: "app" | "whatsapp" | "telegram";
  render(result: CommandResult): ChannelRenderOutput | Promise<ChannelRenderOutput>;
}
