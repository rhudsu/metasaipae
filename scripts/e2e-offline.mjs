import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { buildDemo } from './lib.mjs'

const KEY = readFileSync('src/lib/apiDemo.js', 'utf8').match(/DEMO_KEY = '([^']+)'/)[1]

const site = buildDemo()
const PHOTO = 'tests/fixtures/foto.png'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
const page = await ctx.newPage()
const pageErrors = []
const results = []
page.on('pageerror', (e) => pageErrors.push(e.message))
await page.route(/example\.invalid/, (r) => r.abort())

async function step(name, fn) {
  try {
    await fn()
    results.push(['ok', name])
  } catch (e) {
    results.push(['FALHOU', name, e.message.split('\n')[0]])
  }
}
const expect = (cond, msg) => {
  if (!cond) throw new Error(msg)
}
const go = async (hash) => {
  await page.evaluate((h) => (location.hash = h), hash)
  await page.waitForSelector('h1', { timeout: 5000 })
  await page.waitForTimeout(400)
}
const toast = (text) => page.locator('.toast', { hasText: text }).first().waitFor({ timeout: 4000 })
const noErrorBox = async () => expect((await page.locator('.error:visible').count()) === 0, 'apareceu caixa de erro grande')
const outbox = () => page.evaluate(() => JSON.parse(localStorage.getItem('mc1:outbox') || '[]'))

await page.goto(site.url)
await page.evaluate(() => localStorage.clear())
await page.reload()
await page.waitForSelector('h1')
await page.evaluate((key) => {
  const db = JSON.parse(localStorage.getItem(key))
  const p = db.posts.sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  p.image_url = 'https://example.invalid/foto.jpg'
  localStorage.setItem(key, JSON.stringify(db))
}, KEY)
await page.reload()
await page.waitForSelector('h1')
for (const h of ['#/feed', '#/grupos', '#/pessoas', '#/perfil/me', '#/']) await go(h)

async function addLevels(list) {
  for (const n of list) {
    await page.locator('label:has-text("Próximo nível") input').fill(n)
    await page.click('button:has-text("Adicionar nível")')
  }
}

await step('foto que não carrega vira bloco cinza, sem texto', async () => {
  await go('#/feed')
  const img = page.locator('.post-img').first()
  await img.waitFor()
  await page.waitForFunction(() => document.querySelector('.post-img')?.classList.contains('img-error'), null, { timeout: 5000 })
  const box = await img.boundingBox()
  expect(box.height > 150, `bloco cinza com altura ${box?.height}`)
})

await ctx.setOffline(true)
await page.waitForTimeout(300)

await step('post com foto sem internet fica salvo e aparece no feed', async () => {
  await go('#/feed')
  await page.click('.compose-prompt')
  await page.fill('.composer textarea', 'Treino feito sem sinal')
  await page.locator('.composer input[type=file]').nth(1).setInputFiles(PHOTO)
  await page.click('.post-btn')
  await toast('Ficou salvo')
  await noErrorBox()
  const first = page.locator('.post').first()
  await first.locator('text=Aguardando internet').waitFor({ timeout: 3000 })
  expect((await first.innerText()).includes('Treino feito sem sinal'), 'texto do post não aparece')
  await page.waitForTimeout(300)
  expect((await page.locator('.post', { hasText: 'Treino feito sem sinal' }).count()) === 1, 'post aparece duplicado')
  await page.waitForFunction(() => document.querySelector('.post .post-img')?.classList.contains('img-ok'), null, { timeout: 3000 })
})

await step('comentário sem internet fica salvo, sem caixa de erro', async () => {
  const post = page.locator('.post').nth(1)
  await post.locator('.comment-toggle').click()
  await post.locator('.comment-form input').fill('Boa demais!')
  await post.locator('.comment-form button').click()
  await post.locator('.comments li', { hasText: 'Boa demais!' }).locator('text=Aguardando internet').waitFor({ timeout: 3000 })
  await noErrorBox()
})

await step('reação sem internet fica marcada', async () => {
  const btn = page.locator('.post').nth(1).locator('.react').first()
  const before = await btn.getAttribute('aria-pressed')
  await btn.click()
  await page.waitForTimeout(200)
  expect((await btn.getAttribute('aria-pressed')) !== before, 'reação não mudou')
})

await step('criar grupo sem internet mostra aviso discreto', async () => {
  await go('#/grupos')
  await page.click('[aria-label="Novo grupo ou entrar com convite"]')
  await page.fill('.sheet-form input', 'Grupo offline')
  await page.click('.sheet-form button.primary')
  await toast('Sem internet. Tente de novo')
  await noErrorBox()
})

await step('seguir pessoa sem internet mostra aviso discreto', async () => {
  await page.keyboard.press('Escape')
  await go('#/pessoas')
  const btn = page.locator('main button', { hasText: /Seguir/ }).first()
  await btn.click()
  await toast('Sem internet. Tente de novo')
  await noErrorBox()
})

await step('editar perfil sem internet mostra aviso discreto', async () => {
  await go('#/perfil/me')
  await page.click('[aria-label="Editar perfil"]')
  await page.locator('label:has-text("Nome") input').fill('Nome offline')
  await page.click('button:has-text("Salvar")')
  await toast('Sem internet. Tente de novo')
  await noErrorBox()
})

await step('registrar meta com foto sem internet fica salvo', async () => {
  await go('#/')
  const card = page.locator('.goal-card', { hasText: 'Meditar' })
  if (!(await card.locator('.check-btn.done').count())) await card.locator('.check-btn').click()
  await card.locator('text=Anotar ou pôr foto').click()
  await card.locator('input[type=file]').nth(1).setInputFiles(PHOTO)
  await card.locator('textarea').fill('Meditei no metrô')
  await card.locator('button', { hasText: 'Salvar' }).click()
  await toast('Ficou salvo')
  await card.locator('.entry-preview img.img-ok').waitFor({ timeout: 3000 })
  await noErrorBox()
})

await step('meta nova sem internet aparece na hora e dá para marcar', async () => {
  await go('#/meta/nova')
  await page.locator('label:has-text("Nome") input').fill('Ler offline')
  await page.click('button.primary.big')
  await page.waitForFunction(() => /#\/meta\/[^/]+$/.test(location.hash) && document.querySelector('h1')?.textContent.includes('Ler offline'), null, { timeout: 3000 })
  await noErrorBox()
  await go('#/')
  const card = page.locator('.goal-card', { hasText: 'Ler offline' })
  await card.waitFor({ timeout: 3000 })
  await card.locator('.check-btn').click()
  await card.locator('.check-btn.done').waitFor({ timeout: 2000 })
  await noErrorBox()
})

await step('editar meta sem internet muda na hora', async () => {
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('mc1:today-goals:me')).find((g) => g.title === 'Meditar').id)
  await go(`#/meta/${id}/editar`)
  await page.locator('label:has-text("Nome") input').fill('Meditar 10 min')
  await page.click('button.primary.big')
  await page.waitForFunction(() => document.querySelector('h1')?.textContent.includes('Meditar 10 min'), null, { timeout: 3000 })
  await go('#/')
  await page.locator('.goal-card', { hasText: 'Meditar 10 min' }).waitFor({ timeout: 3000 })
  await noErrorBox()
})

await step('barra mostra quantos registros esperam a internet', async () => {
  const text = await page.locator('.sync-bar').innerText()
  expect(/\d+ registros? para sincronizar/.test(text), `barra: ${text}`)
  expect((await outbox()).length >= 5, 'fila menor que o esperado')
})

await ctx.setOffline(false)

await step('ao voltar a internet tudo é enviado', async () => {
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('mc1:outbox') || '[]').length === 0, null, { timeout: 8000 })
  await page.reload()
  await page.waitForSelector('h1')
  await go('#/feed')
  await page.waitForTimeout(600)
  const first = page.locator('.post').first()
  expect((await first.innerText()).includes('Treino feito sem sinal'), 'post não foi enviado')
  expect(!(await first.innerText()).includes('Aguardando internet'), 'post continua pendente')
  const posts = await page.evaluate((key) => {
    const db = JSON.parse(localStorage.getItem(key))
    return { comments: db.comments.filter((c) => c.text === 'Boa demais!').length, checkin: db.checkins.some((c) => c.note === 'Meditei no metrô' && c.photo_url) }
  }, KEY)
  expect(posts.comments === 1, `comentários enviados: ${posts.comments}`)
  expect(posts.checkin, 'registro com foto não chegou')
  const goals = await page.evaluate((key) => {
    const db = JSON.parse(localStorage.getItem(key))
    const g = db.goals.find((x) => x.title === 'Ler offline')
    return { created: !!g, marked: !!g && db.checkins.some((c) => c.goal_id === g.id && c.value > 0), edited: db.goals.some((x) => x.title === 'Meditar 10 min') }
  }, KEY)
  expect(goals.created, 'meta criada sem internet não chegou')
  expect(goals.marked, 'marcação da meta nova não chegou')
  expect(goals.edited, 'edição da meta não chegou')
})

await step('tema escolhido continua depois de reabrir o app', async () => {
  await go('#/configuracoes')
  await page.click('.theme-opt:has-text("Alice Blue")')
  await page.reload()
  await page.waitForSelector('h1')
  expect((await page.evaluate(() => document.documentElement.dataset.theme)) === 'alice', 'tema não ficou salvo')
})

await step('configurações mostram o espaço usado', async () => {
  await go('#/configuracoes')
  await page.locator('.storage-total').waitFor({ timeout: 4000 })
  expect(/KB|MB/.test(await page.locator('.storage-total').innerText()), 'tamanho não aparece')
})

await step('preferência "Postar no feed" desligada vale no registro', async () => {
  await page.locator('.switch', { hasText: 'Postar no feed' }).locator('input').click()
  await page.waitForTimeout(300)
  await go('#/')
  const card = page.locator('.goal-card', { hasText: 'Academia' })
  if (!(await card.locator('.check-btn.done').count())) await card.locator('.check-btn').click()
  await card.locator('text=Anotar ou pôr foto').click()
  const box = card.locator('.switch', { hasText: 'Postar no feed' }).locator('input')
  await box.waitFor({ state: 'attached', timeout: 3000 })
  expect(!(await box.isChecked()), 'continuou ligado')
})

await step('editar perfil numa tela própria e ver medalhas', async () => {
  await go('#/perfil/editar')
  await page.locator('label:has-text("Foco atual") input').fill('Maratona em junho')
  await page.locator('label:has-text("Cidade") input').fill('Recife')
  await page.locator('label:has-text("Link") input').fill('instagram.com/teste')
  await page.click('button:has-text("Salvar")')
  await page.waitForFunction(() => location.hash.startsWith('#/perfil/me'), null, { timeout: 4000 })
  await page.locator('.about-list li.focus', { hasText: 'Maratona em junho' }).waitFor({ timeout: 4000 })
  expect((await page.locator('.about-list a').getAttribute('href')) === 'https://instagram.com/teste', 'link errado')
  expect((await page.locator('.medals li').count()) === 9, 'medalhas não aparecem')
  expect((await page.locator('.medals li.earned').count()) > 0, 'nenhuma medalha ganha no exemplo')
})

await step('meta semanal e de evitar mostram seus campos ao criar', async () => {
  await go('#/meta/nova')
  await page.click('.type-option:has-text("Semanal")')
  await page.locator('label:has-text("Dias por semana") input').waitFor({ timeout: 3000 })
  await page.click('.type-option:has-text("Evitar")')
  await page.locator('text=Como marcar').waitFor({ timeout: 3000 })
  expect(!(await page.locator('.switch', { hasText: 'Lembrar de marcar' }).count()), 'lembrete aparece em meta que só marca furo')
})

await step('lembrete com horário e repetição fica salvo na meta', async () => {
  await go('#/meta/g1/editar')
  await page.locator('.switch', { hasText: 'Lembrar de marcar' }).locator('input').click()
  await page.locator('label:has-text("Horário") input').fill('07:30')
  await page.locator('.switch', { hasText: 'Repetir de hora em hora' }).locator('input').click()
  await page.getByLabel("Até", { exact: true }).fill('21:00')
  await page.click('button:has-text("Salvar")')
  await page.waitForFunction(() => location.hash === '#/meta/g1', null, { timeout: 4000 })
  await go('#/meta/g1/editar')
  await page.locator('label:has-text("Horário") input').waitFor({ timeout: 4000 })
  expect((await page.locator('label:has-text("Horário") input').inputValue()) === '07:30', 'horário não voltou')
  expect((await page.getByLabel("Até", { exact: true }).inputValue()) === '21:00', 'fim da repetição não voltou')
  await go('#/configuracoes')
  await page.locator('.push-row', { hasText: 'Ativadas' }).waitFor({ timeout: 3000 })
})

await step('marcar amigo com @ no post e no comentário', async () => {
  await go('#/feed')
  await page.click('.compose-prompt')
  const box = page.locator('textarea[aria-label="Texto do post"]')
  await box.click()
  await box.pressSequentially('Treino com @be')
  await page.locator('.mention-list button', { hasText: 'Beto Lima' }).click()
  await box.pressSequentially('hoje')
  expect((await box.inputValue()) === 'Treino com @Beto Lima hoje', 'nome não entrou no texto: ' + (await box.inputValue()))
  await page.click(".composer .post-btn")
  const link = page.locator('.post .mention', { hasText: '@Beto Lima' }).first()
  await link.waitFor({ timeout: 4000 })
  expect((await link.getAttribute('href')).endsWith('/perfil/beto'), 'link não leva ao perfil')
  const card = page.locator('.post', { has: page.locator('.mention', { hasText: '@Beto Lima' }) }).first()
  await card.locator('.comment-toggle').click()
  const input = card.locator('input[aria-label="Escreva um comentário"]')
  await input.pressSequentially('valeu @an')
  await card.locator('.mention-list button').first().click()
  await card.locator('button[aria-label="Enviar comentário"]').click()
  await card.locator('.comments .mention').first().waitFor({ timeout: 4000 })
})

await step('botões mudam na hora mesmo com o banco lento', async () => {
  await page.evaluate(() => (globalThis.__demoLatency = 2000))
  const fast = async (what, act, check, arg = null) => {
    const t = Date.now()
    await act()
    await page.waitForFunction(check, arg, { timeout: 600 }).catch(() => {
      throw new Error(`${what} demorou mais que 600 ms`)
    })
    return Date.now() - t
  }
  await page.evaluate(() => (location.hash = '#/grupo/grp1'))
  await page.locator('button:has-text("Só hoje")').waitFor({ timeout: 8000 })
  await fast('regra do grupo', () => page.click('button:has-text("Só hoje")'), () => [...document.querySelectorAll('button[aria-pressed="true"]')].some((b) => b.textContent.includes('Só hoje')))
  await fast('ranking do grupo', () => page.locator('.switch', { hasText: 'Ranking com metas pessoais' }).locator('input').click(), () => [...document.querySelectorAll('.switch')].some((l) => l.textContent.includes('Ranking com metas pessoais') && !l.querySelector('input').checked))
  await page.evaluate(() => (location.hash = '#/perfil/carla'))
  await page.locator('.profile-name-row button').waitFor({ timeout: 8000 })
  const before = await page.locator('.profile-name-row button').innerText()
  await fast('seguir', () => page.click('.profile-name-row button'), (b) => document.querySelector('.profile-name-row button')?.innerText !== b, before)
  await page.evaluate(() => (globalThis.__demoLatency = 60))
  await page.waitForTimeout(2500)
})

await step('se não salvar, a tela volta como estava e avisa', async () => {
  await go('#/grupo/grp1')
  await ctx.setOffline(true)
  await page.click('button:has-text("Qualquer dia")')
  await toast('Sem internet. Tente de novo')
  const on = await page.locator('button[aria-pressed="true"]', { hasText: 'Só hoje' }).count()
  await ctx.setOffline(false)
  expect(on === 1, 'a regra não voltou para a anterior')
})

await step('preferência põe Hoje no lado direito e Outro na esquerda', async () => {
  await go('#/configuracoes')
  await page.locator('.switch', { hasText: 'Hoje no lado direito' }).locator('input').click()
  await go('#/')
  const days = await page.locator('.day-picker .dp-day').allInnerTexts()
  expect(days[0].includes('Outro') && days.at(-1).includes('Hoje'), `ordem: ${days.join(' / ')}`)
  await go('#/configuracoes')
  await page.locator('.switch', { hasText: 'Hoje no lado direito' }).locator('input').click()
})

await step('grupo mostra o nome sobre a capa, sem seta e sem convidar no topo', async () => {
  await go('#/grupo/grp1')
  const hero = page.locator('.group-hero')
  expect((await hero.locator('h1').innerText()).length > 0, 'sem nome no topo')
  expect((await page.locator('.back-btn').count()) === 0, 'seta de voltar ainda aparece')
  expect((await hero.locator('[aria-label="Convidar amigos"]').count()) === 0, 'botão de convidar ainda no topo')
})

await step('quem usava o tema Personalizado vai para Alice Blue e a opção sumiu', async () => {
  await page.evaluate(() => {
    localStorage.setItem('metas-theme', 'custom')
    localStorage.setItem('metas-custom-vars', JSON.stringify({ '--primary': '#3366cc' }))
  })
  await page.reload()
  await page.waitForSelector('h1')
  const state = await page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.documentElement).getPropertyValue('--primary').trim().toLowerCase(), localStorage.getItem('metas-theme'), localStorage.getItem('metas-custom-vars')])
  expect(state[0] === 'alice' && state[1] !== '#3366cc' && state[2] === 'alice' && state[3] === null, `tema depois de reabrir: ${JSON.stringify(state)}`)
  await go('#/configuracoes')
  expect((await page.locator('button.theme-opt:has-text("Personalizado")').count()) === 0, 'opção Personalizado ainda aparece')
  expect((await page.locator('button.theme-opt.on:has-text("Alice Blue")').count()) === 1, 'Alice Blue não ficou marcado')
  await page.click('button.theme-opt:has-text("Escuro")')
})

await step('meta por tempo: cronômetro continua em segundo plano e soma ao parar', async () => {
  await go('#/')
  const card = () => page.locator('.goal-card', { hasText: 'Estudar inglês' })
  await card().locator('button', { hasText: 'Iniciar cronômetro' }).click()
  await card().locator('.timer-clock').waitFor({ timeout: 2000 })
  expect((await card().locator('button', { hasText: /^\+/ }).count()) === 0, 'meta por tempo tem botão de somar na mão')
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('metas-timers'))
    all.g30.start -= 12 * 60000
    localStorage.setItem('metas-timers', JSON.stringify(all))
  })
  await page.reload()
  await page.waitForSelector('h1')
  const clock = await card().locator('.timer-clock').innerText()
  expect(/^12:0\d$/.test(clock), `relógio depois de reabrir: ${clock}`)
  await go('#/feed')
  await page.locator('.timer-pill', { hasText: 'Estudar inglês' }).waitFor({ timeout: 2000 })
  await go('#/')
  const before = await card().locator('.progress-row span').innerText()
  await card().locator('button', { hasText: 'Parar' }).click()
  await page.waitForFunction((b) => {
    const c = [...document.querySelectorAll('.goal-card')].find((x) => x.textContent.includes('Estudar inglês'))
    return c && c.querySelector('.progress-row span').textContent !== b
  }, before, { timeout: 3000 })
  const after = await card().locator('.progress-row span').innerText()
  const mins = (t) => { const m = t.match(/^(?:(\d+)h(\d+)?|(\d+) min)/); return m[3] ? +m[3] : +m[1] * 60 + +(m[2] || 0) }
  expect(mins(after) - mins(before) === 12, `antes ${before}, depois ${after}`)
  expect((await page.locator('.timer-pill').count()) === 0, 'cronômetro continuou depois de parar')
})

await step('projeto reúne metas com níveis; criar, ligar e subir de nível', async () => {
  await go('#/projeto/pr1')
  await page.locator('.project-goal', { hasText: 'Correr' }).locator('text=Nível 2/4').waitFor({ timeout: 3000 })
  await page.click('a:has-text("Nova meta")')
  await page.waitForSelector('h1:has-text("Nova meta")')
  expect((await page.locator('select').inputValue()) === 'pr1', 'projeto não veio escolhido')
  await page.locator('label:has-text("Nome") input').fill('Nadar')
  await page.click('button.type-option:has-text("Contagem")')
  await page.locator('label:has-text("Quantidade por dia") input').fill('1')
  await page.locator('.switch', { hasText: 'Subir de nível aos poucos' }).locator('input').click()
  await addLevels(['3', '2'])
  await page.locator('.level-row .drag-handle').nth(1).focus()
  await page.keyboard.press('ArrowUp')
  const order = (await page.locator('.level-row .grow').allInnerTexts()).map((t) => parseFloat(t))
  expect(order.join('|') === '1|2|3', `reordenar nível pelo teclado: ${order.join('|')}`)
  await page.click('button.primary.big')
  await page.waitForFunction(() => location.hash === '#/projeto/pr1', null, { timeout: 4000 })
  await page.locator('.project-goal', { hasText: 'Nadar' }).locator('text=Nível 1/3').waitFor({ timeout: 3000 })
  await page.click('button:has-text("Ligar meta")')
  await page.locator('.create-option', { hasText: 'Leitura' }).click()
  await page.locator('.project-goal', { hasText: 'Leitura' }).waitFor({ timeout: 3000 })
  await go('#/meta/g31')
  await page.click('button:has-text("Subir para 15 km")')
  await page.click('.sheet-stack button.primary:has-text("Subir")')
  await page.locator('.level-head', { hasText: 'Nível 3 de 4' }).waitFor({ timeout: 3000 })
  await page.waitForTimeout(500)
  const saved = await page.evaluate((key) => {
    const db = JSON.parse(localStorage.getItem(key))
    return { run: db.goals.find((g) => g.id === 'g31').target, swim: db.goals.find((g) => g.title === 'Nadar')?.levels, read: db.goals.find((g) => g.title === 'Leitura' && g.user_id === 'me')?.project_id }
  }, KEY)
  expect(saved.run === 15, `nível salvo: ${saved.run}`)
  expect(JSON.stringify(saved.swim) === '[1,2,3]', `níveis salvos: ${JSON.stringify(saved.swim)}`)
  expect(saved.read === 'pr1', 'meta ligada não ficou no projeto')
})

await step('arrastar a meta para o lado tira do projeto sem apagar a meta', async () => {
  await go('#/projeto/pr1')
  const cdp = await ctx.newCDPSession(page)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  async function swipe(text, dist) {
    const row = page.locator('.swipe-row', { hasText: text })
    await row.waitFor({ timeout: 3000 })
    await row.scrollIntoViewIfNeeded()
    const box = await row.boundingBox()
    const x = box.x + box.width - 20
    const y = box.y + 30
    await touch('touchStart', x, y)
    for (let i = 1; i <= 10; i++) await touch('touchMove', x - (dist * i) / 10, y + i * 0.4)
    await touch('touchEnd')
  }
  await swipe('Correr', 50)
  await page.waitForTimeout(400)
  expect((await page.locator('.swipe-row', { hasText: 'Correr' }).count()) === 1, 'arrasto curto tirou a meta')
  await swipe('Treinos de corrida', 220)
  await page.locator('.swipe-row', { hasText: 'Treinos de corrida' }).waitFor({ state: 'detached', timeout: 2000 })
  expect((await page.evaluate(() => location.hash)) === '#/projeto/pr1', 'arrastar abriu a meta')
  await page.locator('.toast', { hasText: 'tirada do projeto' }).waitFor({ timeout: 2000 })
  await page.waitForTimeout(500)
  const g = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).goals.find((x) => x.id === 'g32'), KEY)
  expect(g && g.project_id == null && !g.archived, `meta deveria continuar sem projeto: ${JSON.stringify(g && { p: g.project_id, a: g.archived })}`)
  await go('#/')
  await page.locator('text=Treinos de corrida').first().waitFor({ timeout: 3000 })
})

await step('meta de grupo tem dias da semana, níveis, projeto e lembrete', async () => {
  await go('#/grupo/grp1/nova-meta')
  await page.waitForSelector('h1:has-text("Nova meta do grupo")')
  await page.locator('label:has-text("Nome") input').fill('Pedalar juntos')
  await page.click('button.type-option:has-text("Contagem")')
  await page.click('.unit-grid button:has-text("km")')
  await page.locator('label:has-text("Quantidade por dia") input').fill('10')
  await page.click('button:has-text("Dias da semana")')
  await page.locator('.switch', { hasText: 'Subir de nível aos poucos' }).locator('input').click()
  await addLevels(['20'])
  await page.locator('label:has-text("Projeto") select').selectOption('pr1')
  expect((await page.locator('.switch', { hasText: 'Lembrar de marcar' }).count()) === 1, 'lembrete não aparece na meta de grupo')
  await page.click('button.primary.big')
  await page.waitForFunction(() => location.hash === '#/grupo/grp1', null, { timeout: 5000 })
  await page.waitForTimeout(300)
  const saved = await page.evaluate((key) => {
    const db = JSON.parse(localStorage.getItem(key))
    const gg = db.groupGoals.find((g) => g.title === 'Pedalar juntos')
    const mine = db.goals.find((g) => g.group_goal_id === gg?.id && g.user_id === 'me')
    return { gg: gg && { w: gg.weekdays, l: gg.levels }, mine: mine && { w: mine.weekdays, l: mine.levels, p: mine.project_id } }
  }, KEY)
  expect(JSON.stringify(saved.gg) === '{"w":[0,6],"l":[10,20]}', `meta do grupo: ${JSON.stringify(saved.gg)}`)
  expect(JSON.stringify(saved.mine) === '{"w":[0,6],"l":[10,20],"p":"pr1"}', `minha meta: ${JSON.stringify(saved.mine)}`)
})

await step('meta em dias da semana fica apagada e no fim nos outros dias', async () => {
  const off = [1, 2, 3, 4, 5, 6, 0].filter((d) => d !== new Date().getDay()).slice(0, 2)
  await go('#/meta/nova')
  await page.locator('label:has-text("Nome") input').fill('Faxina')
  await page.click('button:has-text("Dias da semana")')
  for (const d of [0, 1, 2, 3, 4, 5, 6]) {
    const on = await page.locator('.weekday-grid button').nth((d + 6) % 7).getAttribute('aria-pressed')
    if ((on === 'true') !== off.includes(d)) await page.locator('.weekday-grid button').nth((d + 6) % 7).click()
  }
  await page.click('button.primary.big')
  await page.waitForSelector('h1:has-text("Faxina")', { timeout: 4000 })
  await go('#/')
  const card = page.locator('.goal-card', { hasText: 'Faxina' })
  await card.waitFor({ timeout: 3000 })
  expect(await card.evaluate((el) => el.classList.contains('off-day')), 'meta fora do dia não ficou apagada')
  const order = await page.locator('.goal-card .goal-name').allInnerTexts()
  const firstOff = await page.locator('.goal-card').evaluateAll((els) => els.findIndex((e) => e.classList.contains('off-day')))
  const lastOn = await page.locator('.goal-card').evaluateAll((els) => els.map((e) => e.classList.contains('off-day')).lastIndexOf(false))
  expect(lastOn < firstOff, `ordem: ${order.join(', ')}`)
  expect((await page.locator('.off-day-title').innerText()).includes('Não é dia'), 'sem título das metas fora do dia')
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).goals.find((g) => g.title === 'Faxina')?.weekdays, KEY)
  expect(JSON.stringify([...saved].sort()) === JSON.stringify([...off].sort()), `dias salvos: ${JSON.stringify(saved)}`)
})

await step('organizar muda a ordem das metas arrastando e pelo teclado', async () => {
  await go('#/')
  expect((await page.locator('a.organize-btn').innerText()).trim() === '', 'botão Organizar ainda tem texto')
  await page.click('a[aria-label="Organizar metas"]')
  await page.waitForSelector('h1:has-text("Organizar metas")')
  const names = () => page.locator('.organize-row b').allInnerTexts()
  const before = await names()
  const h0 = page.locator('.drag-handle').nth(0)
  const box0 = await h0.boundingBox()
  const box2 = await page.locator('.organize-row').nth(2).boundingBox()
  await page.mouse.move(box0.x + box0.width / 2, box0.y + box0.height / 2)
  await page.mouse.down()
  for (let y = box0.y; y <= box2.y + box2.height * 0.8; y += 12) await page.mouse.move(box0.x + box0.width / 2, y)
  await page.mouse.up()
  const dragged = await names()
  expect(dragged.indexOf(before[0]) >= 2, `depois de arrastar: ${dragged.join(', ')}`)
  await page.locator('.drag-handle').nth(dragged.length - 1).focus()
  await page.keyboard.press('ArrowUp')
  const moved = await names()
  expect(moved[moved.length - 2] === dragged[dragged.length - 1], 'seta para cima não moveu')
  await page.click('button:has-text("Pronto")')
  await page.waitForSelector('.goal-card')
  const home = await page.locator('.goal-card:not(.off-day) .goal-name').allInnerTexts()
  const want = moved.filter((n) => home.some((h) => h.trim().startsWith(n)))
  expect(home.map((h) => h.trim()).every((h, i) => h.startsWith(want[i])), `ordem na tela Hoje: ${home.join(', ')}`)
  await page.waitForTimeout(500)
  const pos = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).goals.filter((g) => g.user_id === 'me' && g.position != null).length, KEY)
  expect(pos >= 2, 'ordem não foi salva')
})

await step('meta semanal escolhe dias e só deixa salvar com dias suficientes', async () => {
  await go('#/meta/nova')
  await page.locator('label:has-text("Nome") input').fill('Cinema')
  await page.click('.type-option:has-text("Semanal")')
  await page.locator('label:has-text("Dias por semana") input').fill('3')
  await page.click('button:has-text("Dias da semana")')
  await page.locator('.field-warn', { hasText: 'pelo menos 3 dias' }).waitFor({ timeout: 2000 })
  await page.locator('label:has-text("Dias por semana") input').fill('1')
  expect((await page.locator('.field-warn').count()) === 0, 'aviso continuou com 1x por semana')
  await page.click('button.primary.big')
  await page.waitForSelector('h1:has-text("Cinema")', { timeout: 4000 })
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).goals.find((g) => g.title === 'Cinema'), KEY)
  expect(saved.type === 'weekly' && JSON.stringify(saved.weekdays) === '[0,6]', `salvou: ${saved.type} ${JSON.stringify(saved.weekdays)}`)
})

await step('quem entra com Google só escolhe o nome e cria a conta', async () => {
  await go('#/boas-vindas')
  await page.waitForSelector('h1:has-text("Quase lá!")')
  await page.locator('label:has-text("Seu nome") input').fill('Novo Amigo')
  await page.click('button.primary.big:has-text("Criar conta")')
  await page.waitForSelector('.goal-card', { timeout: 4000 })
  const name = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).profiles.find((p) => p.id === 'me')?.name, KEY)
  expect(name === 'Novo Amigo', `nome salvo: ${name}`)
})

await step('páginas de privacidade e termos abrem sem precisar entrar', async () => {
  await go('#/privacidade')
  await page.waitForSelector('h1:has-text("Política de Privacidade")')
  await page.click('.legal a:has-text("Termos de Uso")')
  await page.waitForSelector('h1:has-text("Termos de Uso")')
})

await step('atalho Marcar hoje abre o painel e marca a meta', async () => {
  await go('#/?marcar=1')
  await page.waitForSelector('[role=dialog][aria-label="Marcar hoje"]')
  const row = page.locator('.mark-row', { hasText: 'Meditar' })
  const btn = row.locator('button.check-btn')
  const was = await btn.getAttribute('aria-pressed')
  await btn.click()
  expect((await btn.getAttribute('aria-pressed')) !== was, 'botão não mudou na hora')
  await page.click('[role=dialog] button:has-text("Pronto")')
  await page.waitForSelector('[role=dialog]', { state: 'detached' })
  expect(!(await page.evaluate(() => location.hash.includes('marcar'))), 'endereço continuou com marcar')
})

await step('marcar a meta num aparelho atualiza a tela Hoje aberta no outro', async () => {
  const other = await ctx.newPage()
  await other.goto(site.url)
  const card = other.locator('.goal-card', { hasText: 'Meditar' }).locator('button.check-btn').first()
  await card.waitFor({ timeout: 5000 })
  const before = await card.getAttribute('aria-pressed')
  await go('#/?marcar=1')
  await page.waitForSelector('[role=dialog][aria-label="Marcar hoje"]')
  await page.locator('.mark-row', { hasText: 'Meditar' }).locator('button.check-btn').click()
  await page.click('[role=dialog] button:has-text("Pronto")')
  await other.waitForFunction((was) => {
    const c = [...document.querySelectorAll('.goal-card')].find((e) => e.textContent.includes('Meditar'))
    return c && c.querySelector('button.check-btn')?.getAttribute('aria-pressed') !== was
  }, before, { timeout: 5000 })
  await other.locator('.sync-bar.ok', { hasText: 'outro aparelho' }).waitFor({ timeout: 3000 })
  expect((await page.locator('.sync-bar', { hasText: 'outro aparelho' }).count()) === 0, 'aparelho que marcou também mostrou o aviso')
  await other.close()
})

await step('trocar a aparência num aparelho muda no outro', async () => {
  const other = await ctx.newPage()
  await other.goto(site.url)
  await other.waitForSelector('h1')
  await go('#/configuracoes')
  await page.click('button.theme-opt:has-text("Claro")')
  await page.locator('.switch', { hasText: 'Hoje no lado direito' }).locator('input').check()
  await other.waitForFunction(() => document.documentElement.dataset.theme === 'light', null, { timeout: 5000 })
  await other.waitForFunction(() => localStorage.getItem('metas-today-right') === '1', null, { timeout: 5000 })
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).profiles.find((p) => p.id === 'me')?.prefs?.appearance, KEY)
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).profiles.find((p) => p.id === 'me')?.prefs?.appearance?.today_right === true, KEY, { timeout: 3000 }).catch(() => {})
  const a = await saved()
  expect(a?.theme === 'light' && a?.today_right === true, `aparência não ficou na conta: ${JSON.stringify(a)}`)
  await page.click('button.theme-opt:has-text("Escuro")')
  await page.locator('.switch', { hasText: 'Hoje no lado direito' }).locator('input').uncheck()
  await other.waitForFunction(() => document.documentElement.dataset.theme === 'dark' && localStorage.getItem('metas-today-right') === '0', null, { timeout: 5000 })
  await other.close()
})

await step('novo projeto é feito só de metas com níveis, sem etapas', async () => {
  await go('#/projeto/novo')
  await page.locator('label:has-text("Nome") input').first().fill('Meia maratona')
  await page.click('button:has-text("Criar meta")')
  await page.locator('label:has-text("Nome da meta") input').fill('Pedalar')
  await page.locator('label:has-text("Começa com") input').fill('10')
  await addLevels(['20', '30'])
  await page.click('button:has-text("Adicionar meta")')
  await page.locator('.draft-goal', { hasText: 'Pedalar' }).waitFor()
  await page.click('button[aria-label="Editar Pedalar"]')
  expect((await page.locator('label:has-text("Começa com") input').inputValue()) === '10', 'editar não trouxe os valores')
  await addLevels(['40'])
  await page.click('button[aria-label="Tirar nível 40 km"]')
  await addLevels(['40'])
  await page.click('button:has-text("Salvar meta")')
  await page.locator('.draft-goal', { hasText: '10 › 20 › 30 › 40' }).waitFor({ timeout: 2000 })
  expect((await page.locator('.draft-goal', { hasText: 'Pedalar' }).count()) === 1, 'meta editada ficou duplicada')
  await page.click('button:has-text("Ligar uma minha")')
  await page.locator('[role=dialog] .create-option', { hasText: 'Meditar' }).click()
  expect((await page.locator('input[aria-label="Nova etapa"], .steps-toggle').count()) === 0, 'formulário não deveria ter etapas')
  await page.click('button.primary.big:has-text("Criar projeto")')
  await page.waitForSelector('h3:has-text("Metas do projeto")', { timeout: 5000 })
  await page.locator('.project-goal', { hasText: 'Pedalar' }).locator('text=Nível 1/4').waitFor({ timeout: 3000 })
  await page.locator('.project-goal', { hasText: 'Meditar' }).waitFor({ timeout: 3000 })
  expect((await page.locator('h3.section-title:has-text("Etapas")').count()) === 0, 'projeto novo não deveria mostrar etapas')
  await page.click('a:has-text("Editar")')
  await page.click('a[aria-label="Editar Pedalar"]')
  await page.waitForURL(/\/meta\/.+\/editar/, { timeout: 3000 })
})

await step('trocar senha pede a atual e confere as duas novas', async () => {
  await go('#/configuracoes')
  await page.click('button.account-row')
  const sheet = page.locator('[role=dialog][aria-label="Trocar senha"]')
  await sheet.locator('label:has-text("Senha atual") input').fill('teste123')
  await sheet.locator('label:has-text("Nova senha") input').first().fill('nova1234')
  await sheet.locator('label:has-text("Repita") input').fill('outra123')
  await sheet.locator('button.primary').click()
  expect((await sheet.locator('.error').innerText()).includes('não são iguais'), 'não avisou senhas diferentes')
  await sheet.locator('label:has-text("Repita") input').fill('nova1234')
  await sheet.locator('button.primary').click()
  await sheet.waitFor({ state: 'detached', timeout: 3000 })
  await page.locator('.toast', { hasText: 'Senha trocada' }).waitFor({ timeout: 3000 })
})

await step('nenhum erro de JavaScript na página', async () => expect(!pageErrors.length, pageErrors.join(' | ')))

await browser.close()
site.close()
console.log('\nTestes sem internet:')
for (const [s, n, why] of results) console.log(`${s === 'ok' ? '✓' : '✗'} ${n}${why ? ` — ${why}` : ''}`)
if (results.some(([s]) => s !== 'ok')) process.exit(1)
