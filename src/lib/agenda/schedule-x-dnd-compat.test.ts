import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  agendaDnDPluginHasV4Bridge,
  createAgendaDragAndDropPlugin,
} from "@/lib/agenda/schedule-x-dnd-compat";
import { createDragAndDropPlugin } from "@schedule-x/drag-and-drop";

describe("schedule-x-dnd-compat", () => {
  it("plugin free nu não tem startTimeGridDrag (API v4)", () => {
    const raw = createDragAndDropPlugin(15) as { startTimeGridDrag?: unknown };
    assert.equal(typeof raw.startTimeGridDrag, "undefined");
  });

  it("adapter expõe bridge v4 + handlers v3", () => {
    const plugin = createAgendaDragAndDropPlugin(15);
    assert.equal(agendaDnDPluginHasV4Bridge(plugin), true);
    assert.equal(plugin.name, "dragAndDrop");
  });
});
