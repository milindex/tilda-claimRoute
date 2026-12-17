import { expect, test } from '@playwright/test';
import { loginAsAdmin, openQueue } from './helpers';

test.describe('Queue workspace', () => {
  test('loads the first page, supports search and clear, and shows summary figures', async ({
    page,
  }) => {
    await openQueue(page);

    await expect(page.getByText('Showing 1 to 25 of 120 claims')).toBeVisible();
    await expect(page.locator('a[data-row-link]')).toHaveCount(25);

    const summary = page.getByRole('region', { name: 'Queue summary' });
    await expect(summary).toContainText('Open claims');
    await expect(summary).toContainText('Open reserve');
    await expect(summary).toContainText('Investigation review');
    await expect(summary).toContainText('Oldest open');

    const search = page.getByRole('searchbox', { name: 'Search claims' });
    await search.fill('CLM-2026-0002');
    await expect(page.getByText('Showing 1 to 1 of 1 claims')).toBeVisible();
    await expect(page).toHaveURL(/q=CLM-2026-0002/);
    await expect(
      page.getByRole('link', { name: 'Open claim CLM-2026-0002 for Priya Raman' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(page.getByText('Showing 1 to 25 of 120 claims')).toBeVisible();
    await expect(search).toHaveValue('');
  });

  test('loads a deep-linked page and clamps an out-of-range page in the URL', async ({ page }) => {
    await loginAsAdmin(page);

    await page.goto('/queue?page=5');
    await expect(page.getByText('Showing 101 to 120 of 120 claims')).toBeVisible();
    await expect(page.locator('a[data-row-link]')).toHaveCount(20);
    await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0);

    await page.goto('/queue?page=999');
    await expect(page).toHaveURL(/page=5/);
    await expect(page.getByText('Showing 101 to 120 of 120 claims')).toBeVisible();
  });

  test('filters by status, shows the empty state, and clears filters', async ({ page }) => {
    await openQueue(page);

    await page.getByRole('button', { name: 'Status: All' }).click();
    await page
      .getByRole('listbox', { name: 'Status' })
      .getByRole('option', { name: 'In review' })
      .click();
    await page.keyboard.press('Escape');

    await expect(page.getByText('Showing 1 to 25 of 26 claims')).toBeVisible();
    await expect(page).toHaveURL(/status=IN_REVIEW/);

    const search = page.getByRole('searchbox', { name: 'Search claims' });
    await search.fill('zzzz-no-match');
    await expect(page.getByText('No claims match these filters.')).toBeVisible();
    await page.getByRole('status').getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByText('Showing 1 to 25 of 120 claims')).toBeVisible();
    await expect(page).toHaveURL(/\/queue$/);
  });

  test('paginates, resets page on sort, and syncs the toolbar sort with the URL', async ({
    page,
  }) => {
    await openQueue(page);

    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByText('Showing 26 to 50 of 120 claims')).toBeVisible();
    await expect(page).toHaveURL(/page=2/);

    await page.getByRole('button', { name: 'Page 5' }).click();
    await expect(page.getByText('Showing 101 to 120 of 120 claims')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();

    await page.getByRole('combobox', { name: 'Sort by' }).click();
    await page.getByRole('option', { name: 'Recently updated' }).click();
    await expect(page).toHaveURL(/sort=updated/);
    await expect(page).toHaveURL(/dir=desc/);
    await expect(page).not.toHaveURL(/page=/);
    await expect(page.getByText('Showing 1 to 25 of 120 claims')).toBeVisible();

    await page
      .getByRole('button', { name: 'Sort direction: descending. Switch to ascending.' })
      .click();
    await expect(page).toHaveURL(/sort=updated/);
    await expect(page).not.toHaveURL(/dir=/);
    await expect(
      page.getByRole('button', { name: 'Sort direction: ascending. Switch to descending.' }),
    ).toBeVisible();
  });

  test('renders claim cards instead of the table on mobile widths', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openQueue(page);

    await expect(page.getByText('Showing 1 to 25 of 120 claims')).toBeVisible();
    await expect(page.locator('table')).toHaveCount(0);
    await expect(page.locator('a[data-row-link]')).toHaveCount(25);
  });

  test('supports keyboard shortcuts for search, row navigation, and the shortcuts dialog', async ({
    page,
  }) => {
    await openQueue(page);
    await expect(page.getByText('Showing 1 to 25 of 120 claims')).toBeVisible();

    await page.keyboard.press('/');
    await expect(page.getByRole('searchbox', { name: 'Search claims' })).toBeFocused();

    await page.getByRole('heading', { level: 1, name: 'Claims queue' }).click();
    await page.keyboard.press('j');
    await expect(page.locator('a[data-row-link]').nth(0)).toBeFocused();
    await page.keyboard.press('j');
    await expect(page.locator('a[data-row-link]').nth(1)).toBeFocused();
    await page.keyboard.press('k');
    await expect(page.locator('a[data-row-link]').nth(0)).toBeFocused();

    await page.keyboard.press('Shift+Slash');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('runs the large 20,000-claim dataset through the worker with scale=large', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await loginAsAdmin(page);
    await page.goto('/queue?scale=large');

    await expect(page.getByText('Showing 1 to 25 of 20000 claims')).toBeVisible({
      timeout: 45_000,
    });
    await expect(page.locator('a[data-row-link]')).toHaveCount(25);

    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByText('Showing 26 to 50 of 20000 claims')).toBeVisible();
    await expect(page).toHaveURL(/scale=large/);
    await expect(page).toHaveURL(/page=2/);
  });
});
