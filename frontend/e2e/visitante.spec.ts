import { expect, test } from '@playwright/test';
import { createCounter, daysAgo } from './helpers';

test.describe('visitante (sem conta)', () => {
  test('cria, reinicia, altera a data inicial e os dados persistem', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Nenhum contador ainda')).toBeVisible();

    await createCounter(page, 'Dias sem brigar', daysAgo(10));
    await expect(page.locator('.hero strong')).toHaveText('10');

    // reiniciar: pede confirmação e volta a zero
    await page.getByRole('button', { name: 'Reiniciar contador' }).click();
    await expect(page.getByText('não pode ser retroativo')).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar reinício agora' }).click();
    await expect(page.locator('.hero strong')).toHaveText('0');
    await expect(page.locator('.history li', { hasText: 'Reiniciado' })).toContainText('registrado neste dispositivo');

    // alterar a data inicial não mexe na contagem desde o reset e aparece no histórico
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.getByLabel('Data inicial', { exact: true }).fill(daysAgo(30));
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.locator('.hero strong')).toHaveText('0');
    await expect(page.locator('.history li', { hasText: 'Data inicial alterada' })).toBeVisible();

    // data futura é recusada
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.getByLabel('Data inicial', { exact: true }).fill(daysAgo(-1));
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByRole('alert')).toContainText('não pode estar no futuro');
    await page.getByRole('button', { name: 'Cancelar' }).click();

    // persiste depois de recarregar
    await page.reload();
    await expect(page.locator('.card', { hasText: 'Dias sem brigar' })).toBeVisible();
  });

  test('contador de meta mostra os dias restantes e o fuso fica travado na edição', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '+ Novo contador' }).click();
    await page.getByLabel('Nome', { exact: true }).fill('Viagem');
    await page.getByRole('combobox', { name: /^Tipo/ }).selectOption('TARGET');
    await page.getByLabel('Data inicial', { exact: true }).fill(daysAgo(5));
    await page.getByLabel('Data-alvo').fill(daysAgo(-40));
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page.locator('.hero strong')).toHaveText('40');
    await expect(page.locator('.hero span')).toHaveText('dias restantes');
    await expect(page.getByRole('button', { name: 'Reiniciar contador' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Editar' }).click();
    await expect(page.getByRole('combobox', { name: /^Fuso horário/ })).toBeDisabled();
    await expect(page.getByRole('combobox', { name: /^Tipo/ })).toBeDisabled();
  });

  test('excluir um contador exige confirmação', async ({ page }) => {
    await page.goto('/');
    await createCounter(page, 'Temporário', daysAgo(1), 'CONTINUOUS');
    await page.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByText('Apaga o contador e todo o histórico')).toBeVisible();
    await page.getByRole('button', { name: 'Excluir definitivamente' }).click();
    await expect(page.getByText('Nenhum contador ainda')).toBeVisible();
  });

  test('a tela cabe na largura do aparelho', async ({ page }) => {
    await page.goto('/');
    await createCounter(page, 'Um nome bem comprido para testar a quebra de linha no celular', daysAgo(3));
    await page.getByRole('button', { name: '← Voltar' }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
