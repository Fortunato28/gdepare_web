import { test, expect, type Page } from '@playwright/test'

test.use({ locale: 'en-GB', timezoneId: 'Europe/Belgrade' })

/** Rates: 1 EUR = 117.5 RSD on every day (both rate sources). News: one message for the web, one for Android only. */
async function fakeNetwork(page: Page) {
  await page.route(/currency-api/, (r) => {
    const v = /currency-api@([^/]+)/.exec(r.request().url())?.[1] ?? 'latest'
    const date = v === 'latest' ? new Date().toISOString().slice(0, 10) : v
    return r.fulfill({ status: 200, contentType: 'application/json', body: `{"date":"${date}","eur":{"rsd":117.5,"usd":1.1,"eur":1}}` })
  })
  await page.route(/gdepare-catalog.*messages\.json/, (r) => r.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ format: 1, messages: [
      { id: 'web-1', date: '2026-12-01', title: { en: 'Hello iPhone', ru: 'Привет' }, text: { en: 'Web news text' } },
      { id: 'android-only', date: '2026-12-01', title: { en: 'Update Android' }, text: { en: 'x' }, minVersion: 5 },
    ] }),
  }))
}

/** Waits until every change is saved, then loads the page. */
async function go(page: Page, url: string) {
  await page.evaluate(() => (window as unknown as { gdepareSaved?: () => Promise<void> }).gdepareSaved?.())
  await page.goto(url)
}

async function addExpense(page: Page, name: string, amount: string) {
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill(name)
  await page.locator('#amount').fill(amount)
  await page.getByRole('button', { name: /Groceries/ }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(name)).toBeVisible()
}

test('accounts: bottom bar, a new EUR card with a start balance, expenses lower the balance (converted), set balance, delete moves expenses', async ({ page }) => {
  await fakeNetwork(page)
  await page.goto('./')
  await page.getByRole('button', { name: 'Accounts' }).click()
  await expect(page.locator('.account-card')).toHaveCount(1) // Cash
  await page.getByLabel('Add account').click()
  await page.getByRole('dialog').locator('input').first().fill('TBC card')
  await page.getByRole('dialog').locator('select').selectOption('EUR')
  await page.getByRole('dialog').getByPlaceholder('0').fill('100')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('.account-card').filter({ hasText: 'TBC card' })).toContainText('100 EUR')

  // 1,175 RSD paid by the EUR card: 10 EUR less.
  await page.getByRole('button', { name: 'Expenses' }).click()
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('Shoes')
  await page.locator('#amount').fill('1175')
  await page.locator('select').filter({ hasText: 'TBC card' }).selectOption({ label: '💳 TBC card · EUR' })
  await page.getByRole('button', { name: /Clothing/ }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Accounts' }).click()
  await expect(page.locator('.account-card').filter({ hasText: 'TBC card' })).toContainText('≈ 90 EUR')

  await page.locator('.account-card').filter({ hasText: 'TBC card' }).click()
  await expect(page.getByText('Shoes')).toBeVisible()
  await page.getByRole('button', { name: 'Set balance' }).click()
  await page.getByRole('dialog').locator('input').fill('85')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('.month-card')).toContainText('85 EUR')
  await expect(page.getByText('Balance corrections')).toBeVisible()

  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('.account-card')).toHaveCount(1)
  await page.locator('.account-card').click()
  await expect(page.getByText('Shoes')).toBeVisible() // moved to Cash
})

test('currencies: EUR shown too gives a converted month total; the main currency can change', async ({ page }) => {
  await fakeNetwork(page)
  await go(page, './')
  await addExpense(page, 'Bread', '235')
  await go(page, './#/currencies')
  await page.getByRole('button', { name: 'Update now' }).click()
  await expect(page.getByText(/Exchange rates updated/)).toBeVisible()
  await page.getByLabel('EUR').check()
  await go(page, './')
  await expect(page.locator('.month-card')).toContainText('235 RSD')
  await expect(page.locator('.month-card')).toContainText('≈ 2 EUR')
  await go(page, './#/currencies')
  await page.getByRole('button', { name: 'Make main' }).first().click()
  await go(page, './')
  await expect(page.locator('.month-card .total')).toContainText('≈ 2 EUR')
})

test('inbox: a product nothing recognises gets a category in one tap (a rule); news for the web only, read when opened', async ({ page }) => {
  await fakeNetwork(page)
  await page.goto('./')
  await page.getByLabel('Add expense').click()
  await page.getByPlaceholder('What was it? (optional)').fill('Zork widget')
  await page.locator('#amount').fill('99')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: /Inbox/ }).click()
  await expect(page.getByText('Products without a category: 1')).toBeVisible()
  await expect(page.getByText('New messages: 1')).toBeVisible()
  await page.getByText('Products without a category: 1').click()
  await page.getByText('Zork widget').click()
  await page.getByRole('dialog').getByRole('button', { name: /Electronics/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'All: Electronics' }).click()
  await expect(page.getByText('Everything has a category')).toBeVisible()
  await page.goto('./#/rules')
  await expect(page.getByText('zork widget')).toBeVisible()
  await page.goto('./#/inbox')
  await page.getByText('New messages: 1').click()
  await expect(page.getByText('Hello iPhone')).toBeVisible()
  await expect(page.getByText('Update Android')).toHaveCount(0)
  await page.goto('./#/inbox')
  await expect(page.getByText(/New messages/)).toHaveCount(0)
})
