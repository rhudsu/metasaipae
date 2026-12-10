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
    hidden: true,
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
    description: 'Quantidade por dia: ml, páginas, km…',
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
  time: {
    label: 'Tempo',
    description: 'Minutos por dia no cronômetro, ex.: estudar 30 min',
    input: 'amount',
    timer: true,
    targetLabel: 'Minutos por dia',
    defaultTarget: 30,
    defaultUnit: 'min',
    dailyTarget: (g) => g.target,
    period: 'day',
    describe: (g) => `${formatMinutes(g.target)} por dia`,
    evolve: (t) => (t < 10 ? t + 5 : Math.ceil((t * 1.1) / 5) * 5),
    reduce: (t) => Math.max(5, Math.floor((t * 0.8) / 5) * 5),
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

export const UNITS = [
  { unit: 'vezes', target: 10, adds: [1, 5, 10] },
  { unit: 'ml', target: 2000, adds: [200, 300, 500] },
  { unit: 'copos', target: 8, adds: [1, 2, 3] },
  { unit: 'páginas', target: 20, adds: [5, 10, 20] },
  { unit: 'minutos', target: 30, adds: [5, 15, 30] },
  { unit: 'km', target: 5, adds: [1, 2, 5] },
  { unit: 'passos', target: 8000, adds: [1000, 2000, 5000] },
  { unit: 'repetições', target: 50, adds: [5, 10, 20] },
]

export const UNIT_CHOICES = UNITS.filter((u) => ['vezes', 'ml', 'páginas', 'km'].includes(u.unit))

export function quickAddsOf(goal) {
  const t = typeOf(goal)
  if (t.input !== 'amount' || t.timer) return []
  return UNITS.find((u) => u.unit === (goal.unit || t.defaultUnit))?.adds || t.quickAdds
}

export function typeOf(goal) {
  return GOAL_TYPES[goal.type] || GOAL_TYPES.daily
}

export function dayRatio(goal, value) {
  if (!value || value < 0) return 0
  return Math.min(1, value / typeOf(goal).dailyTarget(goal))
}

export const COLORS = ['#39d353', '#58a6ff', '#f778ba', '#ffa657', '#d2a8ff', '#ff7b72']

export const COLOR_NAMES = ['Verde', 'Azul', 'Rosa', 'Laranja', 'Lilás', 'Vermelho']

export function formatMinutes(min) {
  const m = Math.round(Number(min) || 0)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}h${String(m % 60).padStart(2, '0')}` : `${h}h`
}

export function formatAmount(goal, value) {
  const t = typeOf(goal)
  if (t.timer) return formatMinutes(value)
  return `${value} ${goal.unit || t.defaultUnit || ''}`.trim()
}
