import { connection, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  addBatchJob,
  BATCH_STATUSES,
  type BatchStatus,
} from '@/lib/queue'
import {
  createBatchesFromSubscriptions,
  isBatchStatus,
  mapBatchRow,
  type BatchRecord,
  type DeliveryBatchRow,
} from '@/lib/batchProcessor'

// Service-role client is required because scheduling reads every subscription
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// Columns that exist in the delivery_batches table
const BATCH_COLUMNS =
  'id, hostel_block, meal_ids, partner_id, status, scheduled_time, created_at, delivered_at'

// Query defaults required by the API contract
const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100

// The payload accepted when an admin creates a batch manually
interface ManualBatchInput {
  hostel_block: string
  meal_ids: string[]
  delivery_partner_id: string | null
  scheduled_time: string
}

// Safe object check for JSON request bodies
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Parse a positive integer query parameter with a fallback default
function parseInteger(value: string | null, fallback: number): number | null {
  if (value === null || value === '') return fallback
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : null
}

// Validate the optional status filter before it reaches Postgres
function parseStatus(value: string | null): BatchStatus | undefined | null {
  if (value === null || value === '') return undefined
  return isBatchStatus(value) ? value : null
}

/**
 * GET /api/batches
 * List delivery batches with optional filtering and pagination.
 * Query params: status, hostel_block, start_date, end_date, limit, offset
 */
export async function GET(request: Request) {
  try {
    await connection()
    const { searchParams } = new URL(request.url)
    const status = parseStatus(searchParams.get('status'))

    // Unknown status values should fail fast instead of silently returning []
    if (status === null) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${BATCH_STATUSES.join(', ')}` },
        { status: 400 }
      )
    }

    const limit = parseInteger(searchParams.get('limit'), DEFAULT_LIMIT)
    if (limit === null) {
      return NextResponse.json({ error: 'limit must be a number' }, { status: 400 })
    }

    const offset = parseInteger(searchParams.get('offset'), 0)
    if (offset === null || offset < 0) {
      return NextResponse.json({ error: 'offset must be a positive number' }, { status: 400 })
    }

    const hostelBlock = searchParams.get('hostel_block')?.trim() || undefined
    const startDate = searchParams.get('start_date') || undefined
    const endDate = searchParams.get('end_date') || undefined

    // Date filters must be parseable so Postgres never receives garbage
    if (startDate && Number.isNaN(Date.parse(startDate))) {
      return NextResponse.json({ error: 'start_date must be a valid date' }, { status: 400 })
    }
    if (endDate && Number.isNaN(Date.parse(endDate))) {
      return NextResponse.json({ error: 'end_date must be a valid date' }, { status: 400 })
    }

    // Cap the page size and clamp it to a safe range
    const safeLimit = Math.min(Math.max(limit, 1), MAX_LIMIT)

    let query = supabase
      .from('delivery_batches')
      .select(BATCH_COLUMNS, { count: 'exact' })
      .order('scheduled_time', { ascending: false })
      .range(offset, offset + safeLimit - 1)

    // Apply optional filters only when supplied by the client
    if (status) query = query.eq('status', status)
    if (hostelBlock) query = query.eq('hostel_block', hostelBlock)
    if (startDate) query = query.gte('scheduled_time', startDate)
    if (endDate) query = query.lte('scheduled_time', endDate)

    const { data, error, count } = await query

    if (error) {
      console.error('GET /api/batches database error:', error)
      return NextResponse.json({ error: 'Failed to fetch batches' }, { status: 500 })
    }

    const rows = (data ?? []) as unknown as DeliveryBatchRow[]
    const batches: BatchRecord[] = rows.map(mapBatchRow)

    // Pagination metadata is stable even when the table is empty
    return NextResponse.json({
      batches,
      pagination: {
        total: count ?? batches.length,
        limit: safeLimit,
        offset,
        hasMore: (count ?? batches.length) > offset + safeLimit,
      },
    })
  } catch (error) {
    console.error('GET /api/batches error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * POST /api/batches
 * Create a batch manually, or trigger the scheduler with { trigger: 'create_batches' }.
 */
export async function POST(request: Request) {
  try {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }

    if (!isRecord(body)) {
      return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 })
    }

    // Manual scheduler trigger (also used by admins for demos)
    if (body.trigger === 'create_batches' || body.trigger === 'manual' || body.trigger === true) {
      const hostelBlock =
        typeof body.hostel_block === 'string' && body.hostel_block.trim().length > 0
          ? body.hostel_block.trim()
          : undefined

      const batches = await createBatchesFromSubscriptions({ hostel_block: hostelBlock })

      return NextResponse.json(
        {
          success: true,
          created: batches.length,
          batches,
          message:
            batches.length > 0
              ? `Created ${batches.length} batch(es)`
              : 'No active subscriptions needed batching',
        },
        { status: 201 }
      )
    }

    // Shape validation keeps error messages precise and user friendly
    const input = body as Partial<ManualBatchInput>
    if (typeof input.hostel_block !== 'string' || input.hostel_block.trim().length === 0) {
      return NextResponse.json({ error: 'hostel_block is required' }, { status: 400 })
    }

    if (!Array.isArray(input.meal_ids) || input.meal_ids.length === 0) {
      return NextResponse.json(
        { error: 'meal_ids must be a non-empty array' },
        { status: 400 }
      )
    }

    if (!input.meal_ids.every((mealId) => typeof mealId === 'string' && mealId.length > 0)) {
      return NextResponse.json({ error: 'meal_ids must contain only strings' }, { status: 400 })
    }

    if (input.meal_ids.length > 50) {
      return NextResponse.json({ error: 'Maximum 50 meals per batch' }, { status: 400 })
    }

    if (input.meal_ids.length < 10) {
      return NextResponse.json(
        { error: 'Minimum 10 meals per batch for efficiency' },
        { status: 400 }
      )
    }

    if (typeof input.scheduled_time !== 'string' || Number.isNaN(Date.parse(input.scheduled_time))) {
      return NextResponse.json(
        { error: 'scheduled_time must be a valid ISO date' },
        { status: 400 }
      )
    }

    const partnerId =
      typeof input.delivery_partner_id === 'string' && input.delivery_partner_id.length > 0
        ? input.delivery_partner_id
        : null

    const batchId = crypto.randomUUID()
    const payload = {
      id: batchId,
      hostel_block: input.hostel_block.trim(),
      meal_ids: input.meal_ids,
      partner_id: partnerId,
      status: partnerId ? ('assigned' as const) : ('pending' as const),
      scheduled_time: new Date(input.scheduled_time).toISOString(),
    }

    const { data, error } = await supabase
      .from('delivery_batches')
      .insert(payload)
      .select(BATCH_COLUMNS)
      .single()

    if (error) {
      console.error('POST /api/batches insert error:', error)
      return NextResponse.json({ error: 'Failed to create batch' }, { status: 500 })
    }

    const batch = mapBatchRow(data as unknown as DeliveryBatchRow)

    // Queue failures should not roll back a successfully persisted batch
    let queued = true
    try {
      await addBatchJob({
        batch_id: batch.id,
        hostel_block: batch.hostel_block,
        meal_ids: batch.meal_ids,
        delivery_partner_id: batch.delivery_partner_id,
        scheduled_time: batch.scheduled_time,
      })
    } catch (queueError) {
      queued = false
      console.error('POST /api/batches queue error:', queueError)
    }

    return NextResponse.json({ success: true, batch, queued }, { status: 201 })
  } catch (error) {
    console.error('POST /api/batches error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
