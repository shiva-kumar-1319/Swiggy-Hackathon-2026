'use client'

import { useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ChevronRight, ReceiptText, Search } from 'lucide-react'
import { BLUR_DATA_URL, ORDER_STATUS_META, formatRupees } from '@/lib/constants'
import type { Order, OrderStatus } from '@/lib/types/order'
import { cn } from '@/lib/utils'

type StatusFilter = 'all' | OrderStatus

interface OrdersTableProps {
  orders: readonly Order[]
  compact?: boolean
  onViewAll?: () => void
  className?: string
}

const statusTabs: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'booked', label: 'Booked' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'ready', label: 'Ready' },
  { id: 'picked_up', label: 'Picked Up' },
]

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

export function OrdersTable({ orders, compact = false, onViewAll, className }: OrdersTableProps) {
  const [status, setStatus] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return orders.filter((order) => {
      if (status !== 'all' && order.status !== status) return false
      if (!term) return true
      return [order.id, order.studentName, order.mealName, order.restaurantName]
        .some((value) => value.toLowerCase().includes(term))
    })
  }, [orders, status, query])

  const visible = compact ? filtered.slice(0, 5) : filtered

  return (
    <section className={cn('overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-card', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-soft text-swiggy-dark">
            <ReceiptText size={16} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[14px] font-bold text-text">Campus orders</h2>
            <p className="text-[11px] text-text-secondary">{filtered.length} orders in view</p>
          </div>
        </div>

        {compact ? (
          onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="inline-flex items-center gap-0.5 text-[12px] font-bold text-swiggy-dark hover:underline"
            >
              View all
              <ChevronRight size={13} aria-hidden="true" />
            </button>
          )
        ) : (
          <div className="relative w-full sm:w-56">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search order or student"
              aria-label="Search orders"
              className="h-9 w-full rounded-lg border border-gray-200 bg-surface-muted/60 pl-8 pr-3 text-[12px] text-text outline-none transition-colors focus:border-swiggy/60 focus:bg-white focus:ring-2 focus:ring-swiggy/10"
            />
          </div>
        )}
      </div>

      {!compact && (
        <div className="scrollbar-hide flex gap-1.5 overflow-x-auto border-t border-gray-100 px-4 py-2">
          {statusTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatus(tab.id)}
              aria-pressed={status === tab.id}
              className={cn(
                'shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors',
                status === tab.id
                  ? 'bg-swiggy text-white'
                  : 'bg-surface-muted text-text-secondary hover:text-text'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[720px]">
          <thead>
            <tr className="border-y border-gray-100 bg-surface-muted/50 text-left text-[10px] font-bold uppercase tracking-wide text-text-secondary">
              <th scope="col" className="px-4 py-2.5">Order</th>
              <th scope="col" className="px-4 py-2.5">Student</th>
              <th scope="col" className="px-4 py-2.5">Meal</th>
              <th scope="col" className="px-4 py-2.5">Pickup</th>
              <th scope="col" className="px-4 py-2.5">Amount</th>
              <th scope="col" className="px-4 py-2.5">Status</th>
              <th scope="col" className="px-4 py-2.5 text-right">QR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {visible.map((order) => {
              const statusMeta = ORDER_STATUS_META[order.status]
              return (
                <tr key={order.id} className="transition-colors hover:bg-primary-soft/30">
                  <td className="px-4 py-3">
                    <p className="text-[12px] font-bold text-text">{order.id}</p>
                    <p className="text-[10px] text-text-secondary">{order.timeLabel ?? 'Today'}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary-soft text-[10px] font-bold text-swiggy-dark">
                        {initials(order.studentName)}
                      </span>
                      <span className="text-[12px] font-medium text-text">{order.studentName}</span>
                    </div>
                  </td>
                  <td className="max-w-[220px] px-4 py-3">
                    <p className="line-clamp-1 text-[12px] font-medium text-text">{order.mealName}</p>
                    <p className="line-clamp-1 text-[10px] text-text-secondary">{order.restaurantName}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-[12px] font-medium capitalize text-text">{order.slot}</p>
                    <p className="text-[10px] text-text-secondary">{order.pickupLocation}</p>
                  </td>
                  <td className="px-4 py-3 text-[12px] font-bold text-text">
                    {formatRupees(order.totalPrice)}
                    <span className="ml-1 text-[10px] font-normal text-text-secondary">x{order.quantity}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold', statusMeta.badgeClass)}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', statusMeta.dotClass)} aria-hidden="true" />
                      {statusMeta.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/order/${encodeURIComponent(order.id)}`}
                      className="inline-flex h-7 items-center rounded-lg border border-orange-200 bg-primary-soft px-2.5 text-[11px] font-bold text-swiggy-dark transition-colors hover:bg-swiggy hover:text-white"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="divide-y divide-gray-50 md:hidden">
        {visible.map((order) => {
          const statusMeta = ORDER_STATUS_META[order.status]
          return (
            <Link
              key={order.id}
              href={`/order/${encodeURIComponent(order.id)}`}
              className="flex gap-3 px-4 py-3 transition-colors active:bg-surface-muted"
            >
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-orange-50">
                <Image
                  src={order.imageUrl}
                  alt={order.mealName}
                  fill
                  placeholder="blur"
                  blurDataURL={BLUR_DATA_URL}
                  sizes="48px"
                  className="object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-1 text-[12px] font-bold text-text">{order.mealName}</p>
                  <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold', statusMeta.badgeClass)}>
                    {statusMeta.label}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-text-secondary">
                  {order.studentName} · {order.id}
                </p>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-[11px] text-text-secondary capitalize">
                    {order.slot} · {order.pickupLocation}
                  </span>
                  <span className="text-[12px] font-bold text-text">{formatRupees(order.totalPrice)}</span>
                </div>
              </div>
            </Link>
          )
        })}
      </div>

      {visible.length === 0 && (
        <div className="px-4 py-10 text-center">
          <p className="text-[13px] font-semibold text-text">No orders match your filters</p>
          <p className="mt-0.5 text-[11px] text-text-secondary">Try a different status or search term.</p>
        </div>
      )}
    </section>
  )
}
