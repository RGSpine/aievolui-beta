import { test, expect } from "@playwright/test";

/**
 * Segurança de acesso a exames (Playwright, contra app em execução).
 *
 * Prova:
 *   1) Usuário sem login → 401 (não recebe signed URL nem arquivo).
 *   2) Usuário autenticado não acessa exame de outro paciente (403/404).
 *   3) Signed URL de curta duração expira: o destino devolve 400/403/404
 *      depois que o TTL (60 s) passa.
 *
 * Requer `E2E_BASE_URL` (ou `E2E_EVOLUTION_BASE_URL`) apontando para a app
 * rodando com banco/Storage reais; `E2E_TEST_EMAIL`/`E2E_TEST_PASSWORD` para o
 * profissional; `E2E_OTHER_EXAM_ID` (ID de exame de outro paciente) para o
 * cenário 2. Sem essas variáveis, os testes são ignorados (skip), não falham.
 */
test.describe("Segurança de exames de pacientes", () => {
  test("1) sem login: /api/patient-exams/<id>/file devolve 401", async ({ request }) => {
    const res = await request.get(
      "/api/patient-exams/00000000-0000-4000-8000-000000000000/file",
      { failOnStatusCode: false },
    );
    expect(res.status()).toBe(401);
  });

  test("2) autenticado não acessa exame de outro paciente", async ({ page }) => {
    if (!process.env.E2E_TEST_EMAIL || !process.env.E2E_OTHER_EXAM_ID) {
      test.skip(true, "E2E_TEST_EMAIL / E2E_OTHER_EXAM_ID ausentes");
      return;
    }

    // O storageState do projeto (setup) já autentica o profissional.
    const res = await page.request.get(
      `/api/patient-exams/${process.env.E2E_OTHER_EXAM_ID}/file`,
      { failOnStatusCode: false, maxRedirects: 0 },
    );
    // 403 (sem direito) ou 404 (inexistente para o escopo) — nunca 200/302.
    expect([403, 404]).toContain(res.status());
  });

  test("3) signed URL expira após o TTL", async ({ page }) => {
    const examId = process.env.E2E_OWN_EXAM_ID;
    if (!process.env.E2E_TEST_EMAIL || !examId) {
      test.skip(true, "E2E_TEST_EMAIL / E2E_OWN_EXAM_ID ausentes");
      return;
    }

    // 1º pedido devolve 302 → signed URL de 60 s.
    const first = await page.request.get(`/api/patient-exams/${examId}/file`, {
      maxRedirects: 0,
      failOnStatusCode: false,
    });
    expect(first.status()).toBe(302);
    const signedUrl = first.headers()["location"];
    expect(signedUrl).toBeTruthy();

    // Antes do TTL, a signed URL responde.
    const fresh = await page.request.get(signedUrl, { failOnStatusCode: false });
    expect([200, 206]).toContain(fresh.status());

    // Espera o TTL (60 s) + margem e verifica que expirou.
    await page.waitForTimeout(65_000);
    const expired = await page.request.get(signedUrl, { failOnStatusCode: false });
    expect([400, 401, 403, 404]).toContain(expired.status());
  });
});
