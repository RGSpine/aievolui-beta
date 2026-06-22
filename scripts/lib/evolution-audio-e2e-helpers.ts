/** Re-export — helpers movidos para src/lib (cron + E2E internos). */
export {
  assertTranscriptionIfPresent,
  findStuckEvolutionJobs,
  pollJobUntilTerminal,
  proMaxAudioSeconds,
  record,
  resolveE2EUser,
  signInSupabaseForPlaywright,
  uploadWavToDirectStorage,
  type E2EUserContext,
  type StepResult,
} from "../../src/lib/evolution-audio-daily/e2e-helpers";
