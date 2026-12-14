export const batchSize = 40
export const interval = 15 * 60_000
export const pickupPoints = ['Campus gate', 'Hostel lobby'] as const
export const plans = [499, 1999, 2499, 2999]
export const cutoffAt = (now: number) => (Math.floor(now / interval) + 1) * interval
export const clockIST = (t: number) => new Date(t).toLocaleTimeString('en-IN', {
  timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit'
})

export function allowance(available: number, until: number, now: number, planned?: number) {
  const days = Math.max(0, Math.ceil((until - now) / 86400000))
  const count = planned ? Math.min(days,Math.max(1,Math.floor(planned))) : days
  return { days, daily: count ? Math.floor(Math.round(available * 100) / count) / 100 : 0 }
}
