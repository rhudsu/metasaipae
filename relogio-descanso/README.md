# Descanso no Amazfit Bip 6

App de relógio (Zepp OS) para o descanso entre séries de treino. Não fala com o celular nem com o Metas: tudo roda no relógio.

- **Antes de começar:** o cartão mostra o tempo padrão (começa em 1:30). Os lados tiram ou somam 15 s. Segurar o meio e arrastar passa pelos tempos prontos (0:30 a 5:00); soltar escolhe e fica salvo.
- **Iniciar:** toque no meio ou clique no botão físico.
- **Durante:** o meio soma +15 s a cada toque. Segurar e arrastar troca para +30 s (fica salvo). Lados: ✕ para, ↺ recomeça do padrão. Botão físico: clique ou toque longo para.
- **Fim:** vibra uma vez, a borda pisca verde e a série seguinte fica pronta. Depois do zero mostra quanto tempo passou.
- **Tela apagada:** um alarme do sistema reabre o app na hora de voltar, então a vibração chega mesmo com o app fechado. Se já passou mais de 1 minuto quando o app abre, não vibra.

Mesmo visual e mesma zona de toque do Metas (`relogio-amazfit/`): só a parte de baixo da tela (a partir de y 279) recebe toque. `utils/ui.js`, `utils/zone.js` e `utils/aura.js` são cópias adaptadas de lá.

## Instalar

O `appId` em `app.json` precisa ser registrado em https://console.zepp.com (um número não registrado faz o relógio recusar com "failed to unzip").

```bash
cd relogio-descanso
npm install
zeus bridge   # depois: connect, install
```

`npm test` roda os testes das regras do descanso (`utils/rest.js`).
