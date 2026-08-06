import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRescheduleItem, planSchedulingCommands } from "./scheduling-command-plan";
import { schedulingModelOutputSchema } from "./scheduling-intent-schema";

function model(input: unknown) {
  return schedulingModelOutputSchema.parse(input);
}

test("criar agrupa itens completos e descarta os sem horário", () => {
  const plan = planSchedulingCommands(
    model({
      action: "create",
      appointments: [
        { patientNameGuess: "Caio", dateExpression: "amanhã", timeExpression: "08:30" },
        { patientNameGuess: "Victor", dateExpression: "amanhã" },
      ],
      transcriptOrSummary: "Marque o Caio e o Victor amanhã",
      confidenceOverall: 0.9,
    }),
  );
  assert.equal(plan.action, "create");
  assert.equal(plan.create.length, 1);
  assert.equal(plan.create[0]!.patientNameGuess, "Caio");
  assert.equal(plan.hasWork, true);
});

test("léxico corrige create do modelo quando o áudio pede desmarcar", () => {
  const plan = planSchedulingCommands(
    model({
      action: "create",
      appointments: [{ patientNameGuess: "Ana", dateExpression: "amanhã" }],
      transcriptOrSummary: "Desmarque a Ana de amanhã",
      confidenceOverall: 0.8,
    }),
  );
  assert.equal(plan.action, "cancel");
  assert.equal(plan.cancel.length, 1);
  assert.equal(plan.create.length, 0);
});

test("léxico corrige create do modelo quando o áudio pede reagendar", () => {
  const plan = planSchedulingCommands(
    model({
      action: "create",
      appointments: [
        { patientNameGuess: "Ana", dateExpression: "sexta", timeExpression: "16h" },
      ],
      transcriptOrSummary: "Reagende a Ana para sexta às 16h",
      confidenceOverall: 0.8,
    }),
  );
  assert.equal(plan.action, "reschedule");
  assert.equal(plan.reschedule.length, 1);
  // date/time viraram destino porque o modelo não preencheu newDate/newTime.
  assert.equal(plan.reschedule[0]!.newDateExpression, "sexta");
  assert.equal(plan.reschedule[0]!.newTimeExpression, "16h");
  assert.equal(plan.reschedule[0]!.dateExpression, undefined);
  assert.equal(plan.reschedule[0]!.timeExpression, undefined);
});

test("itemAction permite áudio com operações mistas", () => {
  const plan = planSchedulingCommands(
    model({
      action: "cancel",
      appointments: [
        { itemAction: "cancel", patientNameGuess: "Ana", dateExpression: "amanhã" },
        {
          itemAction: "create",
          patientNameGuess: "Bruno",
          dateExpression: "sexta",
          timeExpression: "9h",
        },
        {
          itemAction: "reschedule",
          patientNameGuess: "Carla",
          newDateExpression: "quinta",
        },
      ],
      transcriptOrSummary: "Desmarque a Ana, agende o Bruno e remarque a Carla",
      confidenceOverall: 0.85,
    }),
  );
  assert.equal(plan.cancel.length, 1);
  assert.equal(plan.create.length, 1);
  assert.equal(plan.reschedule.length, 1);
});

test("remarcar sem destino não é executável", () => {
  const plan = planSchedulingCommands(
    model({
      action: "reschedule",
      appointments: [{ patientNameGuess: "Ana" }],
      transcriptOrSummary: "Remarque a Ana",
      confidenceOverall: 0.6,
    }),
  );
  assert.equal(plan.reschedule.length, 0);
  assert.equal(plan.hasWork, false);
});

test("desmarcar precisa apenas do nome", () => {
  const plan = planSchedulingCommands(
    model({
      action: "cancel",
      appointments: [{ patientNameGuess: "Ana" }],
      transcriptOrSummary: "Cancele a Ana",
      confidenceOverall: 0.8,
    }),
  );
  assert.equal(plan.cancel.length, 1);
  assert.equal(plan.hasWork, true);
});

test("action none ou ambiguous não gera trabalho", () => {
  for (const action of ["none", "ambiguous"]) {
    const plan = planSchedulingCommands(
      model({
        action,
        appointments: [
          { patientNameGuess: "Ana", dateExpression: "amanhã", timeExpression: "9h" },
        ],
        transcriptOrSummary: "conversa qualquer",
        confidenceOverall: 0.3,
      }),
    );
    assert.equal(plan.action, null, action);
    assert.equal(plan.hasWork, false, action);
  }
});

test("normalizeRescheduleItem preserva destino já explícito", () => {
  const item = normalizeRescheduleItem({
    patientNameGuess: "Ana",
    dateExpression: "amanhã",
    timeExpression: "14h",
    newDateExpression: "quinta",
    newTimeExpression: "16h",
  });
  assert.equal(item.dateExpression, "amanhã");
  assert.equal(item.newDateExpression, "quinta");
});

test("normalizeRescheduleItem não inventa destino quando não há nada", () => {
  const item = normalizeRescheduleItem({ patientNameGuess: "Ana" });
  assert.equal(item.newDateExpression, undefined);
  assert.equal(item.newTimeExpression, undefined);
});
