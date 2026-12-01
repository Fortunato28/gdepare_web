import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.use({ locale: 'en-GB', timezoneId: 'Europe/Belgrade' })

test('statistics: total, categories with drill-down, products, shops, heat map, biggest purchase', async ({ page }) => {
  await page.route(/gdepare-relay/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: readFileSync('tests/fixtures/maxi_sample.json', 'utf8'), headers: { 'Access-Control-Allow-Origin': '*' } }))
  await page.route(/openfoodfacts|gdepare-catalog|currency-api/, (r) => r.fulfill({ status: 404, body: '' }))
  await page.clock.setFixedTime(new Date('2026-11-28T18:00:00+01:00'))
  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-photo.jpg')
  await expect(page.locator('.row').getByText('Maxi')).toBeVisible()
  await page.getByRole('button', { name: 'Stats' }).click()
  await expect(page.locator('.month-card .total')).toContainText('3,078.88 RSD')
  await expect(page.getByText('November 2026')).toBeVisible()
  await expect(page.locator('.stat-block').filter({ hasText: 'Shops' })).toContainText('Maxi')
  await expect(page.locator('.stat-block').filter({ hasText: 'What you buy' })).toContainText('Dimljeni losos')
  await page.locator('.stat-block').filter({ hasText: 'By category' }).getByRole('button', { name: /Groceries/ }).click()
  await expect(page.getByRole('button', { name: /All categories/ })).toBeVisible()
  await expect(page.locator('.stat-block').filter({ hasText: 'All categories' })).toContainText('Fish & seafood')
  // 28 Nov 2026 16:01 Belgrade is a Saturday afternoon: one hot cell.
  await page.locator('.heat-cell[title="Sat 16:00"]').click()
  await expect(page.locator('.stat-block').filter({ hasText: 'When you spend' })).toContainText('3,078.88 RSD')
  await page.getByRole('button', { name: 'Year', exact: true }).click()
  await expect(page.locator('.stat-block').filter({ hasText: 'Spending over time' }).locator('.col')).toHaveCount(12)
  await page.locator('.stat-block').filter({ hasText: 'Biggest purchases' }).getByText('Maxi').click()
  await expect(page.getByText('DELHAIZE SERBIA DOO BEOGRAD')).toBeVisible()
})
