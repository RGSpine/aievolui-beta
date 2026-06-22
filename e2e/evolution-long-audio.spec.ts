import { test, expect } from "@playwright/test";

test.describe("Nova Evolução — áudio longo (Playwright)", () => {
  test.beforeEach(async ({ page }) => {
    if (!process.env.E2E_TEST_EMAIL) {
      test.skip(true, "Credenciais E2E ausentes");
    }
  });

  test("dashboard carrega após login", async ({ page }) => {
    await page.goto("/dashboard/new-evolution");
    await expect(page).toHaveURL(/new-evolution/);
    await expect(page.getByText(/evolução|gravar|nova/i).first()).toBeVisible({
      timeout: 30_000,
    });
  });

  test("Safari iOS: MediaRecorder.isTypeSupported aceita mp4 ou webm", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "webkit", "Smoke Safari/WebKit only");
    const supported = await page.evaluate(() => {
      if (typeof MediaRecorder === "undefined") return [];
      const c = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"];
      return c.filter((m) => MediaRecorder.isTypeSupported(m));
    });
    expect(supported.length).toBeGreaterThan(0);
  });

  test("POST /api/uploads/sign rejeita anónimo", async ({ request }) => {
    const res = await request.post("/api/uploads/sign", {
      data: { kind: "audio", contentType: "audio/wav", sizeBytes: 1024 },
    });
    expect(res.status()).toBe(401);
  });

  test("upload sign + evolution com áudio sintético (mock MediaRecorder)", async ({
    page,
  }) => {
    await page.goto("/dashboard/new-evolution");

    await page.addInitScript(() => {
      const OriginalMR = window.MediaRecorder;
      class MockMediaRecorder {
        stream: MediaStream;
        mimeType = "audio/webm";
        state: RecordingState = "inactive";
        ondataavailable: ((ev: BlobEvent) => void) | null = null;
        onstop: (() => void) | null = null;
        constructor(stream: MediaStream) {
          this.stream = stream;
        }
        static isTypeSupported() {
          return true;
        }
        start() {
          this.state = "recording";
        }
        stop() {
          this.state = "inactive";
          const blob = new Blob([new Uint8Array(8000)], { type: "audio/webm" });
          this.ondataavailable?.({ data: blob } as BlobEvent);
          this.onstop?.();
        }
      }
      window.MediaRecorder = MockMediaRecorder as unknown as typeof MediaRecorder;
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext();
        const dest = ctx.createMediaStreamDestination();
        return dest.stream;
      };
    });

    // Injeta áudio curto via API (evita gravar 5 min no CI)
    const shortSec = 185;
    const result = await page.evaluate(async (durationSec) => {
      const signRes = await fetch("/api/uploads/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          kind: "audio",
          contentType: "audio/webm",
          sizeBytes: 4096,
        }),
      });
      if (!signRes.ok) return { ok: false, step: "sign", status: signRes.status };
      const signed = await signRes.json();
      const blob = new Blob([new Uint8Array(4096)], { type: "audio/webm" });
      const put = await fetch(signed.signedUrl, {
        method: "PUT",
        headers: { "Content-Type": signed.contentType },
        body: blob,
      });
      if (!put.ok) return { ok: false, step: "put", status: put.status };

      const fd = new FormData();
      fd.append("audioStoragePath", signed.path);
      fd.append("audioSizeBytes", String(blob.size));
      fd.append("audioDurationSec", String(durationSec));
      const evo = await fetch("/api/evolution", { method: "POST", body: fd, credentials: "same-origin" });
      const body = await evo.json().catch(() => ({}));
      return {
        ok: evo.status === 202 || evo.status === 200,
        step: "evolution",
        status: evo.status,
        async: body.async === true,
        jobId: body.jobId,
      };
    }, shortSec);

    expect(result.ok, JSON.stringify(result)).toBeTruthy();
    expect([200, 202]).toContain(result.status);
    if (shortSec >= 180) {
      expect(result.status).toBe(202);
      expect(result.async).toBe(true);
    }
  });
});
