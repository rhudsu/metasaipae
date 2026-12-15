# Teste de Toque (Zepp OS / Amazfit Bip 6)

Mini-app para diagnosticar a tela sensível ao toque. Os Amazfit usam Zepp OS (não Android),
então não há ADB: o app roda no próprio relógio e é instalado pelo app Zepp.

## Instalar no relógio

1. No celular, app Zepp: **Perfil → Configurações → Sobre**, toque 7 vezes no ícone do Zepp
   para ativar o **Modo de desenvolvedor**.
2. No PC, dentro desta pasta:
   ```powershell
   npm i -g @zeppos/zeus-cli
   zeus login
   zeus preview
   ```
   Em `zeus preview`, escolha o alvo do Bip 6 (tela quadrada 390x450).
3. No app Zepp: **Perfil → (seu relógio) → Modo de desenvolvedor → Escanear**, e aponte para o
   QR code do terminal. O app "Teste de Toque" aparece na lista de apps do relógio.

## Os 3 testes

Dentro dos testes o deslizar fica bloqueado de propósito; use o **botão físico** para voltar.

| Teste | Como fazer | O que indica problema |
|---|---|---|
| **Grade / zonas mortas** | Passe o dedo devagar por toda a tela até tudo ficar verde. Segure o dedo parado 1,5 s para ver o relatório. | Células com borda **amarela** nunca receberam toque = zona morta. Linhas **vermelhas** = coordenada "pulou" (>70 px). Muitas "travadas" (>150 ms) = sensor perdendo leitura. "DOWN sem UP" = toque fantasma ou perda de contato. |
| **Precisão (alvos)** | Toque no centro de 9 alvos, 2 rodadas. | Desvio igual em todos os alvos = calibração deslocada. Seta vermelha só em uma região = defeito local (película, trinca, sensor). |
| **Toques fantasma** | Limpe e seque a tela, apoie na mesa, toque uma vez e não toque mais por 30 s. | Qualquer evento é fantasma; os pontos vermelhos mostram onde surgem. |

Dica: rode os testes **sem película** também; películas e umidade/suor são as causas mais comuns.

## Arquivos

- `page/index.js`: menu
- `page/grid.js`, `page/targets.js`, `page/ghost.js`: os testes
- `utils/common.js`: formato da tela, modo de teste (tela ligada, gestos bloqueados)
