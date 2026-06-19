import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatAudioLimitLabel,
  formatAudioLimitPhrase,
  getPlanLimits,
  maxAudioSecondsFromLimit,
  canUseAgendaIntake,
  canUseAgendaReports,
  canUseAgendaConfirmationColors,
  canUseAgendaFinanceProjection,
} from "./plan-limits";

describe("limites STARTER atualizados", () => {
  it("STARTER: 80 evoluções, 100 pacientes, 3 min de áudio", () => {
    const starter = getPlanLimits("STARTER");
    assert.equal(starter.maxEvolutions, 80);
    assert.equal(starter.maxPatients, 100);
    assert.equal(starter.maxAudioMinutes, 3);
    assert.equal(maxAudioSecondsFromLimit(starter.maxAudioMinutes), 180);
  });
});

describe("limites FREE atualizados", () => {
  it("FREE: 20 evoluções, 10 pacientes, 30s de áudio", () => {
    const free = getPlanLimits("FREE");
    assert.equal(free.maxEvolutions, 20);
    assert.equal(free.maxPatients, 10);
    assert.equal(free.maxAudioMinutes, 0.5);
    assert.equal(maxAudioSecondsFromLimit(free.maxAudioMinutes), 30);
  });

  it("formata áudio abaixo de 1 minuto em segundos", () => {
    assert.equal(formatAudioLimitLabel(0.5), "30 seg");
    assert.equal(formatAudioLimitPhrase(0.5), "30 segundos");
    assert.equal(formatAudioLimitLabel(3), "3 min");
    assert.equal(formatAudioLimitPhrase(3), "3 minutos");
  });
});

describe("agenda — gates por plano", () => {
  it("FREE não usa agendamento por áudio/foto nem relatórios", () => {
    assert.equal(canUseAgendaIntake("FREE"), false);
    assert.equal(canUseAgendaReports("FREE"), false);
  });

  it("STARTER usa agendamento por áudio/foto, não relatórios", () => {
    assert.equal(canUseAgendaIntake("STARTER"), true);
    assert.equal(canUseAgendaReports("STARTER"), false);
    assert.equal(canUseAgendaConfirmationColors("STARTER"), true);
    assert.equal(canUseAgendaFinanceProjection("STARTER"), true);
  });

  it("PRO usa agendamento e relatórios", () => {
    assert.equal(canUseAgendaIntake("PRO"), true);
    assert.equal(canUseAgendaReports("PRO"), true);
    assert.equal(canUseAgendaConfirmationColors("PRO"), true);
    assert.equal(canUseAgendaFinanceProjection("PRO"), true);
  });

  it("FREE não usa cores de confirmação na agenda", () => {
    assert.equal(canUseAgendaConfirmationColors("FREE"), false);
    assert.equal(canUseAgendaFinanceProjection("FREE"), false);
  });
});
