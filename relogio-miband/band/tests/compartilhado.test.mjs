import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const here = (p) => new URL(p, import.meta.url)

for (const f of ['goals.js', 'feed.js']) {
  test(`${f} é a mesma regra do Bip 6`, () => {
    assert.equal(readFileSync(here(`../src/common/${f}`), 'utf8'), readFileSync(here(`../../../relogio-amazfit/utils/${f}`), 'utf8'))
  })
}
