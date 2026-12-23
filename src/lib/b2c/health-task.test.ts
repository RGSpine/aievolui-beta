import { test } from "node:test";
import assert from "node:assert/strict";
import { isTaskOverdue } from "./health-task";

const NOW = new Date("2026-12-21T12:00:00.000Z").getTime();

test("tarefa com data passada e aberta é atrasada", () => {
  assert.equal(
    isTaskOverdue(
      { isCompleted: false, scheduledTime: "2026-12-20T12:00:00.000Z" },
      NOW,
    ),
    true,
  );
});

test("tarefa concluída nunca atrasa, mesmo com data passada", () => {
  assert.equal(
    isTaskOverdue(
      { isCompleted: true, scheduledTime: "2026-12-20T12:00:00.000Z" },
      NOW,
    ),
    false,
  );
});

test("sem data ou data futura não atrasa", () => {
  assert.equal(isTaskOverdue({ isCompleted: false, scheduledTime: null }, NOW), false);
  assert.equal(
    isTaskOverdue(
      { isCompleted: false, scheduledTime: "2026-12-25T12:00:00.000Z" },
      NOW,
    ),
    false,
  );
});

test("data inválida não atrasa", () => {
  assert.equal(
    isTaskOverdue({ isCompleted: false, scheduledTime: "não é data" }, NOW),
    false,
  );
});
