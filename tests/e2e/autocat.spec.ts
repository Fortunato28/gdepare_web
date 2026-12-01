import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.use({ locale: 'en-GB', timezoneId: 'Europe/Belgrade' })

test('a downloaded receipt gets categories by itself: dictionary, the catalog, Open Food Facts by barcode only', async ({ page }) => {
  await page.route(/gdepare-relay/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: readFileSync('tests/fixtures/maxi_sample.json', 'utf8'), headers: { 'Access-Control-Allow-Origin': '*' } }))
  await page.route(/gdepare-catalog.*products\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"format":1,"products":[{"name":"protein cookie uht 300ml/kom","category":"training.sports_nutrition"}]}' }))
  const asked: string[] = []
  await page.route(/openfoodfacts/, (r) => { asked.push(r.request().url()); return r.fulfill({ status: 404, body: '' }) })
  await page.clock.setFixedTime(new Date('2026-11-28T18:00:00+01:00'))
  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-photo.jpg')
  await page.locator('.row').getByText('Maxi').click()
  // Dictionary: smoked salmon -> Fish & seafood; buckwheat -> grains; catalog: the protein cookie.
  const salmon = page.locator('tr').filter({ hasText: 'Dimljeni losos' })
  await expect(salmon).toContainText('Fish & seafood')
  await expect(salmon).toContainText('✨')
  await expect(page.locator('tr').filter({ hasText: 'Protein cookie' })).toContainText('Sports nutrition')
  // Unknown to the dictionary and the catalog, with a barcode: Open Food Facts was asked by barcode only.
  expect(asked.every((u) => /\/product\/\d+\.json/.test(u))).toBe(true)
  await page.goto('./#/inbox')
  await expect(page.getByText(/Products without a category/)).toHaveCount(0)
})

test('manual expense with ✨ Auto: "Pivo Jelen" goes to Alcohol by the dictionary', async ({ page }) => {
  await page.goto('./')
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('Pivo Jelen')
  await expect(page.getByText(/Alcohol/).first()).toBeVisible()
  await page.locator('#amount').fill('150')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('.row').filter({ hasText: 'Pivo Jelen' })).toContainText('Groceries')
})
