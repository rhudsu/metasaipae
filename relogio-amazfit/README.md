# Metas no Amazfit Bip 6

App de relógio (Zepp OS) para ver e marcar as metas do dia no **Amazfit Bip 6**, sincronizado com o Metas com Amigos.

```
Relógio (Bip 6)  ⇄ Bluetooth ⇄  App Zepp no celular  ⇄ internet ⇄  Supabase  ⇄  PWA
 page/*                          app-side/index.js                  rpc watch_*
```

- **No relógio** (`page/`): tela "Hoje" com **uma meta por vez** (carrossel). A parte de cima só mostra informação; os toques ficam na **zona de baixo** (a partir de y 279), porque em alguns Bip 6 a parte de cima da tela não responde:
  - zona de baixo: esquerda = meta anterior, meio = ação principal, direita = próxima; arrastar para os lados também troca (uma meta por arrastada);
  - metas de quantidade: o valor escolhido fica no meio e os outros dois nos lados; tocar num lado escolhe aquele valor (fica guardado), tocar no meio soma; para trocar de meta, arraste;
  - cronômetro: o tempo roda grande no meio do cartão. Rodando, é preciso **segurar** para pausar (a pílula vai enchendo). Pausado, um toque continua e segurar para e salva os minutos;
  - botão físico: clique = ação principal, clique duplo = próxima, toque longo = opções da meta (com cronômetro ligado, o toque longo pausa ou para);
  - ação principal por tipo: Marcar/Desmarcar, Fiquei limpo, Furei (pede confirmação), +valor escolhido (ex.: +300 ml), Iniciar/Pausar/Continuar;
  - opções (toque longo): outros valores, cronômetro, "Zerar o dia" (pede confirmação), Atualizar e Voltar, também uma por vez.
  - Nos ajustes do app Zepp dá para dizer que a tela inteira funciona; aí o toque vale na tela toda.
- **No celular** (`app-side/`): roda dentro do app Zepp. Guarda o token do relógio e chama as funções `watch_*` do Supabase.
- **Ajustes** (`setting/`): página dentro do app Zepp com o estado da conexão, o botão "Desconectar", quais metas aparecem no relógio, mostrar a próxima meta, vibrar, abrir na primeira meta que falta, esconder metas fora do dia, tempo de segurar (0,6/0,9/1,5 s) e onde a tela aceita toque.
- **Sem conexão:** o que for marcado no relógio aparece na hora e fica numa fila (`utils/store.js`). A fila é enviada quando o celular estiver por perto.
- **Tempo real:** o que é marcado no relógio aparece no PWA pelo canal de tempo real que já existe. O relógio busca os dados de novo ao abrir o app ou ao tocar em "Atualizar".

## 1. Banco (uma vez)

No Supabase, abra o **SQL Editor**, cole o arquivo `supabase/migrations/018_relogio.sql` e clique em **Run**. O script pode ser rodado de novo sem problema.

Ele cria:
- `watch_pairings`: códigos de 6 dígitos que valem 10 minutos.
- `watch_tokens`: um token por relógio. O banco guarda só o hash; quem tem o token é o app Zepp.
- As funções `watch_pair_start`, `watch_pair_confirm`, `watch_pair_claim`, `watch_today`, `watch_checkin` e `watch_disconnect`.

O relógio segue as mesmas regras do app: `can_log_day`, metas que exigem foto e só as metas da própria pessoa.

## 2. App web

Publique o branch com o card **Configurações → Relógio**. É lá que a pessoa digita o código mostrado no relógio e pode desconectar relógios.

## 3. Instalar no relógio (modo desenvolvedor)

```bash
npm i -g @zeppos/zeus-cli
cd relogio-amazfit
npm install
zeus login          # conta Zepp (a mesma do app Zepp)
```

No celular, ative o modo desenvolvedor no app Zepp: **Perfil → Configurações → Sobre**, e toque 7 vezes no ícone do Zepp. Depois, em **Perfil → Configurações → Modo desenvolvedor**, toque no **+** no canto de cima e ligue o **Bridge**.

No computador, dentro de `relogio-amazfit`:

```bash
zeus bridge         # entra no modo Bridge
connect             # liga ao app Zepp do celular (mesma conta Zepp)
install             # compila e instala o Metas no relógio
```

Para atualizar depois de uma mudança, basta rodar `install` de novo no mesmo terminal. `uninstall` tira o app do relógio.

Outros comandos:
- `zeus preview` gera um QR code para instalar pelo **Escanear** do modo desenvolvedor, sem o Bridge.
- `zeus build` gera o pacote `.zab` em `dist/`.
- `zeus dev` abre o simulador, que precisa do Zepp OS Simulator instalado.
- `npm test` roda os testes das regras das metas.

## 4. Conectar

1. No relógio, abra **Metas** e toque em **Conectar**. Aparece um código, por exemplo `482 913`.
2. No celular, abra o Metas com Amigos e vá em **Configurações → Relógio**. Digite o código e toque em **Conectar**.
3. Em até 3 segundos o relógio mostra "Conectado" e lista as metas de hoje.

## Publicar na loja Zepp

O `appId` em `app.json` (`1141681`) foi gerado em https://console.zepp.com. Um número que não foi registrado lá faz o relógio recusar a instalação com "failed to unzip". Para publicar, rode `zeus build` e envie o `.zab` pelo console.

## Limites conhecidos

- **App Zepp:** precisa estar instalado e com permissão de rodar em segundo plano no celular. É ele que tem internet; o relógio sozinho não tem.
- **Metas com foto obrigatória:** são marcadas só pelo celular.
- **Botões `+`:** se a resposta do servidor se perder depois de ele já ter gravado, o envio pode repetir e somar duas vezes. É raro e dá para corrigir com "Zerar o dia".
- **Lembretes:** continuam chegando como notificação do celular, que o Bip 6 já espelha.
