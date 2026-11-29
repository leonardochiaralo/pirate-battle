import { expect, seedStorage, test } from './support';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Options' }).click();
});

test('saves the options and keeps them after a refresh', async ({ page }) => {
  await page.getByLabel('Game session time', { exact: true }).fill('90');
  await page.getByRole('button', { name: 'Increase Enemy spawn time' }).click();
  await page.getByLabel('Captain name').fill('Anne Bonny');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Options saved')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Game session time', { exact: true })).toHaveValue('90');
  await expect(page.getByLabel('Enemy spawn time', { exact: true })).toHaveValue('4');
  await expect(page.getByLabel('Captain name')).toHaveValue('Anne Bonny');
  await page.getByRole('link', { name: 'Main Menu' }).click();
  await expect(page.getByText('90 second battles · 4 second spawn interval')).toBeVisible();
});

for (const [label, value, message] of [
  ['Game session time', '59', 'at least 60'],
  ['Game session time', '181', 'at most 180'],
  ['Game session time', '90.5', 'whole number'],
  ['Game session time', '', 'must be a number'],
  ['Enemy spawn time', '0', 'at least 1'],
  ['Enemy spawn time', '-3', 'at least 1'],
  ['Enemy spawn time', '11', 'at most 10'],
] as const) {
  test(`rejects ${label} = "${value}"`, async ({ page }) => {
    const input = page.getByLabel(label, { exact: true });
    await input.fill(value);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await page.reload();
    await expect(page.getByLabel('Game session time', { exact: true })).toHaveValue('120');
    await expect(page.getByLabel('Enemy spawn time', { exact: true })).toHaveValue('3');
  });
}

test('falls back to defaults when stored options are corrupted', async ({ page }) => {
  await seedStorage(page, { options: { sessionSeconds: 5, spawnSeconds: 'x' } });
  await page.goto('/options');
  await expect(page.getByLabel('Game session time', { exact: true })).toHaveValue('120');
});
