/**
 * Testes do monitor de geração de áudio — `npm run test:audio-monitor`.
 * Só avaliação pura (sem DB). As regras mudam com o negócio; mantenha puro.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  AUDIO_MONITOR_FAIL_RATE_PCT,
  evaluateAudioMonitor,
  type AudioMonitorSnapshot,
} from "../src/lib/evolution-audio-monitor-rules.ts";

function snapshot(overrides: Partial<AudioMonitorSnapshot> = {}): AudioMonitorSnapshot {
  return {
    windowHours: 24,
    succeeded: 0,
    failed: 0,
    queued: 0,
    processing: 0,
    failRatePct: 0,
    stuck: [],
    failures: [],
    ...overrides,
  };
}

test("sem jobs: sem alerta", () => {
  const v = evaluateAudioMonitor(snapshot());
  assert.equal(v.alert, false);
  assert.deepEqual(v.reasons, []);
});

test("poucas falhas com sucessos normais: sem alerta", () => {
  const v = evaluateAudioMonitor(
    snapshot({ succeeded: 3, failed: 1, failRatePct: 25 }),
  );
  assert.equal(v.alert, false);
});

test("taxa de falha acima do limite com amostra suficiente: alerta", () => {
  const v = evaluateAudioMonitor(
    snapshot({ succeeded: 2, failed: 5, failRatePct: 71.4 }),
  );
  assert.equal(v.alert, true);
  assert.match(v.reasons.join(" "), new RegExp(`${AUDIO_MONITOR_FAIL_RATE_PCT}%`));
});

test("amostra pequena não dispara taxa", () => {
  const v = evaluateAudioMonitor(snapshot({ succeeded: 1, failed: 1, failRatePct: 50 }));
  assert.equal(v.alert, false);
});

test("nenhum sucesso com falhas: alerta", () => {
  const v = evaluateAudioMonitor(snapshot({ succeeded: 0, failed: 1, failRatePct: 100 }));
  assert.equal(v.alert, true);
  assert.match(v.reasons.join(" "), /nenhuma evolução/);
});

test("job preso: alerta", () => {
  const v = evaluateAudioMonitor(
    snapshot({
      succeeded: 9,
      queued: 1,
      stuck: [
        {
          jobId: "j1",
          status: "QUEUED",
          createdAt: new Date().toISOString(),
          ageMinutes: 420,
          email: "ab***@x.com",
        },
      ],
    }),
  );
  assert.equal(v.alert, true);
  assert.match(v.reasons.join(" "), /preso/);
});
