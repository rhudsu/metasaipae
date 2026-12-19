import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const icons = join(here, '../../relogio-amazfit/assets/default.s/reacoes')
const IC = Object.fromEntries(['fogo', 'forca', 'palmas', 'risos', 'amei'].map((k) => [k, 'data:image/png;base64,' + readFileSync(join(icons, `${k}-44.png`)).toString('base64')]))
writeFileSync(join(here, 'index.html'), readFileSync(join(here, 'src.html'), 'utf8').replace('{{ICONS}}', JSON.stringify(IC)))
console.log('relogio-miband/mockup/index.html')
