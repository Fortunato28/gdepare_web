// Renders public/icons/icon.svg to the PNG sizes iOS and Android need (run: node tools-icons.mjs).
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const svg = readFileSync('public/icons/icon.svg', 'utf8')
const b = await chromium.launch()
const p = await b.newPage()
for (const size of [180, 192, 512]) {
  await p.setViewportSize({ width: size, height: size })
  await p.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
  await p.screenshot({ path: `public/icons/icon-${size}.png`, omitBackground: false })
}
await b.close()
