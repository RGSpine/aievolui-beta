import type { ChannelRenderer, ChannelRenderOutput } from "@/lib/channels/types";
import type { CommandResult } from "@/lib/commands/types";

/**
 * Stub Onda 2 — não envia nada à Cloud API.
 * Quando o webhook existir, traduz CommandResult → texto + botões.
 */
export const whatsappChannelRenderer: ChannelRenderer = {
  channel: "whatsapp",
  render(result: CommandResult): ChannelRenderOutput {
    if (result.kind === "draft") {
      return {
        format: "whatsapp_text",
        text: `${result.text}\n\nToque em Confirmar, Ajustar ou Descartar.`,
        buttons: [
          { id: `confirm:${result.nonce}`, title: "Confirmar" },
          { id: `adjust:${result.nonce}`, title: "Ajustar" },
          { id: `discard:${result.nonce}`, title: "Descartar" },
        ],
      };
    }
    if (result.kind === "error") {
      return { format: "whatsapp_text", text: result.text };
    }
    if (result.kind === "job") {
      return {
        format: "whatsapp_text",
        text: `${result.text}\n(Acompanhe o status no app.)`,
      };
    }
    return { format: "whatsapp_text", text: result.text };
  },
};
