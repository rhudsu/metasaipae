// Gera as imagens da lista de widgets do Android a partir de mockups/widgets.html, nos temas claro e escuro.
// Uso, na raiz do projeto: node relogio-miband/scripts/previas-dos-widgets.mjs
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const RES = 'relogio-miband/android/app/src/main/res'
const WIDGETS = { hoje: 'hoje', meta: 'agua', quadros: 'quadros', tempo: 'tempo', amigos: 'amigos', freq: 'hist' }

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 3 })
await page.goto(pathToFileURL(resolve('mockups/widgets.html')).href, { waitUntil: 'networkidle' })
// Sem o papel de parede atrás dos cantos, e só com as metas que cabem inteiras em "Hoje".
await page.addStyleTag({ content: 'body, .stage { background: transparent !important } .stage .rows { max-height: none; overflow: visible } .stage .row:nth-child(n+5) { display: none }' })
await page.evaluate(() => document.fonts.ready)

for (const [theme, dir] of [['light', 'drawable-xxhdpi'], ['dark', 'drawable-night-xxhdpi']]) {
  mkdirSync(`${RES}/${dir}`, { recursive: true })
  await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme)
  for (const [name, id] of Object.entries(WIDGETS))
    await page.locator(`.stage [data-w="${id}"]`).screenshot({ path: `${RES}/${dir}/previa_${name}.png`, omitBackground: true })
}
await browser.close()
