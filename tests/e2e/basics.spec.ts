import { test, expect, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'
import { readFileSync } from 'node:fs'

test.use({ locale: 'en-GB', timezoneId: 'Europe/Belgrade' })

/** Waits until the app has written every change to storage, then loads the page (as closing and reopening the app). */
async function go(page: Page, url: string) {
  await page.evaluate(() => (window as unknown as { gdepareSaved?: () => Promise<void> }).gdepareSaved?.())
  await page.goto(url)
}
async function reload(page: Page) {
  await page.evaluate(() => (window as unknown as { gdepareSaved?: () => Promise<void> }).gdepareSaved?.())
  await page.reload()
}

test('add an expense, see it, edit it, delete it and bring it back', async ({ page }) => {
  await go(page, './')
  await expect(page.getByText('GdePare').first()).toBeVisible()
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('Burek')
  await page.locator('#amount').fill('350')
  await page.getByRole('button', { name: /Cafes & restaurants/ }).click()
  await page.getByRole('button', { name: /Fast food/ }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Burek')).toBeVisible()
  await expect(page.locator('.month-card')).toContainText('350 RSD')

  // Persisted: still there after a reload.
  await reload(page)
  await expect(page.getByText('Burek')).toBeVisible()

  // Privacy: amounts blurred.
  await page.getByLabel('Hide amounts').click()
  await expect(page.locator('.month-card .private')).toHaveCount(1)
  await page.getByLabel('Show amounts').click()

  await page.getByText('Burek').click()
  await expect(page.getByText('Fast food')).toBeVisible()
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.locator('#amount').fill('420,50')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('420.50 RSD').first()).toBeVisible()
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Burek')).toHaveCount(0)
  await go(page, './#/trash')
  await page.getByText('Burek').click()
  await page.getByRole('button', { name: 'Restore' }).click()
  await go(page, './')
  await expect(page.getByText('Burek')).toBeVisible()
})

test('export makes the Android zip; restoring it brings the data back', async ({ page }) => {
  await go(page, './')
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('Before export')
  await page.locator('#amount').fill('100')
  await page.getByRole('button', { name: /Groceries/ }).click()
  await page.getByRole('button', { name: 'Save' }).click()

  await go(page, './#/backup')
  await page.getByRole('button', { name: 'Make the export file' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save the file' }).click()
  const dl = await download
  const path = await dl.path()
  await dl.saveAs('test-results/web-export.zip')
  const zip = unzipSync(new Uint8Array(readFileSync(path)))
  expect(Object.keys(zip).sort()).toEqual(['README.txt', 'export.json', 'finance.db'])
  const info = JSON.parse(new TextDecoder().decode(zip['export.json']))
  expect(info.schemaVersion).toBe(16)
  // SQLite file with Android's user_version 16 (bytes 60..63, big-endian).
  const db = zip['finance.db']
  expect(new TextDecoder().decode(db.slice(0, 15))).toBe('SQLite format 3')
  expect(new DataView(db.buffer, db.byteOffset).getUint32(60)).toBe(16)

  // Change something, then restore the export: the change is gone, and it can be brought back.
  await go(page, './')
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('After export')
  await page.locator('#amount').fill('5')
  await page.getByRole('button', { name: /Groceries/ }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await go(page, './#/backup')
  await page.locator('input[type=file]').setInputFiles(path)
  await expect(page.getByText('The file is a GdePare export')).toBeVisible()
  await page.getByRole('button', { name: 'Restore', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByRole('status')).toBeVisible()
  await expect(page.getByText('Data from before a restore')).toBeVisible()
  await go(page, './')
  await expect(page.getByText('Before export')).toBeVisible()
  await expect(page.getByText('After export')).toHaveCount(0)
  await go(page, './#/backup')
  await page.getByRole('button', { name: 'Bring it back' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Bring it back' }).click()
  await expect(page.getByRole('status')).toBeVisible()
  await go(page, './')
  await expect(page.getByText('After export')).toBeVisible()
})

test('languages rename the starter categories', async ({ page }) => {
  await go(page, './#/settings')
  await page.getByRole('button', { name: /Language/ }).click()
  await page.getByRole('radio', { name: 'Русский' }).click()
  await go(page, './#/categories')
  await expect(page.getByText('Продукты', { exact: true })).toBeVisible()
  await go(page, './#/settings')
  await page.getByRole('button', { name: /Язык/ }).click()
  await page.getByRole('radio', { name: 'Srpski' }).click()
  await go(page, './#/categories')
  await expect(page.getByText('Namirnice', { exact: true })).toBeVisible()
})

test('rejects a file that is not an export', async ({ page }) => {
  await go(page, './#/backup')
  await page.locator('input[type=file]').setInputFiles({ name: 'x.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip') })
  await expect(page.getByText('This is not a GdePare export.')).toBeVisible()
})

test('an export from the Android app opens here: tax-office receipt, products, photo', async ({ page }) => {
  // The fixture's receipt is from 30 November 2026; the home screen shows the current month.
  await page.clock.setFixedTime(new Date('2026-11-30T18:00:00+01:00'))
  await go(page, './#/backup')
  await page.locator('input[type=file]').setInputFiles('tests/fixtures/android-export.zip')
  await expect(page.getByText('1 expenses · 1 photos')).toBeVisible()
  await page.getByRole('button', { name: 'Restore', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByRole('status')).toBeVisible()
  await go(page, './')
  await expect(page.locator('.row').getByText('Maxi')).toBeVisible()
  await expect(page.locator('.month-card')).toContainText('307.88 RSD')
  await page.locator('.row').getByText('Maxi').click()
  await expect(page.getByText('Mleko 2.8% 1L')).toBeVisible()
  await expect(page.getByText('PRIMER DOO BEOGRAD')).toBeVisible()
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(1)
  // Setting a product's category by hand makes a rule, as on Android.
  await page.getByRole('button', { name: /Dairy & eggs/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Sweets & snacks/ }).click()
  await expect(page.getByText(/Groceries › Sweets & snacks/)).toBeVisible()
})
