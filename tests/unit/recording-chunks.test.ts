import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  chooseSampleRate,
  encodeWavPcm16Mono,
  estimateWavBytes,
  LOW_RATE_THRESHOLD_SECONDS,
  resampleLinear,
  WAV_DEFAULT_SAMPLE_RATE,
  WAV_LOW_SAMPLE_RATE,
} from "../../src/lib/recording-assemble";
import {
  createIndexedDbChunkStore,
  createMemoryChunkStore,
  newRecordingSessionId,
} from "../../src/lib/recording-chunk-store";

describe("recording chunk store", () => {
  it("grava, ordena e remonta os chunks", async () => {
    const store = createMemoryChunkStore();
    const sessionId = newRecordingSessionId(1_700_000_000_000);
    await store.createSession({
      sessionId,
      healthProfileId: "patient:abc",
      mimeType: "audio/webm",
    });
    await store.appendChunk(sessionId, 0, new Blob([new Uint8Array([1, 2, 3])]));
    await store.appendChunk(sessionId, 1, new Blob([new Uint8Array([4, 5])]));

    const assembled = await store.assembleSession(sessionId);
    assert.notEqual(assembled, null);
    assert.equal(assembled!.blob.size, 5);
    assert.equal(assembled!.meta.chunkCount, 2);
    assert.equal(assembled!.meta.healthProfileId, "patient:abc");

    const bytes = new Uint8Array(await assembled!.blob.arrayBuffer());
    assert.deepEqual([...bytes], [1, 2, 3, 4, 5]);
  });

  it("não remonta sessão que perdeu o chunk inicial (cabeçalho EBML)", async () => {
    const store = createMemoryChunkStore();
    const sessionId = newRecordingSessionId();
    await store.createSession({ sessionId, healthProfileId: "s", mimeType: "audio/webm" });
    await store.appendChunk(sessionId, 4, new Blob([new Uint8Array([9])]));
    assert.equal(await store.assembleSession(sessionId), null);
  });

  it("prune descarta sessões inativas", async () => {
    const store = createMemoryChunkStore();
    const sessionId = newRecordingSessionId();
    await store.createSession({ sessionId, healthProfileId: "s", mimeType: "audio/webm" });
    await store.appendChunk(sessionId, 0, new Blob([new Uint8Array([1])]));
    assert.equal(await store.prune(-1), 1);
    assert.equal((await store.listSessions()).length, 0);
  });

  it("clearSession libera o espaço", async () => {
    const store = createMemoryChunkStore();
    const sessionId = newRecordingSessionId();
    await store.createSession({ sessionId, healthProfileId: "s", mimeType: "audio/webm" });
    await store.appendChunk(sessionId, 0, new Blob([new Uint8Array([1])]));
    await store.clearSession(sessionId);
    assert.equal((await store.listSessions()).length, 0);
    assert.equal(await store.assembleSession(sessionId), null);
  });

  it("indexedDb store expõe a interface completa", () => {
    const store = createIndexedDbChunkStore();
    assert.equal(store.backend, "indexeddb");
    for (const method of [
      "createSession",
      "appendChunk",
      "touchSession",
      "listSessions",
      "assembleSession",
      "clearSession",
      "prune",
    ] as const) {
      assert.equal(typeof store[method], "function");
    }
  });

  it("ids de sessão são únicos", () => {
    const ids = new Set(Array.from({ length: 50 }, () => newRecordingSessionId(1)));
    assert.equal(ids.size, 50);
  });
});

describe("montagem do áudio", () => {
  it("baixa para 8 kHz só em gravações longas", () => {
    assert.equal(chooseSampleRate(120), WAV_DEFAULT_SAMPLE_RATE);
    assert.equal(chooseSampleRate(LOW_RATE_THRESHOLD_SECONDS + 1), WAV_LOW_SAMPLE_RATE);
    assert.equal(chooseSampleRate(undefined), WAV_DEFAULT_SAMPLE_RATE);
  });

  it("gera WAV PCM16 mono com cabeçalho correto", async () => {
    const samples = new Float32Array(800);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.sin(i / 10) * 0.4;
    const blob = encodeWavPcm16Mono(samples, 8000);
    assert.equal(blob.size, 44 + 800 * 2);
    const view = new DataView(await blob.arrayBuffer());
    const ascii = (offset: number, length: number) =>
      Array.from({ length }, (_, i) => String.fromCharCode(view.getUint8(offset + i))).join("");
    assert.equal(ascii(0, 4), "RIFF");
    assert.equal(ascii(8, 4), "WAVE");
    assert.equal(view.getUint16(22, true), 1);
    assert.equal(view.getUint32(24, true), 8000);
    assert.equal(view.getUint16(34, true), 16);
  });

  it("reamostragem linear preserva a duração", () => {
    const input = new Float32Array(48_000);
    for (let i = 0; i < input.length; i += 1) input[i] = i / 48_000;
    const out = resampleLinear(input, 48_000, 16_000);
    assert.equal(out.length, 16_000);
    assert.ok(Math.abs(out[8_000] - 0.5) < Math.pow(10, -2));
  });

  it("WAV de 20 min a 8 kHz cabe em 25 MB", () => {
    assert.ok(estimateWavBytes(20 * 60, 8_000) <= 25 * 1024 * 1024);
  });
});
