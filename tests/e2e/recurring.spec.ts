import { test, expect } from '@playwright/test'

test.use({ locale: 'en-GB', timezoneId: 'Europe/Belgrade' })

test('recurring: started in the past, the missed months are added once; editing and reopening adds nothing twice', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-10T10:00:00+01:00'))
  await page.goto('./')
  await page.getByLabel('More').click()
  await page.getByRole('menuitem', { name: /Recurring/ }).click()
  await page.getByLabel('Add recurring').click()
  await page.locator('input').first().fill('Netflix')
  await page.locator('#amount').fill('1299')
  await page.locator('button.input').click()
  await page.getByRole('dialog').getByRole('button', { name: /Subscriptions/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click()
  await page.locator('input[type=date]').first().fill('2026-10-05')
  await expect(page.getByText(/payments since then will be added/)).toBeVisible()
  await page.getByRole('button', { name: 'Save' }).first().click()
  await expect(page.locator('.account-card')).toContainText('next 5 Jan 2027')
  await page.goto('./')
  await expect(page.locator('.row').filter({ hasText: 'Netflix' })).toHaveCount(1) // 5 Dec in this month
  await page.goto('./#/history/2026-11')
  await expect(page.locator('.row').filter({ hasText: 'Netflix' })).toHaveCount(1)
  await page.reload()
  await page.goto('./')
  await expect(page.locator('.row').filter({ hasText: 'Netflix' })).toHaveCount(1)
  await expect(page.locator('.row').filter({ hasText: 'Netflix' })).toContainText('recurring')
})

test('make recurring from a receipt: that receipt is the first payment, not added again', async ({ page }) => {
  await page.goto('./')
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('Gym')
  await page.locator('#amount').fill('4000')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.locator('.row').filter({ hasText: 'Gym' }).click()
  await page.getByRole('button', { name: /Make recurring/ }).click()
  await expect(page.locator('input').first()).toHaveValue('Gym')
  await expect(page.locator('button.input')).toContainText('Training') // "gym" in the dictionary
  await page.getByRole('button', { name: 'Save' }).first().click()
  await page.goto('./')
  await expect(page.locator('.row').filter({ hasText: 'Gym' })).toHaveCount(1)
  await expect(page.locator('.row').filter({ hasText: 'Gym' })).toContainText('recurring')
})
