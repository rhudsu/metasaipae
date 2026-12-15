# Contexto: Metas com Amigos no relógio Amazfit Bip 6

Resumo de tudo o que foi conversado, decidido, feito e planejado (dezembro de 2026). Serve para retomar o trabalho em outra sessão ou passar para outra pessoa.

---

## 1. Ponto de partida

- **Projeto:** `rhudsu/metasaipae` no GitHub ("Metas com Amigos"), publicado em https://metasaipae.vercel.app
- **Stack:** PWA em React 19 + Vite, Supabase (Postgres com RLS, login Google e e-mail/senha, Storage, Realtime, Edge Function `lembretes` para Web Push) e Vercel.
- **Pasta local:** o projeto não estava clonado na máquina. Foi clonado em `C:\Users\rhdsu\Documents\Hudson\Projetos\metasaipae`.
- **Branch de produção:** `main`. Não existe `master`.
- **Pedido inicial:** levar o app para o relógio, com o relógio falando com o celular e o celular com a aplicação, para marcar, incluir e ver as metas de forma sincronizada.

### Pontos do código que tornaram o relógio viável

- **Check-in:** é um upsert em `checkins` por `(goal_id, day)`. Repetir o mesmo envio não duplica.
- **Offline:** já existia uma fila para quando não há internet (`src/lib/outbox.js`).
- **Tempo real:** já existia nas tabelas `goals` e `checkins` (`src/lib/live.js`). Uma marcação feita em outro aparelho aparece sozinha no PWA.
- **Tipos de meta** (`src/lib/goalTypes.js`):
  - `daily`, `weekly` e `avoid`: sim/não. Um `avoid` com `track_slips` usa "Furei", gravado com `value = -1`.
  - `count` e `liquid`: quantidade com botões `+`.
  - `time`: minutos, com cronômetro.
- **Datas:** o campo `day` é a data local da pessoa e a semana começa na segunda-feira. `weekdays` vai de 0 (domingo) a 6.

## 2. Análise de possibilidades

Um PWA não consegue falar com o relógio, porque a ponte entre celular e relógio só existe para apps nativos. Foram levantados três caminhos genéricos: notificações com botão de ação, um app próprio no relógio e o celular nativo como ponte.

**Decisão do usuário: fazer exclusivamente para o Amazfit Bip 6.**

### Bip 6, segundo a documentação da Zepp

- **Sistema:** Zepp OS 5.0, API_LEVEL 4.2.
- **Tela:** quadrada, 390 × 450.
- **deviceSource:** 9765120 (China), 9765121 e 10158337.
- **Como funciona um app Zepp OS:** são três partes.
  - **Device App:** as telas, rodando no relógio.
  - **Side Service:** roda dentro do app Zepp no celular e é a única parte com internet, via `fetch`.
  - **Settings App:** uma página de ajustes dentro do app Zepp.
- **Comunicação:** relógio e celular conversam por Bluetooth com a biblioteca `@zeppos/zml` (`this.request` / `onRequest`). Esse é exatamente o modelo "relógio → celular → aplicação" que o usuário descreveu.

## 3. Arquitetura escolhida

```
Relógio (Bip 6)  ⇄ Bluetooth ⇄  App Zepp no celular  ⇄ internet ⇄  Supabase  ⇄  PWA (tempo real)
 page/*                          app-side/index.js                  rpc watch_*
```

### Decisões

1. **Sem Edge Function nova.** O backend é feito só com funções SQL (RPC) `security definer`, chamadas pelo PostgREST com a chave pública (cabeçalho `apikey`). Basta rodar um SQL; não há nada para publicar.
2. **Pareamento por código.** O relógio mostra 6 dígitos, que valem 10 minutos, e a pessoa digita o código no PWA em **Configurações → Relógio**. Funciona também para quem entra com Google, que não tem senha. O app Zepp consulta a cada 3 segundos se o código já foi confirmado.
3. **Token por relógio.** O segredo gerado no `watch_pair_start` vira o token. Ele fica só no app Zepp (`settingsLib`) e o banco guarda apenas o hash SHA-256. O relógio não vê o token.
4. **Mesmas regras do app.** O relógio segue `can_log_day` e `photo_ok` (metas com foto obrigatória são marcadas só pelo celular) e só acessa as metas da própria pessoa.
5. **Data local enviada pelo relógio.** O relógio manda a data dele (sensor `Time`), porque o banco roda em UTC.
6. **Offline no relógio.** O que é tocado aparece na hora e entra numa fila em `localStorage`. Quem envia é o celular, pelo método `SYNC`, que manda a fila e devolve as metas do dia. Um erro de regra (ex.: meta pede foto) descarta aquele item e segue com os outros.
7. **Botões `+` somam no servidor** (`p_add = true`), para não perder marcações feitas ao mesmo tempo no celular e no relógio.

## 4. O que foi feito

**Branch:** `feat/amazfit-bip6`. **Commit:** `ff16f21` ("App para o Amazfit Bip 6: marcar metas pelo relógio, sincronizado com o app"). O branch já está no GitHub, mas não há pull request.

### Banco: `supabase/migrations/018_relogio.sql`

O mesmo conteúdo também foi acrescentado ao final do `supabase/schema.sql`.

**Tabelas:**
- `watch_pairings`: código, hash do segredo, nome do aparelho, `user_id` e validade. Tem RLS ligado e nenhuma política, então só as funções acessam.
- `watch_tokens`: id, `user_id`, `token_hash`, nome do aparelho, `created_at` e `last_used_at`. As políticas permitem ver e apagar só os próprios.

**Funções:**
- `watch_hash`: hash SHA-256 de um texto.
- `watch_pair_start(p_device)`: relógio pede um código.
- `watch_pair_confirm(p_code)`: PWA logado confirma o código.
- `watch_pair_claim(p_secret)`: app Zepp pergunta se já foi confirmado.
- `watch_user(p_token)`: uso interno; sem permissão para `anon` e `authenticated`.
- `watch_today(p_token, p_day)`: devolve as metas do dia com o valor de hoje e `week_done`.
- `watch_checkin(p_token, p_goal, p_day, p_value, p_add)`: marca uma meta.
- `watch_disconnect(p_token)`: relógio se desconecta.

**Permissões:** `watch_pair_confirm` só para `authenticated`. As demais funções do relógio liberadas para `anon` e `authenticated`.

### PWA

- `src/components/WatchCard.jsx`: card "Relógio" em Configurações, para digitar o código, listar os relógios conectados e desconectar.
- `src/lib/api.js`: `confirmWatch`, `getWatches` e `disconnectWatch`.
- `src/lib/apiDemo.js`: as mesmas funções no modo demonstração.
- `src/pages/Settings.jsx` e `src/styles.css`: encaixe do card e estilos.
- `README.md`: link para o app do relógio.

### App do relógio: `relogio-amazfit/`

- `app.json`: config v3, `appId` provisório `1000001`, API compatível com 3.0 e alvo 4.2, plataforma quadrada com 390 de largura, permissões `data:os.device.info` e `device:os.local_storage`.
- **Telas no relógio:**
  - `page/home`: tela "Hoje", com "X de Y feitas", barra de progresso por meta, a seção "Fora do dia", o estado da sincronização e o botão "Atualizar".
  - `page/goal`: controles conforme o tipo — "Marcar feito" ou "Fiquei limpo", "Furei" com toque duplo de confirmação, botões `+` pela unidade, cronômetro que continua contando fora da tela e "Zerar o dia".
  - `page/pair`: mostra o código, consulta a cada 3 segundos e mantém a tela acesa.
- `app-side/index.js`: a ponte com o Supabase. Métodos `SYNC`, `PAIR_START`, `PAIR_CHECK` e `DISCONNECT`. Se o banco responder que o token não vale mais (erro `28000`), sai da conta sozinho.
- `setting/index.js`: página no app Zepp com o estado da conexão e o botão "Desconectar".
- **Utilitários:**
  - `utils/goals.js`: regras puras, sem dependência do Zepp, testadas no Node.
  - `utils/store.js`: cache e fila no relógio.
  - `utils/ui.js`: peças de tela.
- `tests/goals.test.mjs`: 7 testes (`npm test`).
- `assets/default.s/icon.png`: ícone de 248 px feito a partir do ícone do PWA.
- `README.md`: passo a passo de instalação e de pareamento.

### Verificações feitas

| O quê | Resultado |
|---|---|
| Testes do PWA (`npx vitest run`) | 127 passaram, incluindo o teste que confere se os endpoints batem com o `schema.sql` |
| `vite build` normal e modo demonstração | Compilaram |
| `npm test` do relógio | 7 passaram |
| `zeus build` (Zeus CLI 1.10.3) | Gerou o `.zab` com pacote para a tela quadrada 390×450 |
| SQL num Postgres em memória (PGlite) | Pareamento, código expirado, confirmar sem login (recusado), somar, marcar, zerar, meta com foto (recusada, sem gravar), meta de outra pessoa (recusada), token falso (erro 28000), hash no lugar do token, desconectar e permissões: tudo como esperado. A migração roda duas vezes sem erro. |
| Card Relógio no modo demonstração | Funcionou: digitou o código e o relógio apareceu na lista |

**Não testado:** o app num Bip 6 real ou no simulador. O visual e o toque nas linhas da lista (`addEventListener` em retângulo e texto) ainda precisam ser confirmados no aparelho.

## 5. Onde paramos: aplicar no Supabase sem afetar a `main`

**Pedido do usuário:** aplicar as alterações no Supabase, mas só se elas não mudarem o funcionamento atual da `main`, verificando isso antes.

### Já verificado pelo código

- A migração só cria objetos novos (`watch_*`): duas tabelas, as políticas dessas tabelas, as funções e as permissões das funções.
- Não altera nenhuma tabela, coluna, política, função, gatilho ou publicação de tempo real que já exista. `can_log_day` e `photo_ok` são apenas chamadas.
- A `main` não referencia nada `watch_*` (busca em `src`, `supabase/functions` e `scripts`).
- Efeito colateral único: quando um relógio marca uma meta, há uma gravação em `checkins`. O PWA da `main` recebe isso pelo tempo real, como se fosse outro aparelho.

### Bloqueio atual

- Não há Supabase CLI, `psql` nem credenciais do banco na máquina.
- O painel (`https://supabase.com/dashboard/project/wfzxuwsvzcrmsaqokbix/sql/new`) foi aberto no navegador embutido, mas pediu login. **O usuário precisa entrar com a conta dele.** A senha não é digitada pelo Claude.
- Aviso visto no painel: manutenção do Supabase em 15/12, das 10:15 às 11:15.

### Próximos passos planejados (nessa ordem)

1. **Consulta só de leitura** no SQL Editor, para confirmar no banco real:
   - Que não existe nenhuma tabela ou função `watch_*`. Se existir, o `create or replace` substituiria e o `create table if not exists` pularia em silêncio.
   - Que existem `can_log_day(uuid, date)` e `photo_ok(uuid, numeric, text)`, as colunas `goals.track_slips`, `require_photo`, `weekdays`, `position` e `archived`, as colunas `checkins.note` e `photo_url`, e a restrição única `(goal_id, day)`.
   - Quais gatilhos existem em `checkins` (o que dispara quando o relógio marca).
   - Se a função `sha256()` está disponível.
2. **Retrato do banco antes**, para comparar depois. É uma impressão digital de tudo que não é `watch_*`:

   ```sql
   select md5(string_agg(x, '|' order by x)) as retrato from (
     select 'fn:' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')=' || md5(pg_get_functiondef(p.oid)) as x
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname not like 'watch%' and p.prokind = 'f'
     union all select 'acl:' || p.proname || '=' || coalesce(array_to_string(p.proacl, ','), '')
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname not like 'watch%'
     union all select 'pol:' || tablename || '.' || policyname || '=' || md5(coalesce(qual, '') || coalesce(with_check, '') || cmd || array_to_string(roles, ','))
       from pg_policies where schemaname = 'public' and tablename not like 'watch%'
     union all select 'col:' || table_name || '.' || column_name || ':' || data_type
       from information_schema.columns where table_schema = 'public' and table_name not like 'watch%'
     union all select 'trg:' || tgname || '=' || md5(pg_get_triggerdef(oid)) from pg_trigger where not tgisinternal
     union all select 'pub:' || tablename from pg_publication_tables where pubname = 'supabase_realtime'
   ) s;
   ```

3. **Aplicar** o `018_relogio.sql` dentro de `begin; … commit;`, com teste rápido das funções antes do commit.
4. **Retrato depois:** tem que dar o mesmo valor do passo 2.
5. **Conferir permissões:** `anon` não executa `watch_user` nem `watch_pair_confirm`; `anon` executa `watch_today`.
6. Se qualquer verificação falhar: **não aplicar** e avisar o usuário.

## 6. Pendências depois do banco

- Abrir o pull request de `feat/amazfit-bip6` para `main` e publicar o PWA, para o card "Relógio" aparecer em produção. Link para abrir o PR: https://github.com/rhudsu/metasaipae/pull/new/feat/amazfit-bip6
- Instalar no Bip 6 pelo modo desenvolvedor:
  - No computador: `npm i -g @zeppos/zeus-cli`, depois `npm install` dentro de `relogio-amazfit`, `zeus login` e `zeus preview`.
  - No celular: ativar o modo desenvolvedor no app Zepp (Perfil → Configurações → Sobre, tocar 7 vezes no ícone) e escanear o QR code.
- Testar no aparelho real: visual, toques, cronômetro, fila sem conexão e pareamento.
- Para publicar na loja Zepp: criar o app em https://console.zepp.com e trocar o `appId` `1000001`.

## 7. Limites conhecidos

- O app Zepp precisa estar instalado e com permissão de rodar em segundo plano: é ele que tem internet.
- Metas com foto obrigatória são marcadas só pelo celular.
- Botões `+`: se a resposta se perder depois de o banco já ter gravado, o reenvio pode somar duas vezes. É raro e dá para corrigir com "Zerar o dia".
- O pareamento usa um código curto. Alguém logado poderia tentar adivinhar um código pendente nos 10 minutos de validade, mas isso só ligaria o relógio de outra pessoa à conta de quem adivinhou, sem expor os dados de ninguém.
- Os lembretes continuam como notificação do celular, que o Bip 6 já espelha.

## 8. Fontes

- Lista de aparelhos Zepp OS: https://docs.zepp.com/docs/reference/related-resources/device-list/
- Side Service: https://docs.zepp.com/docs/guides/framework/side-service/intro/
- Exemplos oficiais: https://github.com/zepp-health/zeppos-samples
- ZML: https://www.npmjs.com/package/@zeppos/zml
