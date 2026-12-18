import { expect, test } from '@playwright/test';
import { loginAsAdmin } from './helpers';

test.describe('Auth and shell', () => {
  test('redirects unauthenticated users to login with the requested next path', async ({
    page,
  }) => {
    await page.goto('/queue?page=5');
    await expect(page).toHaveURL(/\/login\?next=/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect(new URL(page.url()).searchParams.get('next')).toBe('/queue?page=5');
  });

  test('shows an error for invalid credentials and stays on login', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByText('Super Admin')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
    await page.getByLabel('Username').fill('admin');
    await page.getByLabel('Password').fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('#login-error')).toContainText('Invalid username or password.');
    await expect(page).toHaveURL(/\/login/);
  });

  test('signs in as admin, shows dashboard and footer metadata, and signs out', async ({
    page,
  }) => {
    await loginAsAdmin(page);

    await expect(page.getByText('Super Admin')).toBeVisible();
    await expect(page.locator('footer')).toContainText('ClaimRoute v0.1.0');
    await expect(page.locator('footer')).toContainText('Status:');
    await expect(page.locator('footer')).toContainText('Operational');
    await expect(page.locator('footer')).toContainText('Current time:');
    await expect(page.locator('footer')).not.toContainText('All data is fictional.');
    await expect(page.getByText('Simulated data for demonstration')).toHaveCount(0);
    await expect(page.getByText('Simulated', { exact: true })).toHaveCount(0);

    await expect(page.getByRole('link', { name: 'Open claims queue' })).toHaveAttribute(
      'href',
      '/queue',
    );
    await expect(page.getByRole('link', { name: 'Register claim' })).toHaveAttribute(
      'href',
      '/claims/new',
    );
    await expect(page.getByRole('link', { name: 'View reports' })).toHaveAttribute(
      'href',
      '/reports',
    );

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
