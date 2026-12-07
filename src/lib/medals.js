import { Award, CalendarCheck, CalendarRange, Flame, FolderCheck, Megaphone, ShieldCheck, Star, Users } from 'lucide-react'
import { analyze, checkinMap, overallMap } from './analysis'
import { typeOf } from './goalTypes'

export const TIERS = ['Bronze', 'Prata', 'Ouro']

const DEFS = [
  { key: 'streak', title: 'Ofensiva', icon: Flame, unit: 'dias seguidos', tiers: [7, 30, 100] },
  { key: 'days', title: 'Constância', icon: CalendarCheck, unit: 'dias com registro', tiers: [30, 100, 365] },
  { key: 'perfect', title: 'Dia perfeito', icon: Star, unit: 'dias com tudo feito', tiers: [1, 10, 50] },
  { key: 'weeks', title: 'Semanas firmes', icon: CalendarRange, unit: 'semanas seguidas', tiers: [4, 12, 26] },
  { key: 'clean', title: 'Livre', icon: ShieldCheck, unit: 'dias limpos seguidos', tiers: [7, 30, 90] },
  { key: 'projects', title: 'Construtor', icon: FolderCheck, unit: 'projetos concluídos', tiers: [1, 5, 15] },
  { key: 'posts', title: 'Inspirador', icon: Megaphone, unit: 'posts', tiers: [5, 25, 100] },
  { key: 'followers', title: 'Popular', icon: Users, unit: 'seguidores', tiers: [3, 10, 50] },
  { key: 'goals', title: 'Multitarefa', icon: Award, unit: 'metas ativas', tiers: [3, 5, 8] },
]

export function profileStats({ goals = [], checkins = [], projects = [], posts = [], counts = null }) {
  const byGoal = {}
  for (const c of checkins) (byGoal[c.goal_id] ||= []).push(c)
  let streak = 0, weeks = 0, clean = 0
  for (const g of goals) {
    const best = analyze(g, checkinMap(byGoal[g.id] || [])).streak.best
    if (typeOf(g).period === 'week') weeks = Math.max(weeks, best)
    else streak = Math.max(streak, best)
    if (g.type === 'avoid') clean = Math.max(clean, best)
  }
  const days = new Set(checkins.filter((c) => Number(c.value) > 0 && !c.auto).map((c) => c.day)).size
  const perfect = goals.length ? Object.values(overallMap(goals, checkins)).filter((v) => v >= 0.999).length : 0
  return {
    streak,
    weeks,
    clean,
    days,
    perfect,
    projects: projects.filter((p) => p.done_at).length,
    posts: posts.length,
    followers: Number(counts?.followers || 0),
    goals: goals.length,
  }
}

export function medalsOf(stats) {
  return DEFS.map((d) => {
    const value = stats[d.key] || 0
    const tier = d.tiers.filter((t) => value >= t).length
    return { ...d, value, tier, next: d.tiers[tier] ?? null }
  })
}

export const findMedal = (medals, key) => medals.find((m) => m.key === key && m.tier > 0) || null
