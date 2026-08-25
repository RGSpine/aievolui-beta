/**
 * One-shot: demove fichas clínicas fantasma (0 evoluções / sem dados clínicos)
 * para agendaOnly=true — somem de Pacientes; marcações na agenda mantêm-se.
 *
 * Uso:
 *   npx tsx scripts/demote-agenda-ghost-clinical-patients.ts
 *   npx tsx scripts/demote-agenda-ghost-clinical-patients.ts --dry-run
 *   npx tsx scripts/demote-agenda-ghost-clinical-patients.ts --userId=<uuid>
 */
import { demoteAgendaGhostClinicalPatients } from "../src/lib/agenda-ghost-clinical-cleanup";

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const userArg = args.find((a) => a.startsWith("--userId="));
  const userId = userArg?.slice("--userId=".length)?.trim() || undefined;

  const result = await demoteAgendaGhostClinicalPatients({ userId, dryRun });
  console.log(
    dryRun
      ? `[dry-run] ${result.patientIds.length} fantasma(s) elegíveis`
      : `Demovidos ${result.demoted} paciente(s) → agendaOnly`,
  );
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
