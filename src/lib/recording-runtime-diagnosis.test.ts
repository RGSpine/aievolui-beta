import assert from "node:assert/strict";
import test from "node:test";
import { diagnoseRecordingRuntime } from "@/lib/recording-runtime-diagnosis";

const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const SAFARI_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1";
const DESKTOP =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

test("Chrome Android: 30–40 min com troca de app interrompendo", () => {
  const d = diagnoseRecordingRuntime(CHROME_ANDROID, false);
  assert.equal(d.profile, "chrome_android");
  assert.equal(d.backgroundBreaksCapture, true);
  assert.ok(d.recommendedMaxMinutes >= 30);
  assert.ok(d.recommendedMaxMinutes <= 40);
});

test("PWA Android recebe perfil próprio", () => {
  const d = diagnoseRecordingRuntime(CHROME_ANDROID, true);
  assert.equal(d.profile, "pwa_android");
});

test("Safari iOS é conservador (≤ 20 min)", () => {
  const d = diagnoseRecordingRuntime(SAFARI_IOS, false);
  assert.equal(d.profile, "safari_ios");
  assert.ok(d.recommendedMaxMinutes <= 20);
  assert.equal(d.backgroundBreaksCapture, true);
});

test("Desktop tolera background e teto é maior", () => {
  const d = diagnoseRecordingRuntime(DESKTOP, false);
  assert.equal(d.profile, "desktop");
  assert.equal(d.backgroundBreaksCapture, false);
  assert.ok(d.recommendedMaxMinutes >= 40);
});

test("summary nunca fica vazio", () => {
  for (const ua of [CHROME_ANDROID, SAFARI_IOS, DESKTOP]) {
    assert.ok(diagnoseRecordingRuntime(ua, false).summary.length > 20);
  }
});
