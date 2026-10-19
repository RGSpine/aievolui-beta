import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";
import { getHealthMapSnapshot } from "@/app/actions/b2c-health";
import { HealthMapClient } from "@/components/b2c/HealthMapClient";

export const metadata: Metadata = {
  title: `Mapa de Saúde · ${SITE_NAME}`,
  description:
    "Tarefas de saúde, resumos clínicos traduzidos, gravação de consultas e assistente pessoal.",
};

type Props = {
  searchParams?: Promise<{ agendado?: string; slot?: string }>;
};

/**
 * Dashboard B2C — Mapa de Saúde.
 * URL `/mapa-saude` (não `/dashboard`: path exclusivo do profissional B2B).
 */
export default async function MapaSaudePage({ searchParams }: Props) {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    redirect("/paciente/login?redirect=/mapa-saude");
  }

  await ensureB2cPatientAndPrimaryProfile(authUser);
  const snapshot = await getHealthMapSnapshot();
  if (!snapshot.success) {
    redirect("/paciente/login?redirect=/mapa-saude");
  }

  const params = searchParams ? await searchParams : {};

  return (
    <HealthMapClient
      snapshot={snapshot.data}
      justBooked={params.agendado === "1"}
      bookedSlotId={params.slot ?? null}
    />
  );
}
