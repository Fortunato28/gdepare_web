// Brings a database from an older schema to the current one, with the same SQL as the Android app's
// Room migrations, so either app can open what the other saved. Only steps the web app can repeat
// exactly are here; anything older than MIN_SCHEMA is refused (the Android app migrates those).
import type { Database } from 'sql.js'

export const MIN_SCHEMA = 16

/** Room's identity hash per schema version (app/schemas/…/<version>.json in the Android project). */
const IDENTITY: Record<number, string> = {
  17: '0eb9b1383fdfe11e76d2f872918fc9a4',
  18: '84d3aef631d6962e08a8efb926e1c29d',
}

const STEPS: Record<number, string[]> = {
  // 16 -> 17: AI answers and catalog votes remember the kind of place (a cola in a restaurant vs in a shop).
  17: [
    "ALTER TABLE `products` ADD COLUMN `place` TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE `catalog_outbox` ADD COLUMN `place` TEXT NOT NULL DEFAULT ''",
    "UPDATE products SET place = CASE " +
      "WHEN categoryKey = 'cafes_restaurants.fast_food' THEN 'fast_food' " +
      "WHEN categoryKey = 'cafes_restaurants.coffee' THEN 'cafe' " +
      "WHEN categoryKey = 'cafes_restaurants.food_delivery' THEN 'delivery' " +
      "WHEN categoryKey LIKE 'entertainment.bars%' THEN 'bar' " +
      "ELSE 'restaurant' END " +
      "WHERE source = 'AI' AND (categoryKey LIKE 'cafes_restaurants.%' OR categoryKey LIKE 'entertainment.bars%')",
  ],
  // 17 -> 18: products paid for someone else ("not mine"): only a mark, statistics count them as usual.
  18: ['ALTER TABLE `items` ADD COLUMN `notMine` INTEGER NOT NULL DEFAULT 0'],
}

export function schemaOf(d: Database): number {
  return Number(d.exec('PRAGMA user_version')[0]?.values[0]?.[0] ?? 0)
}

/** Migrates [d] in place up to [target]; returns false if it can't (too old). One transaction. */
export function migrate(d: Database, target: number): boolean {
  let v = schemaOf(d)
  if (v >= target) return true
  if (v < MIN_SCHEMA) return false
  d.run('BEGIN')
  try {
    while (v < target) {
      v++
      for (const sql of STEPS[v] ?? []) d.run(sql)
      d.run('INSERT OR REPLACE INTO room_master_table (id, identity_hash) VALUES (42, ?)', [IDENTITY[v]])
      d.run(`PRAGMA user_version = ${v}`)
    }
    d.run('COMMIT')
    return true
  } catch (e) {
    d.run('ROLLBACK')
    throw e
  }
}
