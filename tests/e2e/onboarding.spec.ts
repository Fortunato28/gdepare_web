import { test, expect } from '@playwright/test'

test.use({ locale: 'en-GB', storageState: { cookies: [], origins: [] } })

test('first launch: five tips, then the app; not again; About shows them again', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByText('Hi, I’m GdePare')).toBeVisible()
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText('Hide the numbers')).toBeVisible()
  await page.getByRole('button', { name: 'Let’s go' }).click()
  await expect(page.locator('.month-card')).toBeVisible()
  await page.reload()
  await expect(page.locator('.month-card')).toBeVisible()
  await page.goto('./#/about')
  await page.getByRole('button', { name: 'Show the tips again' }).click()
  await expect(page.getByText('Hi, I’m GdePare')).toBeVisible()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.locator('.month-card')).toBeVisible()
})
