import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { BATCH_STATUSES, type BatchStatus } from '@/lib/queue'
import {
  isBatchStatus,
  mapBatchRow,
  type BatchRecord,
  type DeliveryBatchRow,
} from '@/lib/batchProcessor'

// Service-role client gives admins full visibility of all batches
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// Columns returned by every batch query
const BATCH_COLUMNS =
  'id, hostel_block, meal_ids, partner_id, status, scheduled_time, created_at, delivered_at'

// UUID validation protects Postgres from malformed identifiers
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Allowed status transitions for a delivery batch
const STATUS_TRANSITIONS: Record<BatchStatus, readonly BatchStatus[]> = {
  pending: ['assigned', 'cancelled'],
  assigned: ['in_transit', 'cancelled'],
  in_transit: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
}

// Partner fields exposed by the batch detail endpoint
interface DeliveryPartnerSummary {
  id: string
  name: string | null
  phone: string | null
  vehicle_type: string | null
  vehicle_number: string | null
}

// Meal fields exposed by the batch detail endpoint
interface BatchMealSummary {
  id: string
  name: string
  price: number
  cuisine_type: string | null
}

// Detail response combines the batch, its partner and its meals
type BatchDetail = BatchRecord & {
  delivery_partner: DeliveryPartnerSummary | null
  meals: BatchMealSummary[]
}

// Safe object check for JSON request bodies
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Fetch optional partner details without failing when the table is absent
async function fetchPartner(partnerId: string): Promise<DeliveryPartnerSummary | null> {
  const { data, error } = await supabase
    .from('delivery_partners')
    .select('id, name, phone, vehicle_type, vehicle_number')
    .eq('id', partnerId)
    .maybeSingle()

  if (error) {
    console.warn(`Partner lookup skipped: ${error.message}`)
    return null
  }

  return (data as unknown as DeliveryPartnerSummary | null) ?? null
}

// Fetch meal summaries in a single query for the detail endpoint
async function fetchMeals(mealIds: string[]): Promise<BatchMealSummary[]> {
  if (mealIds.length === 0) return []

  const { data, error } = await supabase
    .from('meals')
    .select('id, name, price, cuisine_type')
    .in('id', mealIds)

  if (error) {
    console.warn(`Meal lookup skipped: ${error.message}`)
    return []
  }

  return (data ?? []) as unknown as BatchMealSummary[]
}

/**
 * GET /api/batches/[id]
 * Return a single batch with partner and meal details.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ error: 'Invalid batch ID format' }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('delivery_batches')
      .select(BATCH_COLUMNS)
      .eq('id', id)
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json({ error: 'Batch not found' }, { status: 404 })
      }

      console.error('GET /api/batches/[id] database error:', error)
      return NextResponse.json({ error: 'Failed to fetch batch' }, { status: 500 })
    }

    if (!data) {
      return NextResponse.json({ error: 'Batch not found' }, { status: 404 })
    }

    const batch = mapBatchRow(data as unknown as DeliveryBatchRow)

    // Enrich with partner and meals in parallel, but never fail the request
    const [deliveryPartner, meals] = await Promise.all([
      batch.delivery_partner_id ? fetchPartner(batch.delivery_partner_id) : Promise.resolve(null),
      fetchMeals(batch.meal_ids),
    ])

    const detail: BatchDetail = {
      ...batch,
      partner_name: deliveryPartner?.name ?? null,
      delivery_partner: deliveryPartner,
      meals,
    }

    return NextResponse.json({ batch: detail })
  } catch (error) {
    console.error('GET /api/batches/[id] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * PATCH /api/batches/[id]
 * Move a batch through its lifecycle: pending -> assigned -> in_transit -> delivered.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ error: 'Invalid batch ID format' }, { status: 400 })
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }

    if (!isRecord(body) || typeof body.status !== 'string') {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${BATCH_STATUSES.join(', ')}` },
        { status: 400 }
      )
    }

    const nextStatus = body.status
    if (!isBatchStatus(nextStatus)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${BATCH_STATUSES.join(', ')}` },
        { status: 400 }
      )
    }

    const { data: existing, error: fetchError } = await supabase
      .from('delivery_batches')
      .select('id, status, partner_id')
      .eq('id', id)
      .single()

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Batch not found' }, { status: 404 })
    }

    const currentStatus = (existing as { status: string }).status
    if (!isBatchStatus(currentStatus)) {
      return NextResponse.json({ error: 'Batch has an unknown status' }, { status: 500 })
    }

    // Reject jumps such as delivered -> pending
    if (!STATUS_TRANSITIONS[currentStatus].includes(nextStatus)) {
      return NextResponse.json(
        { error: `Invalid status transition from ${currentStatus} to ${nextStatus}` },
        { status: 400 }
      )
    }

    const requestedPartnerId =
      typeof body.delivery_partner_id === 'string' && body.delivery_partner_id.length > 0
        ? body.delivery_partner_id
        : null

    // Assigning a partner requires that partner to exist and be available
    if (nextStatus === 'assigned' && requestedPartnerId) {
      const { data: partner, error: partnerError } = await supabase
        .from('delivery_partners')
        .select('id, is_available')
        .eq('id', requestedPartnerId)
        .single()

      if (partnerError || !partner) {
        return NextResponse.json({ error: 'Delivery partner not found' }, { status: 404 })
      }

      if (!(partner as { is_available?: boolean }).is_available) {
        return NextResponse.json({ error: 'Delivery partner is not available' }, { status: 400 })
      }
    }

    const update: {
      status: BatchStatus
      partner_id?: string
      delivered_at?: string
    } = { status: nextStatus }

    if (nextStatus === 'assigned' && requestedPartnerId) {
      update.partner_id = requestedPartnerId
    }

    if (nextStatus === 'delivered') {
      update.delivered_at = new Date().toISOString()
    }

    const { data, error } = await supabase
      .from('delivery_batches')
      .update(update)
      .eq('id', id)
      .select(BATCH_COLUMNS)
      .single()

    if (error) {
      console.error('PATCH /api/batches/[id] update error:', error)
      return NextResponse.json({ error: 'Failed to update batch' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      batch: mapBatchRow(data as unknown as DeliveryBatchRow),
    })
  } catch (error) {
    console.error('PATCH /api/batches/[id] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * DELETE /api/batches/[id]
 * Cancel a batch that has not started delivery yet.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ error: 'Invalid batch ID format' }, { status: 400 })
    }

    const { data: existing, error: fetchError } = await supabase
      .from('delivery_batches')
      .select('id, status')
      .eq('id', id)
      .single()

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Batch not found' }, { status: 404 })
    }

    const currentStatus = (existing as { status: string }).status
    if (currentStatus !== 'pending' && currentStatus !== 'assigned') {
      return NextResponse.json(
        { error: `Cannot cancel batch with status: ${currentStatus}` },
        { status: 400 }
      )
    }

    const { error } = await supabase
      .from('delivery_batches')
      .update({ status: 'cancelled' })
      .eq('id', id)

    if (error) {
      console.error('DELETE /api/batches/[id] error:', error)
      return NextResponse.json({ error: 'Failed to cancel batch' }, { status: 500 })
    }

    return NextResponse.json({ success: true, message: 'Batch cancelled successfully' })
  } catch (error) {
    console.error('DELETE /api/batches/[id] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
