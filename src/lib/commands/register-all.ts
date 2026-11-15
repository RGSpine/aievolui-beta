import { registerB2cHandlers } from "@/lib/commands/handlers/b2c";
import { registerB2bHandlers } from "@/lib/commands/handlers/b2b";
import { registerCommerceHandlers } from "@/lib/commands/handlers/commerce";
import { registerSystemHandlers } from "@/lib/commands/handlers/system";

let registered = false;

/** Idempotente — seguro chamar em rotas e testes. */
export function ensureCommandHandlersRegistered(): void {
  if (registered) return;
  registerSystemHandlers();
  registerB2cHandlers();
  registerB2bHandlers();
  registerCommerceHandlers();
  registered = true;
}

/** Só para testes unitários. */
export function resetCommandHandlersRegistrationForTests(): void {
  registered = false;
}
