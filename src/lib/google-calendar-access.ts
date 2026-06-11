import { prisma } from "@/lib/prisma";
import { isPlatformOwnerEmail } from "@/lib/plan-limits";

/** Mensagem exibida na agenda enquanto a integração Google está em rollout restrito. */
export const GOOGLE_CALENDAR_INTEGRATION_ROLLOUT_MESSAGE =
  "A ligação com o Google Agenda ainda está em fase de testes internos. Em breve estará disponível para todos os profissionais.";

/** Enquanto o OAuth Google não estiver verificado em produção, só o dono da plataforma pode testar. */
export function canUseGoogleCalendarIntegration(email: string | null | undefined): boolean {
  return isPlatformOwnerEmail(email);
}

export async function isGoogleCalendarIntegrationEnabledForUser(
  userId: string,
): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });
  return canUseGoogleCalendarIntegration(user?.email);
}
