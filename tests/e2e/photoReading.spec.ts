import { test, expect } from '@playwright/test'

test.use({ locale: 'en-GB', timezoneId: 'Europe/Belgrade' })

const ANSWER = JSON.stringify({
  shop: 'Kadinjača', company: 'DELHAIZE SERBIA DOO BEOGRAD', date: '2026-11-27', time: '15:39', total: '174.99', currency: 'RSD',
  items: [{ name: 'Slane perece Elephant 300g/KOM', quantity: '1', unitPrice: '174.99', total: '174.99' }],
})

test('a receipt without QR: the phone can\'t read it, the AI (own key) does; "Looks right" confirms it', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-28T18:00:00+01:00'))
  await page.addInitScript(() => {
    localStorage.setItem('gdepare.ai.provider', 'ANTHROPIC')
    localStorage.setItem('gdepare.ai.key', 'test-key')
    localStorage.setItem('gdepare.ai.readPhotos', '1')
  })
  // The recognition models can't be downloaded here: the AI is the fallback.
  await page.route(/tesseract\.js-data/, (r) => r.fulfill({ status: 404, body: '' }))
  const sent: string[] = []
  await page.route(/api\.anthropic\.com/, async (r) => {
    const body = r.request().postData() ?? ''
    sent.push(body)
    const text = body.includes('Read this receipt') ? ANSWER : '{"results":[{"i":0,"key":"groceries.sweets_snacks"}]}'
    await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text }] }) })
  })
  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-no-qr.jpg')
  await expect(page.locator('.row').getByText('Kadinjača')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.month-card')).toContainText('174.99 RSD')
  expect(sent.some((b) => b.includes('"type":"image"') && b.includes('image/jpeg'))).toBe(true)
  expect(sent.some((b) => b.includes('test-key'))).toBe(false) // the key goes in a header, not the body
  await page.locator('.row').getByText('Kadinjača').click()
  await expect(page.getByText(/Read from the photo/)).toBeVisible()
  await expect(page.getByText('Slane perece Elephant 300g/KOM')).toBeVisible()
  await page.getByRole('button', { name: 'Looks right' }).click()
  await expect(page.getByText(/Read from the photo/)).toHaveCount(0)
})
