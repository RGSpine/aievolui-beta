import {
  classifyB2cOrchestratorRisk,
  emergencyReplyForPackage,
} from "@/lib/b2c/orchestrator-risk";
import { registerCommandHandler } from "@/lib/commands/registry";

export function registerSystemHandlers(): void {
  registerCommandHandler("system.emergency_r2", async (ctx) => {
    const decision = classifyB2cOrchestratorRisk(ctx.envelope.text ?? "");
    return {
      kind: "reply",
      text: emergencyReplyForPackage(decision.emergencyPackage),
    };
  });
}
