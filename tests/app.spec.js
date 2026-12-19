import { test, expect } from '@playwright/test';

// App-shell tests use a deliberately unreachable local Supabase endpoint injected
// by playwright.config.js. They exercise real routing/forms without creating
// demo accounts or writing data to the production project. Read-only list calls
// return empty sets so page rendering is deterministic and contains no fake rows.
test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );
});

test('LSP app home renders and navigates to customer login', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /book trusted local professionals/i })).toBeVisible();
  await page.getByRole('link', { name: /customer sign in/i }).click();
  await expect(page).toHaveURL(/#\/login\/customer$/);
  await expect(page.getByRole('heading', { name: 'Customer access' })).toBeVisible();
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
});

test('provider and admin login routes render role-specific forms', async ({ page }) => {
  await page.goto('/#/login/provider');
  await expect(page.getByRole('heading', { name: 'Service provider access' })).toBeVisible();
  await page.goto('/#/login/admin');
  await expect(page.getByRole('heading', { name: 'Administrator access' })).toBeVisible();
  await expect(page.getByText(/public registration is not available/i)).toBeVisible();
});

test('unauthenticated provider route redirects to provider login', async ({ page }) => {
  await page.goto('/#/provider/bookings');
  await expect(page).toHaveURL(/#\/login\/provider$/);
  await expect(page.getByRole('heading', { name: 'Service provider access' })).toBeVisible();
});

test('app login form rejects blank credentials before contacting Supabase', async ({ page }) => {
  await page.goto('/#/login/customer');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByText('Enter your email address and password.')).toBeVisible();
});

test('provider registration requires a real category selection', async ({ page }) => {
  await page.goto('/#/register/provider');
  await page.getByLabel('Full name').fill('E2E Provider');
  await page.getByLabel('Email address').fill('e2e-provider@example.invalid');
  await page.getByRole('textbox', { name: 'Password' }).fill('not-a-real-account');
  await page.getByLabel('Business / trading name').fill('E2E Provider');
  await page.getByRole('button', { name: /create provider account/i }).click();
  await expect(page.getByText(/choose a service category before creating a provider account/i)).toBeVisible();
});
