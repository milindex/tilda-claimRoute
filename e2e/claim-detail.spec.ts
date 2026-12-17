import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './helpers';

test.describe('Claim detail and decisions', () => {
  test('shows claim sections and flag disclosure, then validates and approves a claim', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await loginAsAdmin(page);
    await page.goto('/claims/CLM-2026-0002');

    await expect(page.getByRole('heading', { level: 1, name: 'CLM-2026-0002' })).toBeVisible();
    await expect(page.getByText('Priya Raman').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Priority' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Review assistant' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Documents' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Decision history' })).toBeVisible();

    const flagButton = page.getByRole('button', { name: /Injury reported/ });
    await expect(flagButton).toHaveAttribute('aria-expanded', 'false');
    await flagButton.click();
    await expect(flagButton).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('INJURY_INDICATED')).toBeVisible();
    await expect(page.getByText('The claim states that someone was injured.')).toBeVisible();

    await page.getByRole('button', { name: 'Approve claim' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const amount = dialog.getByLabel('Approved amount (USD)');
    await amount.fill('999999');
    await dialog.getByRole('button', { name: 'Approve claim' }).click();
    await expect(
      dialog.getByText(/Approved amount cannot be more than the claimed amount/),
    ).toBeVisible();

    await amount.fill('5000');
    await dialog.getByRole('button', { name: 'Approve claim' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Decision recorded. Audit entry added.').first()).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'CLM-2026-0002' })).toBeFocused();

    const header = page.locator('section[aria-labelledby="claim-heading"]');
    await expect(header.getByText('Approved', { exact: true })).toBeVisible();
    const history = page.getByRole('list', { name: 'Decision history' });
    await expect(history.getByRole('heading', { name: 'Approved' })).toBeVisible();
    await expect(history).toContainText('$5,000');
  });

  test('requests information with required note validation, then marks it received', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await loginAsAdmin(page);
    await page.goto('/claims/CLM-2026-0002');

    await page.getByRole('button', { name: 'Request information' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Request information' }).click();
    await expect(dialog.getByText('Enter a note of at least 10 characters.')).toBeVisible();

    await dialog.getByLabel('Note').fill('Please send the repair invoice and photos.');
    await dialog.getByRole('button', { name: 'Request information' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page
        .locator('section[aria-labelledby="claim-heading"]')
        .getByText('Info requested', { exact: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Mark information received' }).click();
    const receiveDialog = page.getByRole('dialog');
    await receiveDialog.getByLabel('Note (optional)').fill('Invoice received by email.');
    await receiveDialog.getByRole('button', { name: 'Mark information received' }).click();
    await expect(receiveDialog).toBeHidden();
    await expect(
      page
        .locator('section[aria-labelledby="claim-heading"]')
        .getByText('In review', { exact: true }),
    ).toBeVisible();
  });

  test('shows not-found for a missing claim', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/claims/CLM-2026-9999');
    await expect(page.getByText('We could not find that claim.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Claim not found' })).toBeVisible();
  });
});
