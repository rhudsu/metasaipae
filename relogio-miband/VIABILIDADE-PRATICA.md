# Metas na Mi Band 10: funciona na prática?

Pesquisa de 16/dez/2026, depois de o app da pulseira e o app Android ficarem prontos. Para cada ponto, procurei quem já fez a mesma coisa numa pulseira de verdade.

## Resposta curta

**A arquitetura está certa e já funcionou para outras pessoas. Mas existe um risco real que só o teste na sua pulseira resolve: a versão global do Mi Fitness pode bloquear a conversa entre a pulseira e o nosso app Android.**

- **Funciona com certeza:** instalar um `.rpk` numa Mi Band 10 comum. Vários projetos fazem isso hoje.
- **Funciona com certeza na versão chinesa:** a pulseira e o app Android conversando pelo SDK oficial da Xiaomi, sem root. Isso foi confirmado em pulseira real (Band 9 com o Mi Fitness chinês 3.59.1, ida e volta de 0,1 a 0,5 s).
- **Não confirmado na versão global** (a usada no Brasil): ninguém publicou um caso funcionando com o Mi Fitness global. Duas fontes indicam bloqueio:
  - um projeto diz que a Xiaomi exige que o app Android seja autorizado por ela ("bond");
  - um desenvolvedor do Gadgetbridge não conseguiu fazer funcionar no Mi Fitness internacional 3.59.2i.

## Ponto a ponto

### 1. Instalar o app na pulseira

| Caminho | Situação |
|---|---|
| Página escondida de depuração do Mi Fitness global | Existe (`ThirdAppDebugFragment`), mas não aparece em nenhum menu. Só abre pelo computador com ADB, com o script do projeto xiaomi-band-development. |
| AstroBox | A comunidade usa na Band 9 e na Band 10. Pede a chave da pulseira, tirada dos logs do Mi Fitness. Depois volta-se ao Mi Fitness normalmente. |
| Notify for Xiaomi (pago) | Tem "Aplicativo de terceiros → enviar .rpk". Mas o Notify substitui o Mi Fitness e usa uma versão própria do SDK, então o nosso app Android não falaria com ele. |
| OpenMemeBand, Gadgetbridge | Instalam apps na Band 10 e Band 9, mas substituem o Mi Fitness. |
| **Band 10 Pro** com firmware global | **Não instala nada:** o firmware global não tem o serviço de apps de terceiros. |

Correção no README: o caminho "Perfil → Sobre → Depuração" que copiei da documentação vale para a versão chinesa. Na global, a página não aparece no menu.

### 2. Pulseira ⇄ app Android (o ponto crítico)

O que fizemos é igual ao que já funcionou:
- mesmo nome de pacote e mesma assinatura;
- SDK `xms-wearable-lib 1.4`;
- pedido das permissões `DEVICE_MANAGER` e `NOTIFY`;
- `addListener` / `sendMessage`;
- na pulseira, `send({ data: { frame } })`.

O que pesa contra:
- **MiWearBridge** (módulo LSPosed, só com root): diz que a Xiaomi "exige oficialmente que o app de terceiros seja autorizado por ela (bond). Sem isso a pulseira recusa em silêncio as mensagens do app, mesmo com pacote e assinatura iguais". O projeto existe exatamente para contornar isso no Mi Fitness global.
- **Gadgetbridge #7218:** o autor não conseguiu instalar nem conversar com um app de teste no Mi Fitness internacional 3.59.2i. O `getApkStatus()` da pulseira ficava sem resposta.

O que pesa a favor:
- **MiNavigateRing:** Band 9 NFC, Mi Fitness chinês 3.59.1, SDK oficial e sem root. A ida e volta foi confirmada em pulseira real.
- **band-remote:** Band 9 com o Mi Fitness chinês, controle remoto funcionando de ponta a ponta (v0.3.0, nov/2026).
- A documentação oficial do Vela descreve exatamente esse caminho, sem citar autorização. Mas ela é escrita para a China, onde o Mi Fitness é outro app (`com.mi.health`).

**Conclusão:** na versão chinesa funciona. Na global, é provável que o canal só abra para apps autorizados pela Xiaomi, mas ninguém confirmou nem negou com um teste publicado. O teste custa uns 15 minutos.

### 3. Recursos da pulseira

| Recurso | Band 10 |
|---|---|
| `system.interconnect` | Sim (é o único jeito de falar com o celular; não há `fetch` nem Bluetooth para apps de terceiros) |
| `system.storage`, `system.vibrator`, `system.router` | Sim (a vibração aparece como suportada nas pulseiras na documentação) |
| Toque, segurar e deslizar | Sim (eventos `touchstart/move/end`, `longpress`, `swipe`) |
| Fonte Barlow | Não (só a fonte do sistema) |
| Negrito | Funciona, mas um projeto relata que o negrito falso na fonte MiSans fica serrilhado. Vale trocar por texto maior sem negrito se ficar feio. |

### 4. App do celular em segundo plano

O MiNavigateRing confirmou que volta sozinho depois de reiniciar ou de o processo ser fechado. Para isso, o app e o Mi Fitness precisam de **inicialização automática** e da economia de bateria em **"sem restrições"**. Sem isso, o HyperOS congela os dois com a tela apagada. O nosso app já tem serviço com notificação fixa e o botão para a bateria. Falta explicar a inicialização automática nos celulares Xiaomi.

## Plano de teste (nesta ordem)

1. Confirmar o modelo: **Smart Band 10** comum (não a Pro).
2. Instalar o `.apk` no celular e abrir. O registro do app mostra a primeira resposta:
   - "Conectado à …": o Mi Fitness deu a permissão. Ótimo sinal.
   - "Permissão negada no Mi Fitness": é o bloqueio da versão global.
3. Instalar o `.rpk` pelo AstroBox (ou pela página escondida, com ADB).
4. Abrir o Metas na pulseira e tocar em **Conectar**:
   - se aparecer o código de 6 dígitos, o canal funciona e o resto do app também deve funcionar;
   - se aparecer "Sem conexão com o celular" com o app aberto, é o bloqueio.

## Se a versão global bloquear

| Plano B | Custo | O que perde |
|---|---|---|
| **Gadgetbridge** no lugar do Mi Fitness, com a conversa nos dois sentidos (PR #7250, testado numa Band 10, **ainda não aceito**) | Trocar o SDK da Xiaomi por mensagens Android no nosso app, mais o build do Gadgetbridge com esse PR | Mi Fitness e conta Xiaomi; algumas medições de saúde |
| **MiWearBridge** (LSPosed) | Celular com root | Nada no app, mas exige root |
| Pedir autorização à Xiaomi | Contato de desenvolvedor da Xiaomi | Lento, sem garantia para app pessoal |
| Pulseira sem conversar com o celular | Pequeno | Sem sincronizar, o que tira o sentido do app |

## Fontes

- MiNavigateRing (Band 9 + Mi Fitness CN 3.59.1, verificado): https://github.com/XYkadicloud/MiNavigateRing
- band-remote (Band 9, verificado de ponta a ponta): https://github.com/Re-fanren/band-remote
- MiWearBridge ("bond" da Xiaomi no Mi Fitness global): https://github.com/batareya16/MiWearBridge
- Gadgetbridge #7218 (falha no Mi Fitness internacional 3.59.2i): https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/7218
- Gadgetbridge #7204 (mensagem celular → app da pulseira, aceito, testado na Band 10): https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/7204
- Gadgetbridge PR #7250 (dois sentidos, aberto, testado na Band 10): https://codeberg.org/Freeyourgadget/Gadgetbridge/pulls/7250
- xiaomi-band-development (página escondida do Mi Fitness global): https://github.com/mhdbaselar/xiaomi-band-development
- Band 10 Pro global sem serviço de apps de terceiros: https://github.com/atc1441/MiBand10-BES2700iMP-BEST1503-Hacking/issues/3
- QRWallet (Band 9 e 10, instalação pelo Notify, aviso do negrito): https://github.com/SirWant/QRWallet
- OpenMemeBand (apps instalados na Band 10, substitui o Mi Fitness): https://github.com/TouchTechClub/openmemeband
- Documentação Vela, interconnect: https://iot.mi.com/vela/quickapp/en/features/network/interconnect.html
- Resumo da interface oficial v1.4 (permissões): https://www.aristore.top/posts/mi_band_app_dev/
