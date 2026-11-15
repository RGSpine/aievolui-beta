import { z } from "zod";
import { registerCommandHandler } from "@/lib/commands/registry";
import type { CommandResult } from "@/lib/commands/types";
import { searchAffiliateOffers } from "@/lib/commerce/affiliate/search-offers";
import { isAffiliateCompareEnabled } from "@/lib/commerce/affiliate/feature-flag";

const compareInputSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        kind: z.string().max(40).optional(),
      }),
    )
    .min(1)
    .max(20)
    .optional(),
  text: z.string().max(2000).optional(),
});

async function handleComparePrices(ctx: {
  envelope: { text?: string };
}): Promise<CommandResult> {
  if (!isAffiliateCompareEnabled()) {
    return {
      kind: "reply",
      text: "Comparador de preços por afiliados ainda não está ativo. Em breve: você envia a receita ou a lista e recebemos links das melhores ofertas (Amazon, Mercado Livre, Shopee, farmácias) — sem venda pela plataforma.",
      data: { feature: "commerce.compare_prices", enabled: false },
    };
  }

  const parsed = compareInputSchema.safeParse({
    text: ctx.envelope.text,
  });
  if (!parsed.success) {
    return {
      kind: "error",
      text: "Informe o nome do produto ou itens da receita.",
      status: 400,
    };
  }

  const queries =
    parsed.data.items?.map((item) => item.name) ??
    (parsed.data.text
      ? parsed.data.text
          .split(/[,;\n]/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 2)
          .slice(0, 10)
      : []);

  if (queries.length === 0) {
    return {
      kind: "error",
      text: "Nenhum item para buscar. Envie nomes separados por vírgula ou foto da receita (Onda 3).",
      status: 400,
    };
  }

  const offers = await searchAffiliateOffers({ queries });
  if (offers.length === 0) {
    return {
      kind: "reply",
      text: "Não encontramos ofertas configuradas ainda. Providers de afiliado estão em modo stub.",
      data: { offers: [] },
    };
  }

  const lines = offers.map(
    (o, i) =>
      `${i + 1}. ${o.title} — ${o.store} — R$ ${o.priceBrl.toFixed(2)} — ${o.affiliateUrl}`,
  );
  return {
    kind: "reply",
    text: `Melhores ofertas (links de afiliado; a compra é na loja):\n${lines.join("\n")}\n\n${offers[0]?.disclaimer ?? ""}`,
    data: { offers },
  };
}

export function registerCommerceHandlers(): void {
  registerCommandHandler("commerce.compare_prices", async (ctx) =>
    handleComparePrices(ctx),
  );
}
