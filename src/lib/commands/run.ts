import { ensureCommandHandlersRegistered } from "@/lib/commands/register-all";
import { dispatchCommand } from "@/lib/commands/router";
import type { CommandIntent, CommandResult } from "@/lib/commands/types";

/** Ponto único: registra handlers (idempotente) e despacha. */
export async function runCommand(params: {
  envelope: unknown;
  explicitIntent?: CommandIntent;
}): Promise<CommandResult> {
  ensureCommandHandlersRegistered();
  return dispatchCommand(params);
}
