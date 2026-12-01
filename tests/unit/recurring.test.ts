// The same cases as the Android RecurringTest (schedule part).
import { expect, test } from 'vitest'
import { due, nextDate } from '../../src/lib/recurring'

test('monthly keeps the day of the month across short months', () => {
  expect(due('2026-01-31', 'MONTHLY', 1, null, '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
})

test('after, end and intervals', () => {
  expect(due('2026-01-01', 'MONTHLY', 2, '2026-01-01', '2026-04-15')).toEqual(['2026-03-01'])
  expect(due('2026-01-01', 'WEEKLY', 2, null, '2026-12-31', '2026-01-20')).toEqual(['2026-01-01', '2026-01-15'])
  const r = { startDate: '2026-06-10', frequency: 'YEARLY' as const, interval: 1, lastCreatedDate: '2026-06-10', endDate: null }
  expect(nextDate(r)).toBe('2027-06-10')
  expect(nextDate({ ...r, endDate: '2027-01-01' })).toBeNull()
  expect(due('2024-02-29', 'YEARLY', 1, null, '2026-12-31')).toEqual(['2024-02-29', '2025-02-28', '2026-02-28'])
})
