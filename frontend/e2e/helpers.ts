import { expect, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

export const PASSWORD = 'uma-senha-bem-longa-123';
const TZ = 'America/Sao_Paulo';

export const newEmail = () => `e2e-${crypto.randomUUID()}@example.com`;

/** Data (YYYY-MM-DD) de N dias atrás no fuso dos testes; negativo = futuro. */
export function daysAgo(n: number): string {
  const d = new Date(Date.now() - n * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** O backend em modo dev escreve os links dos e-mails no log (`[DEV MAIL]`). */
export async function mailToken(kind: 'verify-email' | 'reset-password'): Promise<string> {
  let token = '';
  await expect
    .poll(() => {
      const log = readFileSync('e2e/.backend.log', 'utf8');
      const all = [...log.matchAll(new RegExp(`${kind}\\?token=(\\S+)`, 'g'))];
      token = all.length ? all[all.length - 1][1] : '';
      return token;
    }, { timeout: 15_000 })
    .not.toBe('');
  return token;
}

export async function createCounter(page: Page, name: string, startDate: string, type?: string) {
  await page.getByRole('button', { name: '+ Novo contador' }).click();
  await page.getByLabel('Nome', { exact: true }).fill(name);
  if (type) await page.getByRole('combobox', { name: /^Tipo/ }).selectOption(type);
  await page.getByLabel('Data inicial', { exact: true }).fill(startDate);
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

export const chip = (page: Page) => page.locator('button.chip');

/** Cria a conta pela interface. Termina na tela de conta. */
export async function signUp(page: Page, email: string) {
  await chip(page).click(); // visitante: "Entrar"
  await page.getByRole('button', { name: 'Criar uma conta' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel(/^Senha/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Conta', exact: true })).toBeVisible();
}

/** Abre o link de verificação como se viesse do e-mail. */
export async function confirmEmail(page: Page) {
  await page.goto(`/verify-email?token=${await mailToken('verify-email')}`);
  await expect(page.getByText('E-mail confirmado!')).toBeVisible();
  await page.getByRole('button', { name: 'Ir para o app' }).click();
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await chip(page).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel(/^Senha/).fill(password);
  await page.getByRole('main').getByRole('button', { name: 'Entrar', exact: true }).click();
}

export async function expectSynced(page: Page) {
  await expect(chip(page)).toHaveText(/Sincronizado/, { timeout: 20_000 });
}

/** Contexto novo e vazio, como outro aparelho (mesmas opções do projeto de teste). */
export async function newDevice(page: Page): Promise<BrowserContext> {
  return page.context().browser()!.newContext({
    baseURL: 'http://localhost:15173',
    timezoneId: TZ,
    locale: 'pt-BR',
  });
}
