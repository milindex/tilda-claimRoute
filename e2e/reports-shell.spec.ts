import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './helpers';

test.describe('Reports, quick search, and assistant', () => {
  test('renders reports sections and downloads the decisions CSV', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/reports');

    await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();
    await expect(page.getByText('Approval rate')).toBeVisible();
    await expect(page.getByText('Median hours to first decision')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Queue load' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Status', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Decisions, last 14 days' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Denial reasons' })).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download CSV' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^claimroute-decisions-\d{4}-\d{2}-\d{2}\.csv$/);
    const filePath = await download.path();
    expect(filePath).not.toBeNull();
    const content = readFileSync(filePath ?? '', 'utf8');
    expect(content.split('\r\n')[0]).toBe('Date,Approved,Denied,Rerouted,Info requested');
    expect(content.split('\r\n')).toHaveLength(15);
  });

  test('uses header quick search to open a claim and shows the streamed assistant', async ({
    page,
  }) => {
    await loginAsAdmin(page);

    const quickSearch = page.getByRole('combobox', { name: 'Quick search claims by ID or name' });
    await quickSearch.fill('Priya');
    await expect(page.getByRole('option').filter({ hasText: 'CLM-2026-0002' })).toBeVisible();
    await quickSearch.press('Enter');
    await expect(page).toHaveURL(/\/claims\/CLM-2026-0002$/);
    await expect(page.getByRole('heading', { level: 1, name: 'CLM-2026-0002' })).toBeVisible();

    const assistant = page.locator('section[aria-labelledby="assistant-heading"]');
    await expect(assistant.getByRole('heading', { name: 'Review assistant' })).toBeVisible();
    await expect(assistant.getByText('Simulated', { exact: true })).toHaveCount(0);
    await expect(
      assistant.getByText(
        "Rule-based summary built from this claim's flags, routing, and documents. No AI model is called.",
      ),
    ).toBeVisible();
    await expect(assistant.locator('div[aria-hidden="true"]')).toContainText(
      'Check the injury documentation with the specialist before any payment.',
      { timeout: 20_000 },
    );
  });
});
