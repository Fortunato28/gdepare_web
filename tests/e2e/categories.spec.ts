import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.use({ locale: 'en-GB', timezoneId: 'Europe/Belgrade' })

test('a new subcategory right from manual entry; archived categories leave the picker; delete moves expenses', async ({ page }) => {
  await page.goto('./')
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('Tennis lesson')
  await page.locator('#amount').fill('2000')
  await page.locator('.cat-tile').filter({ hasText: 'Training' }).click()
  await page.locator('.cat-tile').filter({ hasText: 'New subcategory' }).click()
  await page.getByRole('dialog').getByPlaceholder('Name').fill('Tennis')
  await page.getByRole('dialog').getByRole('button', { name: 'Create' }).click()
  await expect(page.locator('.cat-tile.selected')).toContainText('Tennis')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('.row').filter({ hasText: 'Tennis lesson' })).toContainText('Training')

  await page.goto('./#/categories')
  await page.locator('.card').filter({ hasText: 'Training' }).locator('.main').first().click()
  await page.locator('button.list-item').filter({ hasText: 'Tennis' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog').locator('select').selectOption({ label: '🏋️ Training' }).catch(() => {})
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.list-item').filter({ hasText: /^Tennis$/ })).toHaveCount(0)

  // Archive a top-level category: gone from the picker.
  await page.locator('.card').filter({ hasText: 'Pets' }).getByRole('button', { name: '✏️' }).click()
  await page.getByRole('dialog').getByText('Archived').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await page.goto('./#/add')
  await expect(page.locator('.cat-tile').filter({ hasText: 'Training' })).toBeVisible()
  await expect(page.locator('.cat-tile').filter({ hasText: /^🐾Pets$/ })).toHaveCount(0)
})

test('on a receipt: ✨ Auto decides again after my choice; statistics open the expenses of a category', async ({ page }) => {
  await page.route(/gdepare-relay/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: readFileSync('tests/fixtures/maxi_sample.json', 'utf8'), headers: { 'Access-Control-Allow-Origin': '*' } }))
  await page.route(/openfoodfacts|gdepare-catalog|currency-api/, (r) => r.fulfill({ status: 404, body: '' }))
  await page.clock.setFixedTime(new Date('2026-11-28T18:00:00+01:00'))
  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-photo.jpg')
  await page.locator('.row').getByText('Maxi').click()
  const salmon = page.locator('tr').filter({ hasText: 'Dimljeni losos' })
  await expect(salmon).toContainText('Fish & seafood')
  await salmon.locator('.chip').click()
  await page.getByRole('dialog').getByRole('button', { name: /‹/ }).click() // opens inside Groceries: back to all categories
  await page.getByRole('dialog').locator('.cat-tile').filter({ hasText: 'Electronics' }).click()
  await page.getByRole('dialog').locator('.cat-tile').filter({ hasText: 'All: Electronics' }).click()
  await expect(salmon).toContainText('Electronics')
  await salmon.locator('.chip').click()
  await page.getByRole('dialog').locator('.cat-tile').filter({ hasText: 'Auto' }).click()
  await expect(salmon).toContainText('Fish & seafood')
  await page.goto('./#/rules')
  await expect(page.getByText(/No rules yet/)).toBeVisible()

  await page.goto('./#/stats')
  await page.locator('.stat-block').filter({ hasText: 'By category' }).getByRole('button', { name: /Groceries/ }).click()
  await page.locator('.stat-block').filter({ hasText: 'All categories' }).getByRole('button', { name: /Fish & seafood/ }).click()
  await expect(page.locator('.row').filter({ hasText: 'Maxi' })).toContainText('1,389.95 RSD')
})

test('AI: a shop the dictionary doesn\'t know is asked about once (only with "Send shop names too")', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('gdepare.ai.provider', 'ANTHROPIC')
    localStorage.setItem('gdepare.ai.key', 'k')
    localStorage.setItem('gdepare.ai.sendShopNames', '1')
  })
  const body = JSON.parse(readFileSync('tests/fixtures/maxi_sample.json', 'utf8'))
  body.invoiceRequest.locationName = '1111111-Pietra'
  body.invoiceRequest.businessName = 'VINCERIJA DOO'
  body.invoiceRequest.items = [{ name: 'Mortadella e pistacchi', quantity: 1, unitPrice: 3078.88, totalPrice: 3078.88, gtin: null }]
  body.journal = ''
  await page.route(/gdepare-relay/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers: { 'Access-Control-Allow-Origin': '*' } }))
  await page.route(/openfoodfacts|gdepare-catalog|currency-api/, (r) => r.fulfill({ status: 404, body: '' }))
  const asked: string[] = []
  await page.route(/api\.anthropic\.com/, async (r) => {
    const b = r.request().postData() ?? ''
    asked.push(b)
    const text = b.includes('Shops:') ? '{"results":[{"i":0,"kind":"restaurant"}]}' : '{"results":[]}'
    await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ content: [{ type: 'text', text }] }) })
  })
  await page.clock.setFixedTime(new Date('2026-11-28T18:00:00+01:00'))
  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-photo.jpg')
  await page.locator('.row').getByText('Pietra').click()
  await expect(page.locator('tr').filter({ hasText: 'Mortadella' })).toContainText('Restaurants')
  expect(asked.filter((b) => b.includes('Shops:'))).toHaveLength(1)
  expect(asked.some((b) => b.includes('0. Pietra'))).toBe(true)
})

test('my correction on a tax-office product goes to the shared catalog; a name I typed never does', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gdepare.catalog.collector', 'https://collector.test'))
  const sent: string[] = []
  await page.route(/collector\.test/, async (r) => { sent.push(r.request().postData() ?? ''); await r.fulfill({ status: 200, contentType: 'application/json', body: '{"accepted":1}', headers: { 'Access-Control-Allow-Origin': '*' } }) })
  await page.route(/gdepare-relay/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: readFileSync('tests/fixtures/maxi_sample.json', 'utf8'), headers: { 'Access-Control-Allow-Origin': '*' } }))
  await page.route(/openfoodfacts|gdepare-catalog|currency-api/, (r) => r.fulfill({ status: 404, body: '' }))
  await page.clock.setFixedTime(new Date('2026-11-28T18:00:00+01:00'))
  await page.goto('./')
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('Gift for Marko')
  await page.locator('#amount').fill('500')
  await page.locator('.cat-tile').filter({ hasText: 'Gifts' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-photo.jpg')
  await page.locator('.row').getByText('Maxi').click()
  const salmon = page.locator('tr').filter({ hasText: 'Dimljeni losos' })
  await salmon.locator('.chip').click()
  await page.getByRole('dialog').locator('.cat-tile').filter({ hasText: 'Meat' }).click()
  await expect.poll(() => sent.length).toBeGreaterThan(0)
  const body = JSON.parse(sent[0])
  expect(body.items).toEqual([{ name: 'dimljeni losos slajs 100g/kom', gtin: '8600197193183', category: 'groceries.meat', origin: 'manual' }])
  expect(sent.join()).not.toContain('marko')
})
