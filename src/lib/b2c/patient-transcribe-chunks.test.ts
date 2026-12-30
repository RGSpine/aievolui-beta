import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_TRANSCRIBE_WINDOWS,
  planAudioWindows,
} from "./patient-transcribe-chunks";

const MB = 1024 * 1024;

test("arquivo vazio não gera janela", () => {
  assert.deepEqual(planAudioWindows(0), []);
});

test("consulta curta cabe numa única passada", () => {
  const windows = planAudioWindows(3 * MB);
  assert.equal(windows.length, 1);
  assert.deepEqual(windows[0], { start: 0, end: 3 * MB });
});

test("janelas são contíguas e cobrem todos os bytes", () => {
  const total = 12 * MB;
  const windows = planAudioWindows(total);
  assert.ok(windows.length > 1);
  assert.equal(windows[0]!.start, 0);
  assert.equal(windows[windows.length - 1]!.end, total);
  for (let i = 1; i < windows.length; i += 1) {
    assert.equal(windows[i]!.start, windows[i - 1]!.end);
    assert.ok(windows[i]!.end > windows[i]!.start);
  }
});

test("40 min (~15 MB em Opus) fica em poucas janelas, abaixo do teto", () => {
  const windows = planAudioWindows(15 * MB);
  assert.ok(windows.length >= 3 && windows.length <= 8);
  assert.ok(windows.length <= MAX_TRANSCRIBE_WINDOWS);
});

test("arquivo enorme não estoura o teto de janelas", () => {
  const windows = planAudioWindows(200 * MB);
  assert.equal(windows.length, MAX_TRANSCRIBE_WINDOWS);
  assert.equal(windows[windows.length - 1]!.end, 200 * MB);
});
