import { AlertTriangle, Leaf, Recycle, TrendingDown, TrendingUp, Users } from 'lucide-react'
import { WASTE_ALERT_THRESHOLD_KG } from '@/lib/constants'
import { cn } from '@/lib/utils'

interface WasteCardProps {
  wasteKg: number
  deltaKg?: number
  predictedMeals?: number
  deliveredMeals?: number
  targetKg?: number
  className?: string
}

export function WasteCard({
  wasteKg,
  deltaKg = -0.5,
  predictedMeals = 218,
  deliveredMeals = 209,
  targetKg = WASTE_ALERT_THRESHOLD_KG,
  className,
}: WasteCardProps) {
  const overTarget = wasteKg > targetKg
  const deltaImproving = deltaKg <= 0
  const progress = Math.min(100, Math.round((wasteKg / targetKg) * 100))
  const surplusMeals = Math.max(0, predictedMeals - deliveredMeals)

  return (
    <section className={cn('overflow-hidden rounded-2xl border border-gray-100 bg-white p-4 shadow-card', className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-text-secondary">
            <Recycle size={13} aria-hidden="true" />
            Live waste tracking
          </div>
          <h2 className="mt-1 text-[15px] font-bold text-text">Food surplus today</h2>
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-[10px] font-bold',
            overTarget ? 'bg-red-50 text-non-veg' : 'bg-green-50 text-veg'
          )}
        >
          {overTarget ? 'Above target' : 'On track'}
        </span>
      </div>

      <div className="mt-3 flex items-end gap-2">
        <p className={cn('text-4xl font-extrabold tracking-tight', overTarget ? 'text-non-veg' : 'text-text')}>
          {wasteKg.toFixed(1)}
          <span className="ml-1 text-base font-bold text-text-secondary">kg</span>
        </p>
        <span
          className={cn(
            'mb-1.5 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold',
            deltaImproving ? 'bg-green-50 text-veg' : 'bg-red-50 text-non-veg'
          )}
        >
          {deltaImproving ? <TrendingDown size={11} aria-hidden="true" /> : <TrendingUp size={11} aria-hidden="true" />}
          {deltaImproving ? '' : '+'}
          {deltaKg.toFixed(1)} kg vs yesterday
        </span>
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between text-[10px] font-medium text-text-secondary">
          <span>Threshold target</span>
          <span>{targetKg.toFixed(1)} kg</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-muted">
          <div
            className={cn('h-full rounded-full transition-[width] duration-500', overTarget ? 'bg-non-veg' : 'bg-veg')}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-dashed border-gray-100 pt-3 text-center">
        <div>
          <p className="inline-flex items-center gap-1 text-[10px] text-text-secondary">
            <Users size={11} aria-hidden="true" />
            Predicted
          </p>
          <p className="mt-0.5 text-sm font-extrabold text-text">{predictedMeals}</p>
        </div>
        <div>
          <p className="inline-flex items-center gap-1 text-[10px] text-text-secondary">
            <Leaf size={11} aria-hidden="true" />
            Delivered
          </p>
          <p className="mt-0.5 text-sm font-extrabold text-text">{deliveredMeals}</p>
        </div>
        <div>
          <p className="inline-flex items-center gap-1 text-[10px] text-text-secondary">
            <AlertTriangle size={11} aria-hidden="true" />
            Surplus
          </p>
          <p className={cn('mt-0.5 text-sm font-extrabold', surplusMeals > 0 ? 'text-warning' : 'text-veg')}>
            {surplusMeals}
          </p>
        </div>
      </div>

      <p className="mt-3 rounded-lg bg-surface-muted px-3 py-2 text-[10px] leading-relaxed text-text-secondary">
        AI demand forecast kept surplus below {targetKg.toFixed(0)} kg. Unclaimed meals are
        donated to the campus community kitchen.
      </p>
    </section>
  )
}
