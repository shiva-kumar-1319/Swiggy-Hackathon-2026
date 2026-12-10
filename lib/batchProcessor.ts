import { createHash } from 'node:crypto'
import { Worker, type Job } from 'bullmq'
import { createClient } from '@supabase/supabase-js'
import {
  addBatchJob,
  getRedisConnectionOptions,
  scheduleBatchCreation,
  BATCH_DELIVERY_QUEUE,
  BATCH_STATUSES,
  CREATE_BATCHES_JOB,
  PROCESS_BATCH_JOB,
  type BatchJobData,
  type BatchJobResult,
  type BatchQueueData,
  type BatchStatus,
  type CreateBatchesJobData,
} from './queue'

// Server-side Supabase client. The service role key bypasses RLS for scheduling
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// Delivery vans are most efficient when they carry 40-50 meals per stop
export const MIN_BATCH_SIZE = 40
export const MAX_BATCH_SIZE = 50

// Campus delivery slots used by every subscription plan
export const DELIVERY_SLOTS = ['08:00', '12:00', '19:00'] as const
export type DeliverySlot = (typeof DELIVERY_SLOTS)[number]

// Basic gets lunch + dinner, while pro and gym get all three meals
const PLAN_SLOTS: Record<'basic' | 'pro' | 'gym', readonly DeliverySlot[]> = {
  basic: ['12:00', '19:00'],
  pro: DELIVERY_SLOTS,
  gym: DELIVERY_SLOTS,
}

// One meal belongs to one student subscription and one delivery slot
export interface MealAssignment {
  subscription_id: string
  user_id: string
  hostel_block: string
  time_slot: DeliverySlot
  meal_id: string
}

// A group of meal ids that can be delivered together in one van trip
export interface MealBatch {
  batch_key: string
  hostel_block: string
  time_slot: DeliverySlot
  meal_ids: string[]
  meal_count: number
}

// Shape of rows returned by the delivery_batches table
export interface DeliveryBatchRow {
  id: string
  hostel_block: string
  meal_ids: string[] | null
  partner_id: string | null
  status: string
  scheduled_time: string
  created_at: string | null
  delivered_at: string | null
}

// Public API representation of a batch (maps partner_id to delivery_partner_id)
export interface BatchRecord {
  id: string
  hostel_block: string
  meal_ids: string[]
  delivery_partner_id: string | null
  status: BatchStatus
  scheduled_time: string
  created_at: string
  delivered_at: string | null
  meal_count: number
  partner_name?: string | null
}

// Narrow arbitrary database strings to the batch status union
export function isBatchStatus(value: string): value is BatchStatus {
  return (BATCH_STATUSES as readonly string[]).includes(value)
}

// Convert a database row into the stable shape consumed by the API
export function mapBatchRow(row: DeliveryBatchRow): BatchRecord {
  const mealIds = Array.isArray(row.meal_ids) ? row.meal_ids : []

  // Unknown statuses should never crash a dashboard request
  return {
    id: row.id,
    hostel_block: row.hostel_block,
    meal_ids: mealIds,
    delivery_partner_id: row.partner_id,
    status: isBatchStatus(row.status) ? row.status : 'pending',
    scheduled_time: row.scheduled_time,
    created_at: row.created_at ?? new Date().toISOString(),
    delivered_at: row.delivered_at,
    meal_count: mealIds.length,
  }
}

// Pick a meal deterministically so repeated cron runs produce the same plan
export function selectMealId(mealIds: readonly string[], seed: string): string | null {
  if (mealIds.length === 0) return null

  // A small string hash keeps meal distribution stable across processes
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  }

  return mealIds[hash % mealIds.length] ?? null
}

// Group meal assignments by hostel block + slot, then split into van-sized chunks
export function groupMealsIntoBatches(
  assignments: readonly MealAssignment[],
  maxBatchSize: number = MAX_BATCH_SIZE
): MealBatch[] {
  if (maxBatchSize < 1) {
    throw new Error('maxBatchSize must be greater than zero')
  }

  const grouped = new Map<string, { hostel_block: string; time_slot: DeliverySlot; meal_ids: string[] }>()

  // Preserve insertion order so batches are deterministic for the same input
  for (const assignment of assignments) {
    const key = `${assignment.hostel_block}::${assignment.time_slot}`
    const existing = grouped.get(key)

    if (existing) {
      existing.meal_ids.push(assignment.meal_id)
      continue
    }

    grouped.set(key, {
      hostel_block: assignment.hostel_block,
      time_slot: assignment.time_slot,
      meal_ids: [assignment.meal_id],
    })
  }

  const batches: MealBatch[] = []

  // Split each hostel/slot group into chunks of at most 50 meals
  for (const group of grouped.values()) {
    const chunkCount = Math.ceil(group.meal_ids.length / maxBatchSize)

    for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
      const start = chunkIndex * maxBatchSize
      const mealIds = group.meal_ids.slice(start, start + maxBatchSize)

      batches.push({
        batch_key: `${group.hostel_block}|${group.time_slot}|${chunkIndex}`,
        hostel_block: group.hostel_block,
        time_slot: group.time_slot,
        meal_ids: mealIds,
        meal_count: mealIds.length,
      })
    }
  }

  return batches
}

// Supabase joins can return a single object or an array depending on the query
function normalizeJoinedUser(value: unknown): { hostel_block: string | null } | null {
  if (Array.isArray(value)) {
    return value.length > 0 ? normalizeJoinedUser(value[0]) : null
  }

  if (typeof value === 'object' && value !== null && 'hostel_block' in value) {
    const hostelBlock = (value as { hostel_block?: unknown }).hostel_block
    return { hostel_block: typeof hostelBlock === 'string' ? hostelBlock : null }
  }

  return null
}

// Narrow arbitrary database strings to the subscription plan union
function isSubscriptionPlan(value: string): value is 'basic' | 'pro' | 'gym' {
  return value === 'basic' || value === 'pro' || value === 'gym'
}

// Raw subscription shape returned by the active-subscription query
interface RawSubscriptionRow {
  id: string
  user_id: string
  plan_type: string
  users: unknown
}

// Convert active subscriptions into one meal assignment per plan slot
export function buildMealAssignments(
  subscriptions: readonly RawSubscriptionRow[],
  mealIds: readonly string[]
): MealAssignment[] {
  const assignments: MealAssignment[] = []

  for (const subscription of subscriptions) {
    const user = normalizeJoinedUser(subscription.users)
    const hostelBlock = user?.hostel_block?.trim()

    // Subscriptions without a hostel block cannot be routed to a pickup point
    if (!hostelBlock) continue

    const plan = isSubscriptionPlan(subscription.plan_type) ? subscription.plan_type : 'basic'
    const slots = PLAN_SLOTS[plan]

    for (const slot of slots) {
      const mealId = selectMealId(mealIds, `${subscription.id}:${slot}`)
      if (!mealId) continue

      assignments.push({
        subscription_id: subscription.id,
        user_id: subscription.user_id,
        hostel_block: hostelBlock,
        time_slot: slot,
        meal_id: mealId,
      })
    }
  }

  return assignments
}

// Campus schedules are in IST, so derive "today" with a fixed offset
export function getIstDateString(now: Date = new Date()): string {
  const istOffsetMs = 5.5 * 60 * 60 * 1000
  return new Date(now.getTime() + istOffsetMs).toISOString().slice(0, 10)
}

// Build a UTC ISO timestamp from a campus date and local delivery slot
export function getScheduledTime(date: string, timeSlot: string): string {
  return new Date(`${date}T${timeSlot}:00+05:30`).toISOString()
}

// Stable UUID per (date, hostel, slot, chunk) prevents duplicate cron batches
export function createDeterministicBatchId(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex')

  // Force the UUID version (5) and variant (8) nibbles into the digest
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

// Fetch subscriptions that are active on the current campus date
async function fetchActiveSubscriptions(hostelBlock?: string): Promise<RawSubscriptionRow[]> {
  const today = getIstDateString()
  let query = supabase
    .from('subscriptions')
    .select('id, user_id, plan_type, users!inner(hostel_block)')
    .eq('status', 'active')
    .lte('start_date', `${today}T23:59:59+05:30`)
    .gte('end_date', `${today}T00:00:00+05:30`)

  // Optional filter lets admins trigger a single hostel block
  if (hostelBlock) {
    query = query.eq('users.hostel_block', hostelBlock)
  }

  const { data, error } = await query

  if (error) {
    throw new Error(`Failed to fetch active subscriptions: ${error.message}`)
  }

  return (data ?? []) as unknown as RawSubscriptionRow[]
}

// Fetch the candidate menu ids used to fill subscription meal slots
async function fetchAvailableMealIds(): Promise<string[]> {
  const { data, error } = await supabase
    .from('meals')
    .select('id')
    .order('hygiene_score', { ascending: false })
    .limit(MAX_BATCH_SIZE)

  if (error) {
    throw new Error(`Failed to fetch meals: ${error.message}`)
  }

  const rows = (data ?? []) as unknown as Array<{ id?: unknown }>

  // Keep only valid string ids so batching never stores null values
  return rows
    .map((row) => row.id)
    .filter((id): id is string => typeof id === 'string' && id.length > 0)
}

// Delivery partner row used for assignment decisions
interface DeliveryPartnerRow {
  id: string
  name?: string | null
}

// Find the first available partner that covers the hostel block
async function findAvailablePartner(hostelBlock: string): Promise<DeliveryPartnerRow | null> {
  const { data, error } = await supabase
    .from('delivery_partners')
    .select('id, name, hostel_blocks, is_available')
    .eq('is_available', true)
    .contains('hostel_blocks', [hostelBlock])
    .limit(1)

  // The partners table may not exist in early environments; leave batches pending
  if (error) {
    console.warn(`Delivery partner lookup skipped: ${error.message}`)
    return null
  }

  const partners = (data ?? []) as unknown as DeliveryPartnerRow[]
  return partners[0] ?? null
}

// Insert a batch once. Duplicate cron batches are ignored via the primary key
async function persistBatch(payload: {
  id: string
  hostel_block: string
  meal_ids: string[]
  partner_id: string | null
  status: BatchStatus
  scheduled_time: string
}): Promise<DeliveryBatchRow | null> {
  const { data, error } = await supabase
    .from('delivery_batches')
    .upsert(payload, { onConflict: 'id', ignoreDuplicates: true })
    .select(
      'id, hostel_block, meal_ids, partner_id, status, scheduled_time, created_at, delivered_at'
    )
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to persist batch ${payload.id}: ${error.message}`)
  }

  return (data as unknown as DeliveryBatchRow | null) ?? null
}

// Add a newly created batch to the delivery queue without failing the request
async function enqueueBatch(record: BatchRecord): Promise<void> {
  try {
    await addBatchJob({
      batch_id: record.id,
      hostel_block: record.hostel_block,
      meal_ids: record.meal_ids,
      delivery_partner_id: record.delivery_partner_id,
      scheduled_time: record.scheduled_time,
    })
  } catch (error) {
    console.error(`Failed to queue batch ${record.id}:`, error)
  }
}

// Main scheduler entry point used by the cron worker and POST /api/batches
export async function createBatchesFromSubscriptions(options: {
  hostel_block?: string
  now?: Date
  batch_date?: string
} = {}): Promise<BatchRecord[]> {
  const now = options.now ?? new Date()
  const batchDate = options.batch_date ?? getIstDateString(now)

  // Fetch subscriptions and menu options in parallel to keep cron runs fast
  const [subscriptions, mealIds] = await Promise.all([
    fetchActiveSubscriptions(options.hostel_block),
    fetchAvailableMealIds(),
  ])

  const assignments = buildMealAssignments(subscriptions, mealIds)
  const groups = groupMealsIntoBatches(assignments)
  const createdBatches: BatchRecord[] = []

  for (const group of groups) {
    const partner = await findAvailablePartner(group.hostel_block)
    const scheduledTime = getScheduledTime(batchDate, group.time_slot)
    const batchId = createDeterministicBatchId(`${batchDate}|${group.batch_key}`)

    const row = await persistBatch({
      id: batchId,
      hostel_block: group.hostel_block,
      meal_ids: group.meal_ids,
      partner_id: partner?.id ?? null,
      status: partner ? 'assigned' : 'pending',
      scheduled_time: scheduledTime,
    })

    // A null row means this batch already exists for today (cron was idempotent)
    if (!row) continue

    const record = mapBatchRow(row)
    record.partner_name = partner?.name ?? null
    createdBatches.push(record)
    await enqueueBatch(record)
  }

  return createdBatches
}

// Assign an available delivery partner to an existing batch
export async function assignBatchToPartner(
  batchId: string,
  hostelBlock: string
): Promise<string | null> {
  const partner = await findAvailablePartner(hostelBlock)
  if (!partner) return null

  const { error } = await supabase
    .from('delivery_batches')
    .update({ partner_id: partner.id, status: 'assigned' })
    .eq('id', batchId)

  if (error) {
    throw new Error(`Failed to assign partner to batch ${batchId}: ${error.message}`)
  }

  return partner.id
}

// Keep status writes in one place so timestamps stay consistent
async function updateBatchStatus(batchId: string, status: BatchStatus): Promise<void> {
  const update: { status: BatchStatus; delivered_at?: string } = { status }
  if (status === 'delivered') {
    update.delivered_at = new Date().toISOString()
  }

  const { error } = await supabase.from('delivery_batches').update(update).eq('id', batchId)

  if (error) {
    throw new Error(`Failed to update batch ${batchId} to ${status}: ${error.message}`)
  }
}

// Simulate a driver loop without blocking the event loop
function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

// Worker processor for a single delivery batch
export async function processBatchJob(
  job: Job<BatchQueueData, BatchJobResult>
): Promise<BatchJobResult> {
  const data = job.data as BatchJobData
  let partnerId = data.delivery_partner_id

  // Try a late partner assignment if none was available at creation time
  if (!partnerId) {
    partnerId = await assignBatchToPartner(data.batch_id, data.hostel_block)
  }

  if (!partnerId) {
    return { success: false, batch_id: data.batch_id, status: 'pending' }
  }

  await updateBatchStatus(data.batch_id, 'in_transit')

  // The demo can override this delay with BATCH_DELIVERY_SIMULATION_MS
  const simulationMs = Number.parseInt(process.env.BATCH_DELIVERY_SIMULATION_MS ?? '3000', 10)
  if (Number.isFinite(simulationMs) && simulationMs > 0) {
    await wait(simulationMs)
  }

  await updateBatchStatus(data.batch_id, 'delivered')
  return { success: true, batch_id: data.batch_id, status: 'delivered' }
}

// Route jobs to the correct processor based on the BullMQ job name
async function handleJob(job: Job<BatchQueueData, BatchJobResult>): Promise<BatchJobResult> {
  if (job.name === PROCESS_BATCH_JOB) {
    return processBatchJob(job)
  }

  if (job.name === CREATE_BATCHES_JOB) {
    const data = job.data as CreateBatchesJobData
    const batches = await createBatchesFromSubscriptions({ hostel_block: data.hostel_block })
    return { created: batches.length, batch_ids: batches.map((batch) => batch.id) }
  }

  throw new Error(`Unknown batch job name: ${job.name}`)
}

// Create the BullMQ worker that consumes the batch-delivery queue
export function createBatchWorker(): Worker<BatchQueueData, BatchJobResult> {
  const worker = new Worker<BatchQueueData, BatchJobResult>(BATCH_DELIVERY_QUEUE, handleJob, {
    connection: getRedisConnectionOptions(),
    concurrency: 5,
  })

  worker.on('completed', (job) => {
    console.log(`Batch job completed: ${job.name} (${job.id})`)
  })

  worker.on('failed', (job, error) => {
    console.error(`Batch job failed: ${job?.name ?? 'unknown'}`, error)
  })

  return worker
}

// Reuse a single worker across Next.js hot reloads and server instances
type BatchWorkerGlobal = typeof globalThis & {
  __messmateBatchWorker?: Worker<BatchQueueData, BatchJobResult>
}

// Start the worker once and register the recurring 30-minute scheduler
export function ensureBatchWorker(): Worker<BatchQueueData, BatchJobResult> {
  const globalScope = globalThis as BatchWorkerGlobal

  if (!globalScope.__messmateBatchWorker) {
    globalScope.__messmateBatchWorker = createBatchWorker()
  }

  return globalScope.__messmateBatchWorker
}

// Boot the worker and cron used by Next.js instrumentation
export async function startBatchProcessing(): Promise<void> {
  ensureBatchWorker()
  await scheduleBatchCreation()
}
