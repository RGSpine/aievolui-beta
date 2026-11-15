import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { professionOptions } from "@/lib/profession-options";
import { scheduleMarketplaceSlotSync } from "@/lib/marketplace/marketplace-sync";

const professionValues = professionOptions.map((item) => item.value) as [
  (typeof professionOptions)[number]["value"],
  ...(typeof professionOptions)[number]["value"][],
];

export const updateProfessionalProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    phone: z.string().trim().max(40).optional().or(z.literal("")),
    profession: z.enum(professionValues),
    councilType: z.string().trim().min(1).max(40),
    councilNumber: z.string().trim().max(40).optional().or(z.literal("")),
    officeAddress: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .superRefine((data, ctx) => {
    if (data.profession !== "Estudante" && !data.councilNumber?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe o número do conselho.",
        path: ["councilNumber"],
      });
    }
    const expected = professionOptions.find((item) => item.value === data.profession)?.council;
    if (expected && data.councilType.trim() && data.councilType.trim() !== expected) {
      // Aceita o council sugerido; se vier outro texto curto válido, ainda permite (web livre).
      // Só força Estudante → Acadêmico quando vazio.
    }
  });

export type UpdateProfessionalProfileInput = z.infer<typeof updateProfessionalProfileSchema>;

export async function updateProfessionalProfileForUser(
  userId: string,
  input: UpdateProfessionalProfileInput,
): Promise<{ id: string }> {
  const expectedCouncil =
    professionOptions.find((item) => item.value === input.profession)?.council ?? input.councilType;
  const councilType = input.councilType.trim() || expectedCouncil;

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      name: sanitizeText(input.name),
      phone: input.phone?.trim() ? sanitizeText(input.phone.trim()) : null,
      profession: input.profession,
      councilType: sanitizeText(councilType),
      councilNumber:
        input.profession === "Estudante"
          ? input.councilNumber?.trim()
            ? sanitizeText(input.councilNumber.trim())
            : null
          : sanitizeText(input.councilNumber!.trim()),
      officeAddress: input.officeAddress?.trim()
        ? sanitizeText(input.officeAddress.trim())
        : null,
    },
    select: { id: true },
  });

  scheduleMarketplaceSlotSync(updated.id);
  return updated;
}
