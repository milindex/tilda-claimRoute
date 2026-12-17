import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './helpers';

test.describe('Claim registration', () => {
  test('validates the form and keeps the user on /claims/new', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/claims/new');
    await expect(page.getByRole('heading', { level: 1, name: 'Register claim' })).toBeVisible();

    await page.getByRole('button', { name: 'Register claim' }).click();
    await expect(page.getByText("Enter the claimant's name (2 to 100 characters).")).toBeVisible();
    await expect(page.getByText('Policy ID must look like POL-123456.')).toBeVisible();
    await expect(page.getByText('Enter a description of 10 to 1000 characters.')).toBeVisible();
    await expect(page).toHaveURL(/\/claims\/new$/);
  });

  test('registers a claim, opens its detail page, and shows it in queue and quick search', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await loginAsAdmin(page);
    await page.goto('/queue');
    await expect(page.getByText('Showing 1 to 25 of 120 claims')).toBeVisible();

    await page.getByRole('link', { name: 'Register claim' }).click();
    await expect(page).toHaveURL(/\/claims\/new$/);

    await page.getByLabel('Claimant name').fill('E2E Tester');
    await page.getByLabel('Policy ID').fill('POL-777777');
    await page.getByLabel('Claimed amount (USD)').fill('1250');
    await page.getByLabel('Description').fill('E2E registered claim for a minor bumper dent.');
    await page.getByRole('button', { name: 'Register claim' }).click();

    await expect(page).toHaveURL(/\/claims\/CLM-2026-0121$/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1, name: 'CLM-2026-0121' })).toBeVisible();
    await expect(page.getByText('E2E Tester').first()).toBeVisible();
    const header = page.locator('section[aria-labelledby="claim-heading"]');
    await expect(header.getByText('Open', { exact: true })).toBeVisible();
    await expect(header.getByText('Fast track', { exact: true })).toBeVisible();

    const history = page.getByRole('list', { name: 'Decision history' });
    await expect(history.getByRole('heading', { name: 'Routed' })).toBeVisible();
    await expect(history.getByRole('heading', { name: 'Claim opened' })).toBeVisible();

    // In-memory store: navigate client-side (no full reload) so the new claim remains.
    const quickSearch = page.getByRole('combobox', { name: 'Quick search claims by ID or name' });
    await quickSearch.fill('E2E Tester');
    const option = page.getByRole('option').filter({ hasText: 'CLM-2026-0121' });
    await expect(option).toBeVisible();
    await option.click();
    await expect(page).toHaveURL(/\/claims\/CLM-2026-0121$/);

    await page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('link', { name: 'Queue' })
      .click();
    await expect(page).toHaveURL(/\/queue$/);
    await expect(page.getByText('Showing 1 to 25 of 121 claims')).toBeVisible();

    await page.getByRole('searchbox', { name: 'Search claims' }).fill('E2E Tester');
    await expect(page.getByText('Showing 1 to 1 of 1 claims')).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Open claim CLM-2026-0121 for E2E Tester' }),
    ).toBeVisible();
  });
});
