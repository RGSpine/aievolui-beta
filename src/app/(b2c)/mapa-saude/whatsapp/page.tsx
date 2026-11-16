import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";
import { PatientMapChrome } from "@/components/b2c/PatientMapChrome";
import { WhatsappLinkPanel } from "@/components/b2c/WhatsappLinkPanel";

export const metadata: Metadata = {
  title: `WhatsApp · ${SITE_NAME}`,
  description:
    "Vincule seu WhatsApp ao mapa de saúde e converse com o agente AI.Evolui.",
};

export default async function MapaSaudeWhatsappPage() {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    redirect("/paciente/login?redirect=/mapa-saude/whatsapp");
  }
  await ensureB2cPatientAndPrimaryProfile(authUser);

  return (
    <PatientMapChrome>
      <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6">
        <header className="space-y-2">
          <h1 className="text-xl font-semibold text-foreground">
            WhatsApp da AI.Evolui
          </h1>
          <p className="text-sm text-muted-foreground">
            O WhatsApp é a mesma coisa que o app — só que por mensagem. Tudo o
            que você pedir lá aparece aqui, e vice-versa.
          </p>
        </header>

        <section className="rounded-2xl border border-border bg-card p-5">
          <WhatsappLinkPanel />
        </section>

        <section className="space-y-2 rounded-2xl border border-dashed border-border bg-muted/20 p-5 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">O que já funciona</p>
          <p>
            Perguntas operacionais (próximas vacinas, marcos, agenda),
            check-in e consultas. Áudio e fotos de exames entram nas próximas
            etapas.
          </p>
          <p>
            Emergência: se a mensagem indicar risco, o agente responde na hora
            com orientação de procurar atendimento — antes de qualquer análise.
          </p>
        </section>
      </div>
    </PatientMapChrome>
  );
}
