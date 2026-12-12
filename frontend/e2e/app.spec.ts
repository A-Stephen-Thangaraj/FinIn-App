import { test, expect } from '@playwright/test';

async function login(page: any, email: string) {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(email.split('@')[0].replace('.', '\\.')) }).click();
  await expect(page.getByLabel('Email')).toHaveValue(email);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u: URL) => !u.pathname.startsWith('/login'));
}

test('admin sees dashboard KPIs from real data', async ({ page }) => {
  await login(page, 'priya.raman@finin.example');
  await expect(page.getByText('Total Assets Under Management')).toBeVisible();
  await expect(page.getByText('$258.47M')).toBeVisible();
});

test('PM navigation is role-scoped and billing is blocked', async ({ page }) => {
  await login(page, 'david.rossi@finin.example');
  await expect(page.getByRole('heading', { name: 'Portfolio Manager' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Billing & Revenue' })).toHaveCount(0);
  await page.goto('/billing');
  await expect(page.getByText('Access restricted')).toBeVisible();
});

test('FinIn AI shows the answer and its sources, and explains failures', async ({ page }) => {
  // stubbed so the test never sends data to Gemini or needs a key
  let fail = false;
  await page.route('**/api/v1/ai/chat', (route) => route.fulfill(fail
    ? { status: 503, json: { detail: 'FinIn AI is not configured.' } }
    : { json: { text: 'Stubbed answer', sources: ['ims.FactAUM'], visuals: [
      { kind: 'kpi', title: 'Stub headline', unit: 'currency', labels: ['Total AUM'], series: [{ name: 'Value', data: [1500000] }] },
      { kind: 'bar', title: 'Stub chart', unit: 'currency', labels: ['PF1', 'PF2'], series: [{ name: 'AUM', data: [2, 1] }] }] } }));
  await login(page, 'priya.raman@finin.example');
  await page.goto('/finin-ai');
  await page.getByLabel('Message FinIn AI').fill('hello');
  await page.getByLabel('Send message').click();
  await expect(page.getByText('Stubbed answer')).toBeVisible();
  await expect(page.getByText('$1.50M')).toBeVisible();
  await expect(page.getByRole('figure').filter({ hasText: 'Stub chart' }).locator('canvas')).toBeVisible();
  await expect(page.getByText('ims.FactAUM')).toBeVisible();
  fail = true;
  await page.getByLabel('Message FinIn AI').fill('again');
  await page.getByLabel('Send message').click();
  await expect(page.getByRole('alert')).toHaveText('FinIn AI is not configured.');
});
