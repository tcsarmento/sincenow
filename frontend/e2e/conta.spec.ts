import { expect, test } from '@playwright/test';
import {
  PASSWORD,
  chip,
  confirmEmail,
  createCounter,
  daysAgo,
  expectSynced,
  mailToken,
  newDevice,
  newEmail,
  signIn,
  signUp,
} from './helpers';

test.describe('conta e sincronização', () => {
  test('visitante cria conta, confirma o e-mail, aceita enviar os dados e outro aparelho recebe tudo', async ({ page }) => {
    const email = newEmail();
    await page.goto('/');
    await createCounter(page, 'Dias sem brigar', daysAgo(10));
    await page.getByRole('button', { name: 'Reiniciar contador' }).click();
    await page.getByRole('button', { name: 'Confirmar reinício agora' }).click();
    await page.getByRole('button', { name: '← Voltar' }).click();

    await signUp(page, email);
    await expect(page.getByText('Confirme seu e-mail').first()).toBeVisible();
    await expect(page.getByText('Enviar os dados deste aparelho para a conta?')).toBeVisible();

    // confirmar o e-mail não envia nada sem o consentimento
    await confirmEmail(page);
    await expect(chip(page)).toHaveText('Enviar dados?');

    await chip(page).click();
    await page.getByRole('button', { name: 'Enviar para a conta' }).click();
    await expectSynced(page);

    // outro aparelho: entra na mesma conta e recebe os contadores
    const other = await newDevice(page);
    const page2 = await other.newPage();
    await page2.goto('/');
    await expect(page2.getByText('Nenhum contador ainda')).toBeVisible();
    await signIn(page2, email);
    await expect(page2.getByRole('heading', { name: 'Conta', exact: true })).toBeVisible();
    await page2.getByRole('button', { name: '← Voltar' }).click();
    const card = page2.locator('.card', { hasText: 'Dias sem brigar' });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card.locator('strong')).toHaveText('0'); // o reset veio junto
    await other.close();
  });

  test('sem rede as mudanças esperam e sobem quando a conexão volta', async ({ page, context }) => {
    await page.goto('/');
    await signUp(page, newEmail());
    await confirmEmail(page);
    await expectSynced(page);

    await context.setOffline(true);
    await createCounter(page, 'Criado offline', daysAgo(2));
    await page.getByRole('button', { name: '← Voltar' }).click();
    await expect(chip(page)).toHaveText(/Sem conexão/, { timeout: 15_000 });
    await expect(chip(page)).toHaveText(/pendente/);

    await context.setOffline(false);
    await chip(page).click();
    await page.getByRole('button', { name: 'Sincronizar agora' }).click();
    await expect(page.getByText(/Última sincronização/)).toBeVisible();
    await page.getByRole('button', { name: '← Voltar' }).click();
    await expectSynced(page);
  });

  test('sair mantém os dados; excluir a conta volta a visitante e mantém os contadores', async ({ page }) => {
    const email = newEmail();
    await page.goto('/');
    await signUp(page, email);
    await confirmEmail(page);
    await createCounter(page, 'Fica no aparelho', daysAgo(4), 'CONTINUOUS');
    await page.getByRole('button', { name: '← Voltar' }).click();
    await expectSynced(page);

    // sair: os contadores continuam aqui
    await chip(page).click();
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(chip(page)).toHaveText('Entrar');
    await expect(page.locator('.card', { hasText: 'Fica no aparelho' })).toBeVisible();

    // entrar de novo na mesma conta: sem pedir consentimento
    await signIn(page, email);
    await expect(page.getByRole('heading', { name: 'Conta', exact: true })).toBeVisible();
    await expect(page.getByText('Enviar os dados deste aparelho')).toHaveCount(0);

    // excluir a conta: aviso claro, depois volta a visitante com os dados locais
    await page.getByRole('button', { name: 'Excluir minha conta' }).click();
    await expect(page.getByText('Essa cópia fica só neste aparelho e não é criptografada')).toBeVisible();
    await page.getByRole('button', { name: 'Excluir conta definitivamente' }).click();
    await expect(chip(page)).toHaveText('Entrar', { timeout: 15_000 });
    await expect(page.locator('.card', { hasText: 'Fica no aparelho' })).toBeVisible();

    // a conta não existe mais
    await signIn(page, email);
    await expect(page.getByRole('alert')).toContainText('E-mail ou senha incorretos');
  });

  test('recuperação de senha pelo link do e-mail', async ({ page }) => {
    const email = newEmail();
    await page.goto('/');
    await signUp(page, email);
    await page.getByRole('button', { name: 'Sair' }).click();

    await chip(page).click();
    await page.getByRole('button', { name: 'Esqueci minha senha' }).click();
    await page.getByLabel('E-mail').fill(email);
    await page.getByRole('button', { name: 'Enviar link' }).click();
    await expect(page.getByText('Se o e-mail estiver cadastrado')).toBeVisible();

    await page.goto(`/reset-password?token=${await mailToken('reset-password')}`);
    await page.getByLabel('Nova senha').fill('outra-senha-segura-456');
    await page.getByRole('button', { name: 'Criar nova senha' }).click();
    await expect(page.getByText('Senha alterada')).toBeVisible();

    await page.getByRole('main').getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel(/^Senha/).fill(PASSWORD); // a antiga não vale mais
    await page.getByRole('main').getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('E-mail ou senha incorretos');
    await page.getByLabel(/^Senha/).fill('outra-senha-segura-456');
    await page.getByRole('main').getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Conta', exact: true })).toBeVisible();
  });

  test('cadastro com senha fraca ou e-mail repetido mostra o erro em português', async ({ page }) => {
    const email = newEmail();
    await page.goto('/');
    await chip(page).click();
    await page.getByRole('button', { name: 'Criar uma conta' }).click();
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel(/^Senha/).fill('curta');
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('ao menos 10 caracteres');

    await page.getByLabel(/^Senha/).fill(PASSWORD);
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Conta', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Sair' }).click();

    await chip(page).click();
    await page.getByRole('button', { name: 'Criar uma conta' }).click();
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel(/^Senha/).fill(PASSWORD);
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Já existe uma conta com esse e-mail');
  });
});
