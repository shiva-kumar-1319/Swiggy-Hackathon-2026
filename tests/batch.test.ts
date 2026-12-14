import { describe, it, expect, vi, beforeEach } from 'vitest'

// Direct route calls in Vitest do not have Next's request context.
vi.mock('next/server', async (load) => ({
  ...await load<typeof import('next/server')>(), connection: async () => {},
}))

// Shared in-memory Supabase mock created before any module import runs
const dbMock = vi.hoisted(() => {
  type DbError = { code?: string; message: string }
  type DbResult = { data: unknown; error: DbError | null; count?: number | null }
  type WriteOperation = 'insert' | 'upsert' | 'update'
  type WriteRecord = { table: string; operation: WriteOperation; payload: unknown }

  const results = new Map<string, DbResult[]>()
  const writes: WriteRecord[] = []
  let generatedId = 0

  // Queue a one-shot response for the next read on a table
  const enqueue = (table: string, result: DbResult): void => {
    const pending = results.get(table) ?? []
    pending.push(result)
    results.set(table, pending)
  }

  // Reset all queued rows and recorded writes between tests
  const reset = (): void => {
    results.clear()
    writes.length = 0
    generatedId = 0
  }

  // Reads default to an empty successful response
  const nextRead = (table: string): DbResult => {
    const pending = results.get(table)
    if (pending && pending.length > 0) return pending.shift() as DbResult
    return { data: [], error: null, count: 0 }
  }

  // Writes echo the payload so routes can map the "persisted" row
  const nextWrite = (operation: WriteOperation, payload: unknown): DbResult => {
    generatedId += 1
    const base = typeof payload === 'object' && payload !== null ? { ...payload } : {}
    const row = {
      id: `inserted-${generatedId}`,
      created_at: '2026-12-10T08:00:00.000Z',
      delivered_at: null,
      ...base,
    }
    return { data: row, error: null, count: null }
  }

  // Minimal chainable PostgREST query builder used by the route handlers
  class Query implements PromiseLike<DbResult> {
    private operation: 'select' | WriteOperation = 'select'
    private payload: unknown = null

    constructor(private readonly table: string) {}

    select = vi.fn((): Query => this)

    insert = vi.fn((payload: unknown): Query => {
      this.operation = 'insert'
      this.payload = payload
      writes.push({ table: this.table, operation: 'insert', payload })
      return this
    })

    upsert = vi.fn((payload: unknown): Query => {
      this.operation = 'upsert'
      this.payload = payload
      writes.push({ table: this.table, operation: 'upsert', payload })
      return this
    })

    update = vi.fn((payload: unknown): Query => {
      this.operation = 'update'
      this.payload = payload
      writes.push({ table: this.table, operation: 'update', payload })
      return this
    })

    eq = vi.fn((): Query => this)
    'in'(): Query {
      return this
    }
    gte = vi.fn((): Query => this)
    lte = vi.fn((): Query => this)
    contains = vi.fn((): Query => this)
    order = vi.fn((): Query => this)
    range = vi.fn((): Query => this)
    limit = vi.fn((): Query => this)
    single = vi.fn((): Promise<DbResult> => this.resolve())
    maybeSingle = vi.fn((): Promise<DbResult> => this.resolve())

    then<TResult1 = DbResult, TResult2 = never>(
      onfulfilled?: ((value: DbResult) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ): PromiseLike<TResult1 | TResult2> {
      return this.resolve().then(onfulfilled, onrejected)
    }

    private resolve(): Promise<DbResult> {
      if (this.operation === 'select') {
        return Promise.resolve(nextRead(this.table))
      }
      return Promise.resolve(nextWrite(this.operation, this.payload))
    }
  }

  return { results, writes, enqueue, reset, Query }
})

// Swap the real Supabase client for the in-memory query builder
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: (table: string) => new dbMock.Query(table),
  })),
}))

// Shared BullMQ mock that records job creation and scheduler registrations
const queueMock = vi.hoisted(() => {
  interface QueueOptionsMock {
    connection?: unknown
    defaultJobOptions?: {
      attempts?: number
      backoff?: unknown
      removeOnComplete?: unknown
      removeOnFail?: unknown
    }
  }

  class MockQueue {
    name: string
    opts: QueueOptionsMock
    add = vi.fn()
    upsertJobScheduler = vi.fn()
    clean = vi.fn()
    close = vi.fn()
    getWaitingCount = vi.fn()
    getActiveCount = vi.fn()
    getCompletedCount = vi.fn()
    getFailedCount = vi.fn()
    getDelayedCount = vi.fn()

    constructor(name: string, opts: QueueOptionsMock) {
      this.name = name
      this.opts = opts
      this.add.mockResolvedValue({ id: 'job-1' })
      this.upsertJobScheduler.mockResolvedValue({ id: 'scheduler-1' })
      this.clean.mockResolvedValue([])
      this.close.mockResolvedValue(undefined)
      this.getWaitingCount.mockResolvedValue(5)
      this.getActiveCount.mockResolvedValue(2)
      this.getCompletedCount.mockResolvedValue(10)
      this.getFailedCount.mockResolvedValue(1)
      this.getDelayedCount.mockResolvedValue(3)
      instances.push(this)
    }
  }

  class MockWorker {
    on = vi.fn()
    close = vi.fn().mockResolvedValue(undefined)

    constructor(
      public readonly name: string,
      public readonly processor: unknown,
      public readonly opts: unknown
    ) {}
  }

  const instances: MockQueue[] = []
  return { instances, MockQueue, MockWorker }
})

// Replace BullMQ with deterministic mocks; no Redis is required in tests
vi.mock('bullmq', () => ({
  Queue: queueMock.MockQueue,
  Worker: queueMock.MockWorker,
}))

import {
  BATCH_CRON_PATTERN,
  BATCH_CRON_SCHEDULER_ID,
  BATCH_DELIVERY_QUEUE,
  CREATE_BATCHES_JOB,
  PROCESS_BATCH_JOB,
  addBatchJob,
  getBatchQueue,
  getQueueStats,
  scheduleBatchCreation,
} from '@/lib/queue'
import {
  MAX_BATCH_SIZE,
  buildMealAssignments,
  createBatchesFromSubscriptions,
  createDeterministicBatchId,
  groupMealsIntoBatches,
  selectMealId,
  type DeliverySlot,
  type MealAssignment,
} from '@/lib/batchProcessor'
import { GET as listBatches, POST as createBatch } from '@/app/api/batches/route'
import {
  DELETE as cancelBatch,
  GET as getBatch,
  PATCH as updateBatch,
} from '@/app/api/batches/[id]/route'

// A future timestamp keeps queue delay assertions deterministic
const FUTURE_TIME = '2026-12-11T12:00:00.000Z'
const SAMPLE_BATCH_ID = '550e8400-e29b-41d4-a716-446655440000'

// The queue singleton is created lazily by the module under test
function getMockQueue(): ReturnType<typeof getBatchQueue> {
  return getBatchQueue()
}

// Build a fixed number of assignments for one hostel block + time slot
function makeAssignments(
  count: number,
  hostelBlock = 'Block A',
  timeSlot: DeliverySlot = '12:00'
): MealAssignment[] {
  return Array.from({ length: count }, (_, index) => ({
    subscription_id: `sub-${index}`,
    user_id: `user-${index}`,
    hostel_block: hostelBlock,
    time_slot: timeSlot,
    meal_id: `meal-${index}`,
  }))
}

// Read a recorded write payload as a plain object
function writtenPayload(index: number): Record<string, unknown> {
  const payload = dbMock.writes[index]?.payload
  return typeof payload === 'object' && payload !== null
    ? (payload as Record<string, unknown>)
    : {}
}

// Seed a delivery_batches read response with sensible defaults
function enqueueBatchRow(overrides: Record<string, unknown> = {}): void {
  dbMock.enqueue('delivery_batches', {
    data: [
      {
        id: SAMPLE_BATCH_ID,
        hostel_block: 'Block A',
        meal_ids: ['meal-1', 'meal-2'],
        partner_id: null,
        status: 'pending',
        scheduled_time: FUTURE_TIME,
        created_at: '2026-12-10T08:00:00.000Z',
        delivered_at: null,
        ...overrides,
      },
    ],
    error: null,
    count: 1,
  })
}

describe('Batch grouping logic', () => {
  it('groups 50 meals from one hostel and slot into a single batch', () => {
    const batches = groupMealsIntoBatches(makeAssignments(50))

    expect(batches).toHaveLength(1)
    expect(batches[0].meal_count).toBe(50)
    expect(batches[0].meal_ids).toHaveLength(MAX_BATCH_SIZE)
    expect(batches[0].hostel_block).toBe('Block A')
    expect(batches[0].time_slot).toBe('12:00')
  })

  it('splits more than 50 meals into multiple van-sized batches', () => {
    const batches = groupMealsIntoBatches(makeAssignments(55))

    expect(batches).toHaveLength(2)
    expect(batches[0].meal_ids).toHaveLength(50)
    expect(batches[1].meal_ids).toHaveLength(5)
    expect(batches[0].meal_ids).not.toContain('meal-50')
    expect(batches[1].meal_ids[0]).toBe('meal-50')
  })

  it('groups meals by both hostel block and time slot', () => {
    const assignments = [
      ...makeAssignments(2, 'Block A', '12:00'),
      ...makeAssignments(2, 'Block B', '12:00'),
      ...makeAssignments(1, 'Block A', '19:00'),
    ]

    const batches = groupMealsIntoBatches(assignments)

    expect(batches).toHaveLength(3)
    expect(batches.map((batch) => `${batch.hostel_block}:${batch.time_slot}`)).toEqual([
      'Block A:12:00',
      'Block B:12:00',
      'Block A:19:00',
    ])
  })

  it('rejects an invalid maximum batch size', () => {
    expect(() => groupMealsIntoBatches([], 0)).toThrow('maxBatchSize')
  })

  it('creates two assignments for basic and three for pro/gym plans', () => {
    const subscriptions = [
      { id: 'sub-basic', user_id: 'u1', plan_type: 'basic', users: { hostel_block: 'Block A' } },
      { id: 'sub-pro', user_id: 'u2', plan_type: 'pro', users: { hostel_block: 'Block A' } },
      { id: 'sub-gym', user_id: 'u3', plan_type: 'gym', users: [{ hostel_block: 'Block B' }] },
    ]

    const assignments = buildMealAssignments(subscriptions, ['meal-1', 'meal-2'])

    expect(assignments).toHaveLength(8)
    expect(assignments.filter((item) => item.subscription_id === 'sub-basic')).toHaveLength(2)
    expect(assignments.filter((item) => item.subscription_id === 'sub-pro')).toHaveLength(3)
    expect(assignments.filter((item) => item.subscription_id === 'sub-gym')).toHaveLength(3)
  })

  it('skips subscriptions without a hostel block', () => {
    const assignments = buildMealAssignments(
      [{ id: 'sub-1', user_id: 'u1', plan_type: 'pro', users: { hostel_block: null } }],
      ['meal-1']
    )

    expect(assignments).toEqual([])
  })

  it('selects meals deterministically and creates stable batch ids', () => {
    const first = selectMealId(['meal-1', 'meal-2', 'meal-3'], 'sub-1:12:00')
    const second = selectMealId(['meal-1', 'meal-2', 'meal-3'], 'sub-1:12:00')

    expect(first).toBe(second)
    expect(first).not.toBeNull()
    expect(selectMealId([], 'empty')).toBeNull()
    expect(createDeterministicBatchId('2026-12-10|Block A|12:00|0')).toBe(
      createDeterministicBatchId('2026-12-10|Block A|12:00|0')
    )
  })
})

describe('Queue configuration and jobs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    dbMock.reset()
  })

  it('uses the batch-delivery queue name', () => {
    expect(BATCH_DELIVERY_QUEUE).toBe('batch-delivery')
    expect(getMockQueue().name).toBe('batch-delivery')
  })

  it('configures retries and cleanup defaults', () => {
    const options = getMockQueue().opts.defaultJobOptions
    expect(options?.attempts).toBe(3)
    expect(options?.removeOnComplete).toBe(100)
  })

  it('adds a process-batch job with the expected payload', async () => {
    const data = {
      batch_id: SAMPLE_BATCH_ID,
      hostel_block: 'Block A',
      meal_ids: ['meal-1', 'meal-2'],
      delivery_partner_id: 'partner-1',
      scheduled_time: FUTURE_TIME,
    }

    const job = await addBatchJob(data)

    expect(job).toEqual({ id: 'job-1' })
    expect(getMockQueue().add).toHaveBeenCalledWith(
      PROCESS_BATCH_JOB,
      data,
      expect.objectContaining({ jobId: SAMPLE_BATCH_ID })
    )
  })

  it('registers the 30-minute batch creation cron', async () => {
    const schedulerId = await scheduleBatchCreation()

    expect(schedulerId).toBe(BATCH_CRON_SCHEDULER_ID)
    expect(getMockQueue().upsertJobScheduler).toHaveBeenCalledWith(
      BATCH_CRON_SCHEDULER_ID,
      { pattern: BATCH_CRON_PATTERN },
      expect.objectContaining({ name: CREATE_BATCHES_JOB })
    )
    expect(BATCH_CRON_PATTERN).toBe('*/30 * * * *')
  })

  it('returns aggregated queue statistics', async () => {
    const stats = await getQueueStats()

    expect(stats).toEqual({
      waiting: 5,
      active: 2,
      completed: 10,
      failed: 1,
      delayed: 3,
      total: 21,
    })
  })
})

describe('createBatchesFromSubscriptions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    dbMock.reset()
  })

  it('returns no batches when there are no active subscriptions', async () => {
    dbMock.enqueue('subscriptions', { data: [], error: null, count: 0 })
    dbMock.enqueue('meals', { data: [{ id: 'meal-1' }], error: null, count: 1 })

    const batches = await createBatchesFromSubscriptions({
      now: new Date('2026-12-10T02:00:00.000Z'),
    })

    expect(batches).toEqual([])
    expect(dbMock.writes).toHaveLength(0)
  })

  it('creates one batch per slot and assigns an available partner', async () => {
    dbMock.enqueue('subscriptions', {
      data: [
        {
          id: 'sub-1',
          user_id: 'user-1',
          plan_type: 'basic',
          users: { hostel_block: 'Block A' },
        },
      ],
      error: null,
      count: 1,
    })
    dbMock.enqueue('meals', {
      data: [{ id: 'meal-1' }, { id: 'meal-2' }],
      error: null,
      count: 2,
    })
    dbMock.enqueue('delivery_partners', {
      data: [{ id: 'partner-1', name: 'Ravi' }],
      error: null,
      count: 1,
    })
    dbMock.enqueue('delivery_partners', {
      data: [{ id: 'partner-1', name: 'Ravi' }],
      error: null,
      count: 1,
    })

    const batches = await createBatchesFromSubscriptions({
      now: new Date('2026-12-10T02:00:00.000Z'),
      hostel_block: 'Block A',
    })

    expect(batches).toHaveLength(2)
    expect(batches.every((batch) => batch.delivery_partner_id === 'partner-1')).toBe(true)
    expect(batches.every((batch) => batch.status === 'assigned')).toBe(true)
    expect(dbMock.writes.filter((write) => write.operation === 'upsert')).toHaveLength(2)
    expect(writtenPayload(0).hostel_block).toBe('Block A')
    expect(getMockQueue().add).toHaveBeenCalledTimes(2)
  })
})

describe('Batch API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    dbMock.reset()
  })

  describe('GET /api/batches', () => {
    it('lists batches and caps oversized limits at 100', async () => {
      enqueueBatchRow()

      const response = await listBatches(
        new Request('http://localhost/api/batches?limit=200&status=pending')
      )
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.batches).toHaveLength(1)
      expect(body.batches[0].meal_count).toBe(2)
      expect(body.pagination.limit).toBe(100)
    })

    it('rejects an invalid status filter', async () => {
      const response = await listBatches(
        new Request('http://localhost/api/batches?status=lost')
      )

      expect(response.status).toBe(400)
    })

    it('rejects non-numeric pagination values', async () => {
      const response = await listBatches(
        new Request('http://localhost/api/batches?limit=abc')
      )

      expect(response.status).toBe(400)
    })
  })

  describe('POST /api/batches', () => {
    it('rejects a missing hostel block', async () => {
      const response = await createBatch(
        new Request('http://localhost/api/batches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ meal_ids: ['meal-1'] }),
        })
      )
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error).toContain('hostel_block')
    })

    it('rejects empty meal ids', async () => {
      const response = await createBatch(
        new Request('http://localhost/api/batches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hostel_block: 'Block A', meal_ids: [] }),
        })
      )
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error).toContain('non-empty array')
    })

    it('rejects more than 50 meals', async () => {
      const response = await createBatch(
        new Request('http://localhost/api/batches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hostel_block: 'Block A',
            meal_ids: Array.from({ length: 51 }, (_, index) => `meal-${index}`),
          }),
        })
      )
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error).toContain('Maximum 50 meals')
    })

    it('rejects fewer than 10 meals', async () => {
      const response = await createBatch(
        new Request('http://localhost/api/batches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hostel_block: 'Block A',
            meal_ids: ['meal-1', 'meal-2'],
          }),
        })
      )
      const body = await response.json()

      expect(response.status).toBe(400)
      expect(body.error).toContain('Minimum 10 meals')
    })

    it('rejects an invalid scheduled time', async () => {
      const response = await createBatch(
        new Request('http://localhost/api/batches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hostel_block: 'Block A',
            meal_ids: Array.from({ length: 10 }, (_, index) => `meal-${index}`),
            scheduled_time: 'not-a-date',
          }),
        })
      )

      expect(response.status).toBe(400)
    })

    it('creates and queues a manual batch', async () => {
      const response = await createBatch(
        new Request('http://localhost/api/batches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hostel_block: 'Block A',
            meal_ids: Array.from({ length: 10 }, (_, index) => `meal-${index}`),
            scheduled_time: FUTURE_TIME,
          }),
        })
      )
      const body = await response.json()

      expect(response.status).toBe(201)
      expect(body.success).toBe(true)
      expect(body.queued).toBe(true)
      expect(body.batch.meal_count).toBe(10)
      expect(writtenPayload(0).status).toBe('pending')
      expect(getMockQueue().add).toHaveBeenCalledWith(
        PROCESS_BATCH_JOB,
        expect.objectContaining({ hostel_block: 'Block A' }),
        expect.objectContaining({ jobId: body.batch.id })
      )
    })

    it('runs the scheduler synchronously when triggered', async () => {
      dbMock.enqueue('subscriptions', {
        data: [
          {
            id: 'sub-1',
            user_id: 'user-1',
            plan_type: 'basic',
            users: { hostel_block: 'Block A' },
          },
        ],
        error: null,
        count: 1,
      })
      dbMock.enqueue('meals', { data: [{ id: 'meal-1' }], error: null, count: 1 })
      dbMock.enqueue('delivery_partners', { data: [], error: null, count: 0 })
      dbMock.enqueue('delivery_partners', { data: [], error: null, count: 0 })

      const response = await createBatch(
        new Request('http://localhost/api/batches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trigger: 'create_batches', hostel_block: 'Block A' }),
        })
      )
      const body = await response.json()

      expect(response.status).toBe(201)
      expect(body.created).toBe(2)
      expect(body.batches).toHaveLength(2)
    })
  })

  describe('GET /api/batches/[id]', () => {
    it('rejects a malformed id', async () => {
      const response = await getBatch(new Request('http://localhost/api/batches/nope'), {
        params: Promise.resolve({ id: 'nope' }),
      })

      expect(response.status).toBe(400)
    })

    it('returns 404 when the batch does not exist', async () => {
      dbMock.enqueue('delivery_batches', {
        data: null,
        error: { code: 'PGRST116', message: 'No rows found' },
        count: 0,
      })

      const response = await getBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )

      expect(response.status).toBe(404)
    })

    it('returns a batch with its meals and partner', async () => {
      dbMock.enqueue('delivery_batches', {
        data: {
          id: SAMPLE_BATCH_ID,
          hostel_block: 'Block A',
          meal_ids: ['meal-1', 'meal-2'],
          partner_id: 'partner-1',
          status: 'assigned',
          scheduled_time: FUTURE_TIME,
          created_at: '2026-12-10T08:00:00.000Z',
          delivered_at: null,
        },
        error: null,
        count: 1,
      })
      dbMock.enqueue('delivery_partners', {
        data: {
          id: 'partner-1',
          name: 'Ravi',
          phone: '9999999999',
          vehicle_type: 'bike',
          vehicle_number: 'DL-01',
        },
        error: null,
        count: 1,
      })
      dbMock.enqueue('meals', {
        data: [{ id: 'meal-1', name: 'Paneer Bowl', price: 180, cuisine_type: 'North Indian' }],
        error: null,
        count: 1,
      })

      const response = await getBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.batch.id).toBe(SAMPLE_BATCH_ID)
      expect(body.batch.delivery_partner.name).toBe('Ravi')
      expect(body.batch.meals).toHaveLength(1)
    })
  })

  describe('PATCH /api/batches/[id]', () => {
    it('rejects an invalid status', async () => {
      const response = await updateBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'teleported' }),
        }),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )

      expect(response.status).toBe(400)
    })

    it('rejects an invalid transition from delivered', async () => {
      dbMock.enqueue('delivery_batches', {
        data: { id: SAMPLE_BATCH_ID, status: 'delivered', partner_id: null },
        error: null,
        count: 1,
      })

      const response = await updateBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'pending' }),
        }),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )

      expect(response.status).toBe(400)
    })

    it('returns 404 when the assigned partner is missing', async () => {
      dbMock.enqueue('delivery_batches', {
        data: { id: SAMPLE_BATCH_ID, status: 'pending', partner_id: null },
        error: null,
        count: 1,
      })
      dbMock.enqueue('delivery_partners', {
        data: null,
        error: { code: 'PGRST116', message: 'No rows found' },
        count: 0,
      })

      const response = await updateBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'assigned', delivery_partner_id: 'partner-missing' }),
        }),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )

      expect(response.status).toBe(404)
    })

    it('assigns an available partner and updates the batch', async () => {
      dbMock.enqueue('delivery_batches', {
        data: { id: SAMPLE_BATCH_ID, status: 'pending', partner_id: null },
        error: null,
        count: 1,
      })
      dbMock.enqueue('delivery_partners', {
        data: { id: 'partner-1', is_available: true },
        error: null,
        count: 1,
      })

      const response = await updateBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'assigned', delivery_partner_id: 'partner-1' }),
        }),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.success).toBe(true)
      expect(writtenPayload(0).status).toBe('assigned')
      expect(writtenPayload(0).partner_id).toBe('partner-1')
    })
  })

  describe('DELETE /api/batches/[id]', () => {
    it('rejects a malformed id', async () => {
      const response = await cancelBatch(new Request('http://localhost/api/batches/nope'), {
        params: Promise.resolve({ id: 'nope' }),
      })

      expect(response.status).toBe(400)
    })

    it('returns 404 when the batch does not exist', async () => {
      dbMock.enqueue('delivery_batches', {
        data: null,
        error: { code: 'PGRST116', message: 'No rows found' },
        count: 0,
      })

      const response = await cancelBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`, { method: 'DELETE' }),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )

      expect(response.status).toBe(404)
    })

    it('rejects cancelling an in-transit batch', async () => {
      dbMock.enqueue('delivery_batches', {
        data: { id: SAMPLE_BATCH_ID, status: 'in_transit' },
        error: null,
        count: 1,
      })

      const response = await cancelBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`, { method: 'DELETE' }),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )

      expect(response.status).toBe(400)
    })

    it('cancels a pending batch', async () => {
      dbMock.enqueue('delivery_batches', {
        data: { id: SAMPLE_BATCH_ID, status: 'pending' },
        error: null,
        count: 1,
      })

      const response = await cancelBatch(
        new Request(`http://localhost/api/batches/${SAMPLE_BATCH_ID}`, { method: 'DELETE' }),
        { params: Promise.resolve({ id: SAMPLE_BATCH_ID }) }
      )

      expect(response.status).toBe(200)
      expect(writtenPayload(0).status).toBe('cancelled')
    })
  })
})
