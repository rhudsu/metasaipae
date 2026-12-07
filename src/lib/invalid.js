export function applyInvalidations(checkins, invalidations) {
  if (!invalidations?.length) return checkins
  const byKey = new Map(invalidations.map((i) => [`${i.goal_id}|${i.day}`, i]))
  return checkins.map((c) => {
    const inv = byKey.get(`${c.goal_id}|${c.day}`)
    if (!inv) return c
    return {
      ...c,
      value: 0,
      original_value: c.value,
      invalid: { reason: inv.reason, by: inv.profiles?.name || 'um admin', at: inv.created_at },
    }
  })
}
