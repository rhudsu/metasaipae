# Lançador por botões + app Metas no Bip 6 com tela de toque ruim

Este documento tem duas partes:

- **Parte 1:** relatório do nosso lançador e como colocar o app Metas dentro dele.
- **Parte 2:** como o front do app Metas precisa ser por causa da tela.

Fontes: o código do lançador e do teste de toque, feitos na sessão "Amazfit 6 touch screen debugging"; o código do app Metas, em `relogio-amazfit/`; e as definições oficiais do Zepp OS (`@zeppos/device-types`).

---

## Parte 1: o lançador

### 1.1 O que é

O lançador é um mini-app Zepp OS para o **Amazfit Bip 6**. Foi feito porque **a parte de cima da tela do relógio não responde ao toque**. Ele mostra **um app por vez** e deixa trocar e abrir apps só com a **parte de baixo da tela** e o **botão físico**.

- **Nome no relógio:** "Lançador" (em inglês, "Launcher").
- **appId:** `1085322`.
- **API:** compatível com 3.0, alvo 4.0. Telas redonda (480) e quadrada (390).
- **Permissões:** `data:os.device.info` e `device:os.local_storage`.
- **ZML:** `@zeppos/zml` `^0.0.38`.
- **Onde está o código:** `relogio-lancador/` neste repositório, com os rascunhos de tela em `relogio-lancador/mockup/`. O app de diagnóstico da tela (`touch-test`) foi usado só para medir a área de toque e não ficou no repositório.

### 1.2 Como está organizado

| Arquivo | Onde roda | O que faz |
|---|---|---|
| `utils/catalog.js` | relógio e celular | Catálogo de apps: chave, nome, categoria e cor. Ordem padrão, itens escondidos por padrão, `normalizeConfig` (aceita a configuração salva e põe no fim os itens novos de versões futuras). Não importa nada `@zos/*`, porque também roda no celular. |
| `utils/apps.js` | relógio | Liga cada chave ao ID do app do sistema (`SYSTEM_APP_SPORT`, `SYSTEM_APP_HR` etc.) e às telas internas por nome (`SportScreen`). `buildItems()` monta a lista exibida e sempre põe "Sair" no fim. |
| `page/index.js` | relógio | A tela (detalhes na seção 1.3). |
| `app-side/index.js` | app Zepp no celular | Leva a configuração ao relógio. Responde `GET_CONFIG` e empurra `CONFIG` quando ela muda. |
| `setting/index.js` | app Zepp no celular | Página de ajustes: ligar e desligar cada app e mudar a ordem com ↑ e ↓. Salva em `launcherConfig`. |

### 1.3 Como a tela funciona (390 × 450)

```
 y 0–70    ┌──────────────────────────────┐  barra de título do sistema
 y 72      │ 3 de 15  ▬▬▬▬▬───────────    │  posição + barra
 y 106–212 │ ┌──────────────────────────┐ │
           │ │ SAÚDE                    │ │  cartão na cor da categoria
           │ │ Freq. cardíaca           │ │  (só exibe, sem toque)
           │ └──────────────────────────┘ │
 y 218     │   Próximo: Oxigênio (SpO2)   │
 y 246     │   linha de dica / estado     │
 y 279 ────┼──────────────────────────────┼── a partir daqui o toque funciona
           │   ‹         ( Abrir )      › │  esquerda 30% = anterior
           │   toque nos lados ou arraste │  meio = abrir · direita 30% = próximo
 y 450     └──────────────────────────────┘
```

- **Linha do toque:** o teste de grade mostrou que o toque começa a responder por volta de **y 255**. O lançador usa `TOUCH_TOP = 279` para ter margem.
- **Área de toque:** é um widget `CANVAS` com `CLICK_DOWN`, `MOVE` e `CLICK_UP`.
  - Um toque curto (menos de 18 px de movimento e menos de 700 ms) vale como toque.
  - Arrastar 40 px na horizontal troca de app: para a esquerda vai ao próximo, para a direita ao anterior.
  - Há um intervalo mínimo de 350 ms entre trocas, para não trocar duas vezes.
- **Gesto do sistema:** `onGesture` também troca de app e devolve `true`. Assim, deslizar para a direita não fecha o lançador.
- **Botões físicos** (`onKey`):
  - O **HOME** continua com o sistema.
  - **Botão de baixo:** clique abre, toque longo abre, clique duplo vai para o próximo.
  - `KEY_UP` com clique volta para o anterior.
- **Vibração:** só ao abrir um app (`VIBRATOR_SCENE_SHORT_LIGHT`). Trocar de app não vibra.
- **Lembrança:** guarda o último app aberto (`lastKey`) e volta nele na próxima vez.
- **Abrir apps do sistema:**
  - Tenta três formas de `launchApp({ appId, native: true })` e salva a que funcionou (`variant`).
  - Telas internas são abertas pelo nome, com `launchApp({ url: 'SportScreen', native: true })`.
  - Se o app não abrir em 2,5 s, avisa "não abriu" na linha de estado.
- **Limite já testado:** não dá para abrir um tipo específico de treino. "SportScreen" sempre inicia o último treino usado.

### 1.4 Como adicionar o app Metas ao lançador

Hoje o lançador só abre **apps do sistema**. O Metas é um **mini-app de terceiros** (`appId 1141681`, já registrado no console da Zepp). O próprio `launchApp` aceita isso: basta passar o `appId` e a página, **sem** `native: true`. Pela documentação oficial:

```js
launchApp({ appId: 1000001, url: 'pages/js_widget_sample', params: { type: 1 } })
```

#### Passo 1: catálogo (`utils/catalog.js`)

Crie uma categoria para os apps próprios e ponha o Metas no topo da lista:

```js
export const CATEGORIES = {
  metas: { label: 'Metas', bg: 0x7c2d12, accent: 0xfdba74, web: '#F97316' }, // laranja do PWA
  treino: { ... },
  // ...
}

export const CATALOG = [
  { key: 'metas', name: 'Metas de hoje', cat: 'metas' },
  { key: 'sport_last', name: 'Último treino', cat: 'treino' },
  // ...
]
```

Quem já tem uma configuração salva também recebe o item novo: o `normalizeConfig` põe itens novos e visíveis logo depois do último visível. A pessoa pode mudar a ordem na página de ajustes do app Zepp.

#### Passo 2: ligar a chave ao mini-app (`utils/apps.js`)

```js
// Mini-apps nossos instalados no relógio (não são do sistema).
const MINI_APPS = {
  metas: { appId: 1141681, url: 'page/home/index.page' },
}

export function buildItems(rawConfig, isAvailable) {
  // ... dentro do forEach, ao montar cada app:
  const app = { ...byKey(key), id: SYSTEM_IDS[key], screen: SCREEN_URLS[key], mini: MINI_APPS[key] }
  // ...
}
```

#### Passo 3: disponibilidade e abertura (`page/index.js`)

```js
function available(app) {
  if (app.exit || app.screen || app.mini) return true // checkSystemApp só serve para apps do sistema
  // ...resto igual
}

function attempts(app) {
  if (app.mini) {
    return [{ name: 'mini', run: () => launchApp({ appId: app.mini.appId, url: app.mini.url, params: app.mini.params || {} }) }]
  }
  if (app.screen) { /* ...igual */ }
  // ...
}
```

Também é preciso ajustar o teste em `openCurrent()` para aceitar um mini-app sem `id` numérico:

```js
if (!app.screen && !app.mini && typeof app.id !== 'number') { ... }
```

#### Passo 4 (opcional): atalhos direto para uma ação

Como o `launchApp` aceita `params`, o lançador pode abrir o Metas já numa ação específica:

```js
const MINI_APPS = {
  metas: { appId: 1141681, url: 'page/home/index.page' },
  metas_agua: { appId: 1141681, url: 'page/home/index.page', params: { focus: 'agua' } }, // exemplo
}
```

No Metas, o `app.js` lê os parâmetros em `onCreate(params)` e guarda em `globalData`, e a tela inicial abre focada naquela meta. Isso é para depois; os passos 1 a 3 já resolvem o principal.

#### Passo 5: instalar e testar

1. Os **dois** apps precisam estar instalados no relógio. Cada um entra pelo seu QR code: `zeus preview` na pasta do app.
2. O `appId` usado no lançador precisa ser **o mesmo** do `app.json` do Metas (`1141681`). Um número errado faz o lançador mostrar "Metas de hoje não abriu".
3. Teste no Bip 6: abrir pelo meio da área de toque, abrir pelo botão físico e voltar ao lançador. A volta acontece pelo `onResume`, que limpa o aviso.
4. **Ainda não testado no aparelho:** abrir um mini-app a partir de outro mini-app. A documentação diz que funciona, mas o Bip 6 pode exigir que o app de destino já tenha sido aberto uma vez pela lista do sistema. Se não abrir, o aviso do lançador mostra a tentativa (`mini`) e o `appId`.

#### Alternativa sem mexer no lançador

O Metas também aparece sozinho na lista de apps do sistema. Mas essa lista depende de rolar e tocar na tela inteira, que é justamente o que não funciona bem. Por isso, entrar pelo lançador é o caminho recomendado.

---

## Parte 2: como o front do Metas precisa ser por causa da tela

### 2.1 O problema

O teste de toque (`touch-test`: grade, alvos e toques fantasma) mostrou que **a parte de cima da tela não registra toque**. A resposta começa por volta de **y 255**, e o lançador usa **y 279** como linha segura. Na prática:

- **De y 0 a ~270:** só serve para **mostrar** informação.
- **De y 279 a 450:** é a única faixa em que **tocar e arrastar** funcionam.
- **Botões físicos:** funcionam normalmente. O HOME fica com o sistema; o botão de baixo aceita clique, clique duplo e toque longo.
- **Rolar a página:** rolar exige arrastar na tela, e começando na parte de cima não funciona. Uma interface que depende de rolagem fica pela metade.

### 2.2 Como o app Metas está hoje (e por que não serve)

| Tela | Onde estão os toques | Funciona? |
|---|---|---|
| **Hoje** (`page/home`) | Lista de metas a partir de **y 104**, uma linha de 96 px por meta; botão "Atualizar" no fim da rolagem | ❌ As primeiras metas ficam na zona morta e as outras dependem de rolar |
| **Meta** (`page/goal`) | Botões a partir de **y 210**: "Marcar", "+200 +300 +500", cronômetro e "Zerar" logo abaixo | ⚠️ Só parte deles. A linha de botões `+` fica em cima da linha morta, e "Zerar" depende de rolar |
| **Conectar** (`page/pair`) | Código no alto (só exibe); botão "Gerar outro código" em **y 320** | ✅ |

Conclusão: **o front do Metas precisa ser refeito no mesmo modelo do lançador.**

### 2.3 Regras do novo front

1. **Tela dividida em duas.** De y 0 a 270, só informação. De y 279 a 450, a **zona de ação**, a única com toque. O valor `TOUCH_TOP = 279` fica num único lugar (`utils/ui.js`).
2. **Uma meta por vez, sem rolagem.** A tela "Hoje" vira um **carrossel**: o cartão da meta em cima, "2 de 6" com uma barra, e "Próxima: Leitura". A rolagem da página fica desligada.
3. **A zona de ação sempre igual:** esquerda (30%) para a meta anterior, **meio para a ação principal**, direita (30%) para a próxima meta. Arrastar também troca de meta, como no lançador.
4. **O botão físico faz tudo o que o toque faz:**
   - **Clique:** ação principal da meta (o mesmo que tocar no meio).
   - **Clique duplo:** próxima meta.
   - **Toque longo:** abre as opções da meta (valor, zerar, cronômetro).
   - **`KEY_UP`, se existir:** meta anterior.
   - **HOME:** continua com o sistema.
   - O `onGesture` devolve `true` para deslizar não fechar o app sem querer.
5. **A ação principal muda conforme o tipo da meta**, para quase tudo ser resolvido sem sair da tela "Hoje":

   | Tipo | Meio / clique | Toque longo (opções) |
   |---|---|---|
   | Diária / semanal | **Marcar** ou **Desmarcar** | — |
   | Evitar (marca dias limpos) | **Fiquei limpo** | Desmarcar |
   | Evitar (só marca se furar) | **Furei**, com confirmação | Desfazer |
   | Quantidade (água, páginas…) | **+ valor do meio** (ex.: +300 ml) | Escolher outro valor (+200, +500) ou zerar |
   | Tempo | **Iniciar** ou **Parar** o cronômetro | +5, +15 ou +30 min, ou zerar |
   | Pede foto | Aviso "marque pelo celular" | — |

6. **Opções em lista, uma por vez.** A tela de opções usa o mesmo carrossel: em cima, a opção grande ("+500 ml"); embaixo, ‹ anterior · **Confirmar** · próxima ›. Sem grade de botões.
7. **Confirmação para o que apaga.** "Furei" e "Zerar o dia" pedem um **segundo toque ou clique em até 3 s**. O aviso aparece grande na parte de cima ("Toque de novo para zerar").
8. **Retorno claro:**
   - Vibração leve ao marcar.
   - Uma faixa verde rápida no cartão e o texto de estado na parte de cima ("Marcado · enviando…" → "Sincronizado").
   - A barra da meta e o "3 de 5 feitas" se atualizam na hora.
9. **Tamanhos:** áreas de toque com pelo menos **80 px de altura**, texto de no mínimo **24 px** e o nome da meta com **36–40 px**, diminuindo para nomes longos como no `nameSize()` do lançador. Fundo preto, cartão na cor da meta e alto contraste.
10. **"Atualizar" sem botão.** Sincroniza ao abrir, ao voltar para a tela (`onResume`) e depois de cada marcação. O "Atualizar" manual vira uma opção do toque longo.

### 2.4 Como as telas ficam

**Hoje (carrossel)**

```
 ┌──────────────────────────────┐
 │ Hoje · 2 de 5 feitas         │  y 72
 │ 3 de 6  ▬▬▬▬▬▬───────        │
 │ ┌──────────────────────────┐ │
 │ │ ● BEBER ÁGUA             │ │  cartão na cor da meta
 │ │ 1.200 / 2.000 ml         │ │  valor grande
 │ │ ▬▬▬▬▬▬▬▬▬▬▬──────        │ │  progresso
 │ └──────────────────────────┘ │
 │   Próxima: Leitura           │
 │   Sincronizado               │  estado
 ├──────────────────────────────┤  y 279
 │   ‹        ( +300 )        › │  meio = ação principal
 │   segure o botão: opções     │
 └──────────────────────────────┘
```

**Opções da meta (toque longo)**

```
 ┌──────────────────────────────┐
 │ Beber água · opções          │
 │ ┌──────────────────────────┐ │
 │ │        +500 ml           │ │  opção atual (2 de 5)
 │ └──────────────────────────┘ │
 │   Próxima: Zerar o dia       │
 ├──────────────────────────────┤
 │   ‹      ( Confirmar )     › │
 └──────────────────────────────┘
   opções: +200 · +500 · Iniciar cronômetro (se tempo) · Zerar o dia · Atualizar · Voltar
```

**Conectar:** já está certo. O código fica grande em cima e o botão "Gerar outro código", em y 320, já fica na zona de toque. Basta também aceitar o clique do botão físico como "Gerar outro".

### 2.5 Como implementar (reaproveitando o lançador)

1. **`utils/zone.js`** (novo): extrair do lançador a área de toque (`CANVAS` com `CLICK_DOWN`/`MOVE`/`CLICK_UP`, as regras de toque e de arrastar, `drawZone` com as setas e a pílula do meio) e o tratamento de teclas e gestos, como componente reaproveitável:
   ```js
   createZone({ top: TOUCH_TOP, label: '+300', onPrev, onNext, onMain })
   bindKeys({ onClick: onMain, onDouble: onNext, onLong: onOptions, onUp: onPrev })
   ```
2. **`page/home/index.page.js`:** trocar a lista com rolagem pelo carrossel. A lógica de dados não muda (`view()`, `mark()`, `sync()` e as funções de `utils/goals.js` continuam iguais). Falta só uma função `mainAction(goal)` em `utils/goals.js`, que devolve o rótulo e a operação conforme a tabela da seção 2.3, item 5. Ela pode ser testada no Node, como as outras.
3. **`page/goal/index.page.js`:** vira a tela de "opções" em carrossel.
4. **Linha de toque configurável:** pôr `touchTop` na página de ajustes do app Zepp, com 279 como padrão e 0 para tela boa. O app Zepp manda o valor ao relógio, como o lançador faz com a configuração. Assim, quem tiver tela boa ou trocar o relógio usa a tela inteira.
5. **Testes:**
   - `npm test` para `mainAction` e para a rotação do carrossel.
   - No relógio: rodar o `touch-test` de novo se a linha mudar (película, umidade) e conferir todas as ações **só com o botão físico**.

### 2.6 Checklist de aceite

- [ ] Dá para marcar todas as metas do dia **sem tocar na parte de cima** da tela.
- [ ] Dá para marcar todas as metas do dia **só com o botão físico**.
- [ ] Nenhuma tela depende de rolagem.
- [ ] "Furei" e "Zerar" pedem confirmação.
- [ ] Toda ação dá retorno (vibração e texto) em menos de 0,5 s, mesmo sem o celular por perto, graças à fila.
- [ ] O lançador abre o Metas, e o HOME volta ao relógio normalmente.

---

## Resumo do que falta

Feito em 15/12/2026: o lançador está em `relogio-lancador/` e abre o Metas; o front do Metas usa "carrossel + zona de ação + botão físico"; as migrações 018, 019 e 020 estão no Supabase; e o card "Relógio" está publicado no PWA.

Falta: confirmar no Bip 6 a abertura do Metas pelo lançador.
