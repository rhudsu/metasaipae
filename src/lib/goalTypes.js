export const GOAL_TYPES = {
  daily: {
    label: 'Diária',
    description: 'Feito ou não, todo dia',
    input: 'toggle',
    targetLabel: null,
    defaultTarget: 1,
    dailyTarget: () => 1,
    period: 'day',
    describe: () => 'Todo dia',
  },
  weekly: {
    label: 'Semanal',
    description: 'X dias na semana, ex.: treino 4x',
    input: 'toggle',
    targetLabel: 'Dias por semana',
    defaultTarget: 3,
    dailyTarget: () => 1,
    period: 'week',
    describe: (g) => `${g.target}x por semana`,
    evolve: (t) => Math.min(7, t + 1),
    reduce: (t) => Math.max(1, t - 1),
  },
  liquid: {
    label: 'Líquido',
    description: 'ml por dia, ex.: 2 L de água',
    input: 'amount',
    targetLabel: 'Meta diária (ml)',
    defaultTarget: 2000,
    defaultUnit: 'ml',
    quickAdds: [200, 300, 500],
    dailyTarget: (g) => g.target,
    period: 'day',
    describe: (g) => `${g.target} ml por dia`,
    evolve: (t) => Math.round((t * 1.1) / 250) * 250 || t + 250,
    reduce: (t) => Math.max(250, Math.round((t * 0.85) / 250) * 250),
  },
  count: {
    label: 'Contagem',
    description: 'X por dia, ex.: 50 flexões',
    input: 'amount',
    targetLabel: 'Quantidade por dia',
    defaultTarget: 10,
    defaultUnit: 'vezes',
    quickAdds: [1, 5, 10],
    dailyTarget: (g) => g.target,
    period: 'day',
    describe: (g) => `${g.target} ${g.unit || 'vezes'} por dia`,
    evolve: (t) => (t < 10 ? t + 1 : Math.ceil((t * 11) / 10)),
    reduce: (t) => Math.max(1, Math.floor(t * 0.8)),
  },
  avoid: {
    label: 'Evitar',
    description: 'Ficar sem algo, ex.: cigarro, doce',
    input: 'toggle',
    targetLabel: null,
    defaultTarget: 1,
    dailyTarget: () => 1,
    period: 'day',
    words: ['limpo', 'furou'],
    seg: ['Limpo', 'Furei'],
    describe: (g) => (g.track_slips ? 'Evitar · só marca se furar' : 'Evitar · marca os dias limpos'),
  },
}

export function typeOf(goal) {
  return GOAL_TYPES[goal.type] || GOAL_TYPES.daily
}

export function dayRatio(goal, value) {
  if (!value || value < 0) return 0
  return Math.min(1, value / typeOf(goal).dailyTarget(goal))
}

export const COLORS = ['#39d353', '#58a6ff', '#f778ba', '#ffa657', '#d2a8ff', '#ff7b72', '#e3b341']

export const COLOR_NAMES = ['Verde', 'Azul', 'Rosa', 'Laranja', 'Lilás', 'Vermelho', 'Amarelo']
