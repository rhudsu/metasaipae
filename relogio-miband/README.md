# Metas na Xiaomi Smart Band 10

App do Metas com Amigos para a Mi Band 10, com as mesmas funções do Metas no Amazfit Bip 6.

```
Mi Band 10  ⇄ Bluetooth (Mi Fitness)  ⇄  App "Metas" no Android  ⇄ internet ⇄  Supabase  ⇄  PWA
 band/ (Vela JS, .rpk)                     android/ (Java, .apk)                       rpc watch_*
```

A pulseira não tem internet e só conversa com um app Android que tenha o **mesmo nome de pacote** (`app.metasaipae.pulseira`) e a **mesma assinatura**. Por isso são dois apps, gerados juntos. Não funciona com iPhone. O banco é o mesmo do Bip 6 (funções `watch_*`), sem migração nova.

O mesmo app Android também é a **casca do site**: o ícone "Metas" abre https://metasaipae.vercel.app em tela cheia pelo Chrome (Trusted Web Activity). A pulseira é opcional e fica desligada até a pessoa ligar.

## Casca do site (Android)

- **Abertura:** o `LauncherActivity` da biblioteca `androidbrowserhelper`, configurado no `AndroidManifest.xml`. Login, lembretes, câmera e offline são os do próprio site no Chrome.
- **Links:** convites e outros links de `metasaipae.vercel.app` abrem no app.
- **Pulseira:** `PulseiraActivity`, aberta em Configurações → Relógio → Mi Band → Abrir, ou segurando o ícone do app.
- **Barra de endereço:** some quando `public/.well-known/assetlinks.json` está publicado com a digital SHA-256 da chave que assinou o APK. O workflow mostra a digital no resumo da execução e avisa quando ela não bate.
- **Ícones:** círculo laranja no app (`ic_launcher*.xml`) e azul no PWA (`public/icon-*.png`), para não confundir os dois.
- **Não mude** o nome do pacote nem a chave: a pulseira e o `assetlinks.json` dependem dos dois.

## Widgets (Android)

Seis widgets de tela inicial: **Hoje**, **Uma meta**, **Quadradinhos**, **Cronômetro**, **Amigos** e **Frequência**. O desenho de referência está em `mockups/widgets.html`.

- **Conta:** o login do site fica no Chrome e o app não o vê. Por isso os widgets se conectam como um relógio: `ConectarActivity` pede um código, abre `/conectar?codigo=…` em uma aba do Chrome e a pessoa só confirma; o site volta para o app por `metas://conectado`. Se a página não abrir, o código pode ser copiado e colado em Configurações → Relógio.
- **Dados:** `Sync` usa as funções `watch_*`. Frequência precisa da migração `supabase/migrations/026_widget_frequencia.sql`.
- **Sem internet:** o toque aparece na hora e entra numa fila (`Store`); `SyncJob` envia quando a conexão volta.
- **Atualização:** a cada toque e a cada 30 minutos, que é o mínimo do Android. O que é marcado no site pode levar esse tempo para aparecer.
- **Prévias:** as imagens da lista de widgets saem do mockup com `node relogio-miband/scripts/previas-dos-widgets.mjs`.
- **Código:** `Goals` (regras), `Store` (dados e fila), `Sync` (internet), `Widgets` (desenho), `WidgetReceiver` (toques). Um widget novo precisa de uma classe que estende `BaseWidget`, um `res/xml/widget_*.xml`, um layout e a entrada no manifesto.

## Pastas

- `band/`: app da pulseira (Vela JS).
  - `src/pages/home`: tela Hoje, uma meta por vez.
  - `src/pages/goal`: opções da meta.
  - `src/pages/feed`: posts dos amigos com reações.
  - `src/pages/pair`: conectar com código.
  - `src/common/`: regras. `goals.js` e `feed.js` são cópias exatas das do Bip 6, e um teste confere isso. `store.js` guarda a fila offline, `link.js` conversa com o celular, `hold.js` cuida de tocar, segurar e arrastar, e `screen.js` monta a tela Hoje.
- `android/`: app do celular. Recebe os pedidos da pulseira e chama o Supabase, como o `app-side` do Bip 6. Roda como serviço com notificação fixa, porque o HyperOS fecha apps parados.
- `mockup/`: mockup interativo usado para desenhar as telas.
- `scripts/`: baixa o SDK da Xiaomi e exporta a chave do APK para o `.rpk`.

## Como usar na pulseira

1. Na pulseira, deslize para cima e para baixo para trocar de meta.
2. A pílula grande embaixo faz a ação da meta:
   - tocar marca, soma ou inicia;
   - segurar abre as opções;
   - nas metas de quantidade, segurar e arrastar escolhe +200, +300 ou +500;
   - no cronômetro rodando, segurar pausa, e segurar mais para e salva.
3. Segurar o cartão também abre as opções.
4. O último cartão, "Amigos", abre os posts. Neles, deslize para cima e para baixo e toque numa reação para enviar. Tocar de novo tira a reação.
5. Deslizar para a direita é o "voltar" do sistema.
6. A borda da tela mostra a sincronização:
   - branca pulsando: sincronizando;
   - verde: deu certo;
   - vermelha: sem conexão.

   O que for marcado sem conexão fica numa fila e é enviado depois.
7. As preferências (esconder metas, vibrar, mostrar a próxima, tempo de segurar, piscar a borda, posts) são as mesmas do Bip 6, em Configurações → Relógio no app.

## Gerar os arquivos

O GitHub Actions (workflow **Mi Band 10**) gera os dois arquivos a cada push que mexe em `relogio-miband/`. Eles ficam no artefato `metas-mi-band-10`:

- `metas-pulseira-celular-<versão>.apk`: o app do celular;
- `metas-pulseira-<versão>.rpk`: o app da pulseira;
- `metas-teste-tela-<versão>.rpk`: tela mínima para conferir se o pacote abre.

A versão vem de `band/src/manifest.json` (o .apk usa o mesmo número). Sem os segredos da chave, o nome ganha também o número da build (`-b12`): só instale juntos arquivos com o mesmo final.

**Chave fixa (recomendado):** em GitHub → Settings → Secrets and variables → Actions, crie dois segredos:

- `MIBAND_KEYSTORE_B64`: o conteúdo de `metas-pulseira.jks.base64.txt`;
- `MIBAND_STORE_PASS`: a senha de `senha.txt`.

A chave fica em `relogio-miband/chave/`, só no computador de quem publica e fora do git: guarde uma cópia, porque sem ela não dá para atualizar o app. Sem os segredos, cada execução cria uma chave nova, e aí é preciso instalar o `.apk` e o `.rpk` da mesma execução (e desinstalar os antigos antes).

### No computador (opcional)

```bash
bash relogio-miband/scripts/baixar-sdk-xiaomi.sh
cp relogio-miband/android/keystore.properties.example relogio-miband/android/keystore.properties   # preencha
bash relogio-miband/scripts/chave-da-pulseira.sh caminho/metas-pulseira.jks SENHA metas
cd relogio-miband/android && gradle :app:assembleRelease      # ou abra a pasta no Android Studio
cd ../band && npm install && npx aiot release                  # gera dist/*.rpk
```

## Instalar

1. **Celular (Android):** instale o `.apk` e abra o **Metas**, entre em **Configurações → Relógio → Mi Band → Abrir** (ou segure o ícone do app → **Pulseira**) e toque em **Ligar a pulseira**. Ele procura a pulseira pelo Mi Fitness e pede permissão. Aceite. Toque em "Não deixar o sistema fechar este app" e libere o app da economia de bateria.
2. **Pulseira:** instale o `.rpk` (passo a passo em `COMO-INSTALAR-RPK.md`). No Mi Fitness global, a página de apps de terceiros fica escondida e só abre pelo computador, com ADB (projeto xiaomi-band-development). O caminho mais simples é o AstroBox: ele usa a chave da pulseira tirada dos logs do Mi Fitness, e depois você volta a usar o Mi Fitness normalmente. A Band 10 **Pro** com firmware global não aceita apps de terceiros.
3. Na pulseira, abra o **Metas** e toque em **Conectar**. Digite o código de 6 dígitos no app, em **Configurações → Relógio**.

## Se não conectar

Veja também `VIABILIDADE-PRATICA.md`: a versão global do Mi Fitness pode bloquear a conversa para apps que a Xiaomi não autorizou.

- Em celular Xiaomi, ligue a **inicialização automática** do Metas e do Mi Fitness, e deixe a bateria de ambos em "sem restrições".

- O app do celular mostra o estado da ponte e um registro do que aconteceu.
- "Pulseira não conectada ao Mi Fitness": abra o Mi Fitness e confira se a pulseira está ligada a ele.
- A pulseira diz "Sem conexão com o celular":
  - confira se a pulseira está ligada no app Metas, ou com a notificação fixa;
  - confira se o `.apk` e o `.rpk` têm a mesma chave (a Xiaomi recusa em silêncio quando não têm).
- Se você trocou de chave, desinstale os dois e instale de novo.
