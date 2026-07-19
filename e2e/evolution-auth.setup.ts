import { test as setup } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const authFile = join(process.cwd(), "test-fixtures/evolution-e2e-auth.json");

setup("autenticar profissional E2E", async ({ page }) => {
  const email = process.env.E2E_TEST_EMAIL?.trim();
  const password = process.env.E2E_TEST_PASSWORD?.trim();

  if (!email || !password) {
    setup.skip(true, "E2E_TEST_EMAIL / E2E_TEST_PASSWORD ausentes");
    return;
  }

  await page.goto("/login");
  await page.getByLabel(/e-mail|email/i).fill(email);
  await page.getByLabel(/senha|password/i).fill(password);
  await page.getByRole("button", { name: /entrar|login|acessar/i }).click();

  await page.waitForURL(/\/dashboard/, { timeout: 60_000 });

  const dir = join(process.cwd(), "test-fixtures");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  await page.context().storageState({ path: authFile });
});
