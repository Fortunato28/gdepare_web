import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.use({ locale: 'en-GB', timezoneId: 'Europe/Belgrade' })

const MAXI = readFileSync('tests/fixtures/maxi_sample.json', 'utf8')
const RELAY = /gdepare-relay\.gdepare\.workers\.dev\/receipt/

/** The tax office (through the relay) answers with [status]; the sample Maxi receipt for 200. */
async function taxOffice(page: Page, status: number) {
  await page.unroute(RELAY)
  await page.route(RELAY, (route) => route.fulfill({
    status, contentType: status === 200 ? 'application/json' : 'text/plain', body: status === 200 ? MAXI : 'error',
    headers: { 'Access-Control-Allow-Origin': '*' },
  }))
}

test.beforeEach(async ({ page }) => {
  // The sample receipt is from 28 November 2026; the home screen shows the current month.
  await page.clock.setFixedTime(new Date('2026-11-28T18:00:00+01:00'))
})

test('a photo with a receipt QR from the photo library: saved, downloaded, items with VAT; the same receipt again is not a second expense', async ({ page }) => {
  await taxOffice(page, 200)
  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-photo.jpg')
  await expect(page.locator('.row').getByText('Maxi')).toBeVisible()
  await expect(page.locator('.month-card')).toContainText('3,078.88 RSD')
  await page.locator('.row').getByText('Maxi').click()
  await expect(page.getByText('Dimljeni losos slajs 100g/KOM')).toBeVisible()
  await expect(page.getByText('Payment: card')).toBeVisible()
  await expect(page.getByText('DELHAIZE SERBIA DOO BEOGRAD')).toBeVisible()
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(1)

  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-photo.jpg')
  await expect(page.getByText('This receipt was already scanned')).toBeVisible()
  await expect(page.locator('.row')).toHaveCount(1)
  await page.locator('.row').click()
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(2)
})

test('tax office unreachable: the receipt waits, then downloads; a bad link fails and can be tried again', async ({ page }) => {
  await taxOffice(page, 503)
  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-photo.jpg')
  await expect(page.getByText('waiting for download')).toBeVisible()
  await page.locator('.row').click()
  await expect(page.getByText('Last attempt: HTTP 503')).toBeVisible()
  await taxOffice(page, 400)
  await page.getByRole('button', { name: 'Download now' }).click()
  await expect(page.getByText('download failed')).toBeVisible()
  await taxOffice(page, 200)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('Dimljeni losos slajs 100g/KOM')).toBeVisible()
  await expect(page.getByText('download failed')).toHaveCount(0)
})

test('a photo without a QR code is saved as such', async ({ page }) => {
  await page.goto('./')
  await page.getByLabel('From photos').locator('input').setInputFiles('tests/fixtures/receipt-no-qr.jpg')
  await expect(page.getByText('Saved without QR')).toBeVisible()
  await expect(page.locator('.row').getByText('no QR')).toBeVisible()
})

test('the camera finds the QR, takes the picture by itself and goes back', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'a fake camera exists only in Chromium')
  await taxOffice(page, 200)
  await page.goto('./')
  await page.getByLabel('Scan a receipt').click()
  await expect(page.locator('.row').getByText('Maxi')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.camera')).toHaveCount(0)
})
