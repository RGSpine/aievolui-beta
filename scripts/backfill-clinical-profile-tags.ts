/**
 * Backfill do Perfil Clínico: resolve tags guarda-chuva nas evoluções de um user
 * e sincroniza Patient.diagnosis quando o ramo clínico mudar.
 *
 * Uso:
 *   npx tsx scripts/backfill-clinical-profile-tags.ts
 *   npx tsx scripts/backfill-clinical-profile-tags.ts --email=outro@email.com
 *   npx tsx scripts/backfill-clinical-profile-tags.ts --dry-run
 */
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";
import {
  resolvePrismaDatabaseUrl,
  resolvePrismaDirectUrl,
} from "../src/lib/prisma-db-url";
import {
  aggregateClinicalProfile,
  resolveCaseDefinitionLabel,
  resolveEvolutionClinicalTags,
} from "../src/lib/clinical-profile-tags";

dotenv.config();

if (process.env.DATABASE_URL?.trim()) {
  process.env.DATABASE_URL = resolvePrismaDatabaseUrl(process.env.DATABASE_URL);
}
if (process.env.DIRECT_URL?.trim()) {
  process.env.DIRECT_URL = resolvePrismaDirectUrl(process.env.DIRECT_URL);
}

const prisma = new PrismaClient();

const DEFAULT_EMAIL = "robertoguanaes@gmail.com";

function parseArgs(argv: string[]) {
  let email = DEFAULT_EMAIL;
  let dryRun = false;
  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
    if (arg.startsWith("--email=")) {
      email = arg.slice("--email=".length).trim().toLowerCase();
    }
  }
  return { email, dryRun };
}

function tagsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].map((t) => t.toLowerCase()).sort();
  const sb = [...b].map((t) => t.toLowerCase()).sort();
  return sa.every((t, i) => t === sb[i]);
}

async function main() {
  const { email, dryRun } = parseArgs(process.argv.slice(2));
  console.log(`\n🩺 Backfill Perfil Clínico → ${email}${dryRun ? " (dry-run)" : ""}\n`);

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true, plan: true },
  });

  if (!user) {
    console.error(`Usuário não encontrado: ${email}`);
    process.exit(1);
  }

  const patients = await prisma.patient.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      name: true,
      diagnosis: true,
      evolutions: {
        select: {
          id: true,
          date: true,
          tags: true,
          clinicalMeta: true,
          content: true,
        },
        orderBy: { date: "asc" },
      },
    },
  });

  const totalEvolutions = patients.reduce((n, p) => n + p.evolutions.length, 0);
  console.log(`User: ${user.email} (${user.id}) · plano ${user.plan}`);
  console.log(`Pacientes: ${patients.length} · Evoluções: ${totalEvolutions}\n`);

  let updatedEvolutions = 0;
  let unchanged = 0;
  let unresolved = 0;
  let patientsDiagnosisUpdated = 0;
  const tagHistogram: Record<string, number> = {};

  for (const patient of patients) {
    let latestCaseLabel: string | null = null;

    for (const evo of patient.evolutions) {
      const meta =
        evo.clinicalMeta &&
        typeof evo.clinicalMeta === "object" &&
        !Array.isArray(evo.clinicalMeta)
          ? (evo.clinicalMeta as Record<string, string | undefined>)
          : undefined;

      const nextTags = resolveEvolutionClinicalTags({
        clinicalMeta: meta,
        // Não passa diagnóstico da sessão no backfill — evita forçar o diagnóstico
        // atual do paciente em evoluções antigas antes de ler o content.
        storedPatientDiagnosis: patient.diagnosis,
        evolutionContent: evo.content,
      });

      const caseLabel = resolveCaseDefinitionLabel(meta, patient.diagnosis);
      if (caseLabel) latestCaseLabel = caseLabel;

      if (nextTags.length === 0) {
        unresolved += 1;
        if (!tagsEqual(evo.tags ?? [], [])) {
          // mantém tags existentes se a cascata não resolveu nada novo
          for (const t of evo.tags) {
            tagHistogram[t] = (tagHistogram[t] ?? 0) + 1;
          }
        }
        continue;
      }

      for (const t of nextTags) {
        tagHistogram[t] = (tagHistogram[t] ?? 0) + 1;
      }

      if (tagsEqual(evo.tags ?? [], nextTags)) {
        unchanged += 1;
        continue;
      }

      console.log(
        `  ${patient.name.slice(0, 28).padEnd(28)} ${evo.date.toISOString().slice(0, 10)}  ` +
          `[${(evo.tags ?? []).join("|") || "—"}] → [${nextTags.join("|")}]`,
      );

      if (!dryRun) {
        await prisma.evolution.update({
          where: { id: evo.id },
          data: { tags: nextTags },
        });
      }
      updatedEvolutions += 1;
    }

    if (latestCaseLabel) {
      const prev = resolveCaseDefinitionLabel(null, patient.diagnosis);
      if (prev !== latestCaseLabel) {
        console.log(
          `  ↳ Patient.diagnosis "${patient.name}": ${prev ?? "(vazio)"} → ${latestCaseLabel}`,
        );
        if (!dryRun) {
          await prisma.patient.update({
            where: { id: patient.id },
            data: { diagnosis: latestCaseLabel },
          });
        }
        patientsDiagnosisUpdated += 1;
      }
    }
  }

  // Snapshot pós-backfill (lê do banco se não dry-run; senão simula com tags resolvidas)
  let snapshotEvolutions: {
    tags: string[];
    clinicalMeta: unknown;
    content: string | null;
    date: Date;
  }[];

  if (dryRun) {
    snapshotEvolutions = patients.flatMap((p) =>
      p.evolutions.map((e) => {
        const meta =
          e.clinicalMeta &&
          typeof e.clinicalMeta === "object" &&
          !Array.isArray(e.clinicalMeta)
            ? (e.clinicalMeta as Record<string, string | undefined>)
            : undefined;
        const resolved = resolveEvolutionClinicalTags({
          clinicalMeta: meta,
          storedPatientDiagnosis: p.diagnosis,
          evolutionContent: e.content,
        });
        return {
          tags: resolved.length > 0 ? resolved : e.tags,
          clinicalMeta: e.clinicalMeta,
          content: e.content,
          date: e.date,
        };
      }),
    );
  } else {
    snapshotEvolutions = await prisma.evolution.findMany({
      where: { patient: { userId: user.id } },
      select: { tags: true, clinicalMeta: true, content: true, date: true },
    });
  }

  const profile = aggregateClinicalProfile(snapshotEvolutions);

  console.log("\n── Resumo ──");
  console.log(`Evoluções atualizadas: ${updatedEvolutions}`);
  console.log(`Sem mudança de tags:   ${unchanged}`);
  console.log(`Sem tag resolvida:     ${unresolved}`);
  console.log(`Patients.diagnosis:    ${patientsDiagnosisUpdated}`);
  console.log(`\nPerfil Clínico (top 5):`);
  for (const row of profile.topTags) {
    console.log(`  ${row.count.toString().padStart(3)}  ${row.tag}`);
  }
  console.log(
    `Foco: ${profile.mostFrequentTag ?? "—"} (mês: ${profile.monthTagCount} · total: ${profile.totalTags})`,
  );

  if (dryRun) {
    console.log("\n(dry-run: nenhuma escrita no banco)");
  } else {
    console.log("\n✅ Backfill concluído.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
