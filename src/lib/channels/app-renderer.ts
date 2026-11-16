import type { ChannelRenderer, ChannelRenderOutput } from "@/lib/channels/types";
import type { CommandResult } from "@/lib/commands/types";

export const appChannelRenderer: ChannelRenderer = {
  channel: "app",
  render(result: CommandResult): ChannelRenderOutput {
    return { format: "json", body: result };
  },
};
