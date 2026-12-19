# Metas na Xiaomi Smart Band 10: estudo de viabilidade

Dezembro de 2026. Branch `claude/project-thread-qdfqxq`.

## Conclusão

**É viável, mas com um custo que o Bip 6 não teve: precisa de um app Android nativo no celular.** A pulseira roda apps de terceiros (Vela JS, arquivo `.rpk`), mas ela não tem internet e só conversa com um app Android instalado no celular que tenha o mesmo nome de pacote e a mesma assinatura. O PWA não consegue fazer esse papel, e não existe ponte para iPhone.

Toda a parte do banco já existe: as funções `watch_*` do Supabase usadas pelo Bip 6 (pareamento por código, metas do dia, check-in, feed e reações) servem do jeito que estão.

## A pulseira

| | Mi Band 10 | Bip 6 (para comparar) |
|---|---|---|
| Tela | AMOLED 1,72", **212 × 520**, vertical e estreita | 390 × 450, quase quadrada |
| Sistema | Xiaomi HyperOS 2 (base Xiaomi Vela) | Zepp OS 5 |
| Botões | **nenhum**, só toque e deslize | 1 botão físico |
| Apps de terceiros | Vela JS Quick App (`.rpk`) | Mini Program Zepp OS |
| Internet no app | não; precisa do celular | não; usa o Side Service dentro do app Zepp |
| Quem fala com a internet | **um app Android nosso** | o próprio app Zepp (roda nosso `app-side`) |
| iPhone | não | sim |
| Instalar | modo de depuração do Mi Fitness ou ferramentas da comunidade | modo desenvolvedor do Zepp (Bridge) |

## Arquitetura proposta

```
Mi Band 10  ⇄ Bluetooth (interconnect) ⇄  App Android "Metas"  ⇄ internet ⇄  Supabase  ⇄  PWA
 Vela JS (.rpk)                            Xiaomi Wear SDK                    rpc watch_*
```

1. **Na pulseira (`relogio-miband/band/`, a fazer):** app Vela JS com as telas do mockup. Usa `@system.interconnect` (`send` / `onmessage`) para falar com o celular e guarda a fila offline no armazenamento local, como o `utils/store.js` do Bip 6.
2. **No celular (`relogio-miband/android/`, a fazer):** app Android pequeno, que recebe as mensagens da pulseira pelo Xiaomi Wear SDK e chama as RPCs `watch_*` com o token, como o `app-side/index.js` do Bip 6 faz hoje. Pode ser um app Kotlin mínimo ou o próprio PWA embrulhado (Capacitor/TWA) com um plugin nativo. O app Kotlin mínimo é mais simples e é a recomendação.
3. **No banco:** nada novo. O pareamento continua sendo o código de 6 dígitos digitado em Configurações → Relógio.

### Mensagens (as mesmas do Bip 6)

`PAIR_START`, `PAIR_CLAIM`, `SYNC` (manda a fila e recebe as metas do dia com as preferências), `FEED`, `REACT` e `DISCONNECT`. O formato JSON pode ser o mesmo do `app-side` do Bip 6, então a lógica de `utils/goals.js`, `store.js` e `feed.js` dá para reaproveitar quase inteira, trocando só a camada de tela.

## Funcionalidades: o que entra igual e o que muda

| Funcionalidade | Mi Band 10 |
|---|---|
| Conectar por código de 6 dígitos | igual |
| Tela Hoje com uma meta por vez, "X de Y feitas", barra de posição | igual, trocando de meta com **deslize para cima/baixo** (deslize para a direita é o "voltar" do sistema) |
| Cartão com a borda fina na cor da meta, valor e barra de progresso | igual; a tela comprida ganha a **faixa da semana** (S T Q Q S S D) |
| Marcar, Desmarcar, Fiquei limpo, Furei com confirmação | igual, na pílula grande de baixo |
| Quantidade: toque soma, segurar e arrastar escolhe +200/+300/+500 | igual |
| Cronômetro: segurar pausa, segurando mais para e salva | igual |
| Meta que pede foto: "Pelo celular" | igual |
| Metas fora do dia em cinza, preferências do PWA (ocultar, mostrar próxima, vibrar etc.) | igual, vindas de `profiles.prefs.watch` |
| Opções da meta (outros valores, zerar o dia, cronômetro, atualizar) | **lista com rolagem** em vez de uma opção por vez, porque a tela comporta |
| Borda da tela para sincronização (branco, verde, vermelho) | igual |
| Fila offline e "Sem conexão com o celular · N para enviar" | igual |
| Posts dos amigos com reações | **as 5 reações ficam numa fileira**, um toque envia, outro toque tira |
| Botão físico (clique, duplo, longo) | não existe; tudo vira gesto na tela |

## Riscos e pontos em aberto

1. **Instalação.** A Xiaomi não tem loja aberta para apps de terceiros fora da China. O caminho documentado é o modo de depuração do Mi Fitness (Eu → Sobre → Depuração → Apps de terceiros → Instalar), que a própria documentação diz ser liberado para desenvolvedores. Para uso pessoal funciona; para distribuir a outras pessoas, cada uma teria que fazer o mesmo.
2. **Ponte com o celular.** O `interconnect` exige que o `.rpk` tenha o mesmo nome de pacote e seja assinado com o mesmo certificado do app Android. O SDK do lado Android (Xiaomi Wear, "third-party app capability") é documentado num PDF da Xiaomi e pode pedir cadastro como desenvolvedor. **Primeiro passo prático: um teste "olá" de ida e volta entre pulseira e celular**, antes de desenhar qualquer tela.
3. **Versão global do Mi Fitness.** Há relatos da comunidade (Gadgetbridge) de que a instalação de `.rpk` e o status do app falharam em versões internacionais do Mi Fitness. Precisa ser testado na pulseira real do usuário.
4. **iPhone fica de fora.** Quem usa iPhone não teria a Mi Band com o Metas.
5. **Fontes.** O mockup usa Barlow / Barlow Condensed como o app. Na pulseira, a fonte depende do que o Vela aceitar embutir; se não der, fica a fonte do sistema com os mesmos tamanhos e cores.

## Próximos passos sugeridos

1. Teste de ponte: `.rpk` mínimo + app Android mínimo trocando uma mensagem, instalado pelo Mi Fitness.
2. Se passar: app Android com as chamadas `watch_*` (cópia do `app-side` do Bip 6).
3. Telas Vela JS seguindo o mockup (`relogio-miband/mockup/`).

## Mockup

`relogio-miband/mockup/index.html` é interativo (abre no navegador). Para regerar depois de mudar `src.html`: `node relogio-miband/mockup/build.mjs` (embute os ícones de reação do Bip 6).

## Fontes

- [Especificações da Xiaomi Smart Band 10](https://www.mi.com/sg/product/xiaomi-smart-band-10/specs/)
- [Review da Smart Band 10 (GSMArena)](https://m.gsmarena.com/xiaomi_smart_band_10_review_-news-68687.php)
- [Xiaomi Vela JS: comunicação com o celular (interconnect)](https://iot.mi.com/vela/quickapp/en/features/network/interconnect.html)
- [Xiaomi Vela JS: FAQ (instalação pelo Mi Fitness)](https://iot.mi.com/vela/quickapp/en/guide/other/faq.html)
- [Gadgetbridge: mensagens entre app da pulseira e celular](https://codeberg.org/Freeyourgadget/Gadgetbridge/issues/7218)
