import type { CommandHandler, CommandIntent } from "@/lib/commands/types";

const handlers = new Map<CommandIntent, CommandHandler>();

export function registerCommandHandler(
  intent: CommandIntent,
  handler: CommandHandler,
): void {
  handlers.set(intent, handler);
}

export function getCommandHandler(
  intent: CommandIntent,
): CommandHandler | undefined {
  return handlers.get(intent);
}

export function listRegisteredIntents(): CommandIntent[] {
  return [...handlers.keys()];
}

export function clearCommandHandlersForTests(): void {
  handlers.clear();
}
