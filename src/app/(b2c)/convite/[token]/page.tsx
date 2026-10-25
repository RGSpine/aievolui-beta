import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";
import { previewMapInvite, redeemMapInviteForAuthUser } from "@/lib/b2c/professional-link";

type Props = { params: Promise<{ token: string }> };

export const metadata: Metadata = {
  title: `Convite · ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default async function ConviteProfissionalPage({ params }: Props) {
  const { token } = await params;
  const preview = await previewMapInvite(token);
  if (!preview) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-6">
        <h1 className="text-xl font-semibold text-foreground">Convite indisponível</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Este link expirou ou já foi usado. Peça um novo convite ao profissional.
        </p>
      </div>
    );
  }

  const authUser = await getB2cAuthUser();
  if (authUser) {
    await ensureB2cPatientAndPrimaryProfile(authUser);
    const linked = await redeemMapInviteForAuthUser(authUser.id, token);
    if (linked) redirect("/mapa-saude/vinculos");
  }

  const next = encodeURIComponent("/mapa-saude/vinculos");
  const convite = encodeURIComponent(token);
  return (
    <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-6">
      <h1 className="text-xl font-semibold text-foreground">Convite de {preview.professionalName}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Ao criar a conta, você fica vinculado a {preview.professionalName}. Nada é
        compartilhado sozinho: você escolhe cada relato, exame ou consulta.
      </p>
      <div className="mt-5 flex flex-col gap-2">
        <Link
          href={`/cadastro-paciente?convite=${convite}&redirect=${next}`}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
        >
          Criar conta
        </Link>
        <Link
          href={`/paciente/login?convite=${convite}&redirect=${next}`}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium text-foreground"
        >
          Já tenho conta
        </Link>
      </div>
    </div>
  );
}
