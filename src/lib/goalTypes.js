export const GOAL_TYPES = {
  daily: {
    label: 'Diária',
    description: 'Fazer todo dia (sim ou não).',
    input: 'toggle',
    targetLabel: null,
    defaultTarget: 1,
    dailyTarget: () => 1,
    period: 'day',
    describe: () => 'Todo dia',
  },
  weekly: {
    label: 'Dias por semana',
    description: 'Fazer X dias por semana (ex.: academia 4x).',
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
    description: 'Beber uma quantidade por dia (ex.: 2000 ml de água).',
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
    label: 'Ações no dia',
    description: 'Repetir uma ação X vezes por dia (ex.: 50 flexões, 3 refeições).',
    input: 'amount',
    targetLabel: 'Quantidade por dia',
    defaultTarget: 10,
    defaultUnit: 'vezes',
    quickAdds: [1, 5, 10],
    dailyTarget: (g) => g.target,
    period: 'day',
    describe: (g) => `${g.target} ${g.unit || 'vezes'} por dia`,
    evolve: (t) => (t < 10 ? t + 1 : Math.ceil(t * 1.1)),
    reduce: (t) => Math.max(1, Math.floor(t * 0.8)),
  },
}

export function typeOf(goal) {
  return GOAL_TYPES[goal.type] || GOAL_TYPES.daily
}

export function dayRatio(goal, value) {
  if (!value) return 0
  return Math.min(1, value / typeOf(goal).dailyTarget(goal))
}

export const COLORS = ['#39d353', '#58a6ff', '#f778ba', '#ffa657', '#d2a8ff', '#ff7b72', '#e3b341']

export const COLOR_NAMES = ['Verde', 'Azul', 'Rosa', 'Laranja', 'Lilás', 'Vermelho', 'Amarelo']
