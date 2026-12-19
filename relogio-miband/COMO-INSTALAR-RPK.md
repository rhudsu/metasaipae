# Como instalar o Metas na Mi Band 10 (.rpk)

Guia passo a passo para colocar o arquivo `metas-pulseira-<versão>.rpk` na pulseira. Ele foi escrito a partir de relatos de quem já instalou apps de terceiros na Band 9 e na Band 10. **Ainda não foi testado numa pulseira nossa**, então anote o que acontecer de diferente.

## Antes de começar

- **Pulseira:** precisa ser a **Xiaomi Smart Band 10 comum**. A **Band 10 Pro** com firmware global não aceita apps de terceiros.
- **Celular:** Android, com o **Mi Fitness** instalado e a pulseira já conectada nele. iPhone não serve para a ponte (o app do celular é Android).
- **Computador:** Windows, Mac ou Linux, com Bluetooth. É nele que roda o AstroBox (também existe versão para celular).
- **Arquivos:** use o `.apk` e o `.rpk` **da mesma build**: o nome dos dois termina com o mesmo número, por exemplo `metas-pulseira-celular-1.0.2-b5.apk` e `metas-pulseira-1.0.2-b5.rpk` (o `b5` é o número da build). O app do celular também mostra a versão embaixo do título. Os dois são assinados com a mesma chave, e a pulseira só conversa com o app do celular se a chave for igual. Eles estão na pasta `relogio-miband/instalar/` do projeto e na pré-versão `miband-teste` do GitHub.
- Instale e abra o **Metas** (`metas-pulseira-celular-<versão>.apk`) no celular antes, e libere o app da economia de bateria.

## Passo 1: pegar a chave da pulseira (AuthKey)

O AstroBox precisa da "chave de autenticação" da pulseira, um código de 32 caracteres que o Mi Fitness criou ao parear. Ela não muda quando você pareia de novo. **Nunca mande essa chave para ninguém nem cole em issue ou commit.**

Tente nesta ordem:

1. **Pelo próprio AstroBox:** entre com a sua conta Xiaomi e use "Importar dispositivos do Mi Fitness". Na versão 2.2.6 isso falhou para contas fora da China (erro `invalid type: null, expected a sequence`), porque ele só consulta o servidor chinês.
2. **Pelos logs do Mi Fitness (celular):**
   1. Mi Fitness → **Perfil** → **Sobre**.
   2. Toque **10 vezes** no logo até aparecer o modo de desenvolvedor.
   3. Toque em **Compartilhar logs**. O arquivo `.zip` vai para `Download/wearablelog/`.
   4. Abra o zip e procure no arquivo `XiaomiFit.main.log` por `encryptKey`. Os 32 caracteres depois dele são a chave.
3. **Pelo computador:** a ferramenta [Xiaomi-cloud-tokens-extractor](https://github.com/PiotrMachowski/Xiaomi-cloud-tokens-extractor) entra na sua conta Xiaomi e lista as chaves de todos os servidores (escolha o servidor da sua região, por exemplo `sg` ou `de`).

## Passo 2: instalar o AstroBox

Baixe em [astrobox.online/downloads](https://astrobox.online/downloads/). É um projeto da comunidade, não da Xiaomi. Use só esse site.

## Passo 3: conectar a pulseira ao AstroBox

A pulseira só aceita um "dono" por vez, então ela vai sair do Mi Fitness por alguns minutos.

1. Feche o Mi Fitness no celular e **desligue o Bluetooth do celular** para ele não "roubar" a conexão.
2. Na pulseira: **Configurações → Sistema → Conectar a um novo celular** (o nome pode variar um pouco). Ela fica esperando o pareamento.
3. No AstroBox: adicione o dispositivo, cole a **AuthKey** quando pedir e conecte pela opção **SPP**.

## Passo 4: instalar o .rpk

1. No AstroBox, abra a página da pulseira conectada.
2. Na parte de **apps rápidos** (quick apps), toque na engrenagem/configuração e depois em **+**.
3. Escolha `metas-pulseira-<versão>.rpk` e espere a animação de instalação terminar.
4. O ícone **Metas** aparece na lista de apps da pulseira.
5. **Feche o AstroBox por completo.** Ele não é usado no dia a dia, só para instalar ou atualizar.

## Passo 5: voltar a pulseira para o Mi Fitness

Esta é a parte que mais dá problema. Siga na ordem:

1. Nas configurações de **Bluetooth do computador**, toque em **Esquecer** a pulseira.
2. Ligue o Bluetooth do celular e, nas configurações de **Bluetooth do celular**, também **Esqueça** a pulseira, se ela aparecer.
3. **Não** desvincule a pulseira dentro do Mi Fitness. Se desvincular, ela é apagada e volta de fábrica, e o app instalado some.
4. Abra o Mi Fitness, vá na página do dispositivo e mande **reconectar**. Se pedir, confirme o pareamento na pulseira.
5. Depois de reconectar, ligue de novo o **compartilhamento de notificações** do sistema no Mi Fitness. Sem isso, chamadas e avisos podem parar de chegar na pulseira.

## Antes do app completo: a tela de teste (opcional)

Junto com o Metas vem o `metas-teste-tela-<versão>.rpk` ("Metas Teste"). É um app de uma tela só, com um texto e um botão que conta toques. Instale ele primeiro, do mesmo jeito do passo 4: se abrir e o botão contar, o empacotamento está certo e pode instalar o Metas. Depois, desinstale o "Metas Teste" pelo AstroBox.

## Passo 6: primeiro uso

1. No celular, abra o **Metas**, segure o ícone → **Pulseira** (ou Configurações → Relógio → Mi Band → Abrir) e toque em **Ligar a pulseira**. Ele deve mostrar a pulseira encontrada e pedir permissão. Aceite.
2. Na pulseira, abra o **Metas** e toque em **Conectar**. Aparece um código de 6 dígitos.
3. No app Metas (site), vá em **Configurações → Relógio** e digite o código.

## Outro caminho: página escondida do Mi Fitness (com ADB)

Se você não quiser usar o AstroBox, o Mi Fitness global tem uma página de depuração escondida que instala `.rpk`. Ela só abre pelo computador, com o celular ligado por cabo e a depuração USB ativa. O projeto [mhdbaselar/xiaomi-band-development](https://github.com/mhdbaselar/xiaomi-band-development) tem o script `scripts/deploy.sh` que copia o `.rpk` para o celular e abre essa página. Esse caminho não tira a pulseira do Mi Fitness, mas exige instalar o ADB no computador.

## Atualizar o app depois

- Instale sempre o `.apk` e o `.rpk` novos juntos, da mesma build.
- Se o AstroBox recusar a atualização, desinstale o Metas antigo pela lista de apps do AstroBox e instale o novo.
- Se a chave de assinatura mudar (build feita sem os segredos `MIBAND_KEYSTORE_B64` e `MIBAND_STORE_PASS`), desinstale os dois apps antes de instalar de novo.

## Se der errado

| O que aconteceu | O que fazer |
| --- | --- |
| A pulseira reinicia ao abrir o Metas | Era o defeito da versão 1.0.0 (pacote com `exports` solto), corrigido na 1.0.1. Desinstale a 1.0.0 e instale o par novo. Se continuar, puxe o log em AstroBox → Configurações → Ferramentas extras → Buscar logs e mande. |
| AstroBox não acha a pulseira | Confira se a pulseira está em "Conectar a um novo celular" e se o Bluetooth do celular está desligado. |
| AstroBox pede a chave de novo ou recusa | Confira os 32 caracteres da AuthKey, sem espaços. Teste outro servidor no extrator. |
| Mi Fitness não reconecta | Esqueça a pulseira no Bluetooth do computador **e** do celular, e reconecte pela página do dispositivo no Mi Fitness. |
| Notificações pararam | Ligue de novo o compartilhamento de notificações no Mi Fitness. |
| Pulseira diz "Sem conexão com o celular" | Abra a tela Pulseira do app Metas, confira se a notificação fixa está aparecendo, e se `.apk` e `.rpk` são da mesma build. Em celular Xiaomi, ligue a inicialização automática do Metas e do Mi Fitness. |
| O app do celular não acha a pulseira | Pode ser o bloqueio do Mi Fitness global a apps sem autorização da Xiaomi. Veja `VIABILIDADE-PRATICA.md`. |

## Fontes

- Passos do AstroBox e de voltar ao Mi Fitness: [maps4miband, issue #2](https://github.com/ninhhaidang/maps4miband/issues/2).
- Instalação pelo AstroBox na Band 10, com app Android do mesmo tipo: [codex-quota-band](https://github.com/Vincent-hechuan/codex-quota-band).
- Página escondida pelo ADB: [xiaomi-band-development](https://github.com/mhdbaselar/xiaomi-band-development).
