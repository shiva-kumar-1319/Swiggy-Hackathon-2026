import { Queue, type ConnectionOptions, type Job, type JobsOptions } from 'bullmq'

// Queue name and job names shared by producers, workers and API routes
export const BATCH_DELIVERY_QUEUE = 'batch-delivery'
export const PROCESS_BATCH_JOB = 'process-batch'
export const CREATE_BATCHES_JOB = 'create-batches'

// Cron runs at the top and bottom of every hour, i.e. every 30 minutes
export const BATCH_CRON_PATTERN = '*/30 * * * *'
export const BATCH_CRON_SCHEDULER_ID = 'batch-delivery-every-30-min'

// Delivery batch lifecycle used by the database and the API responses
export type BatchStatus = 'pending' | 'assigned' | 'in_transit' | 'delivered' | 'cancelled'
export const BATCH_STATUSES: readonly BatchStatus[] = [
  'pending',
  'assigned',
  'in_transit',
  'delivered',
  'cancelled',
]

// Payload for an individual delivery batch job
export interface BatchJobData {
  batch_id: string
  hostel_block: string
  meal_ids: string[]
  delivery_partner_id: string | null
  scheduled_time: string
}

// Payload used by the recurring "create batches" scheduler job
export interface CreateBatchesJobData {
  trigger: 'cron' | 'manual'
  hostel_block?: string
}

// Every job on the queue uses one of these payload shapes
export type BatchQueueData = BatchJobData | CreateBatchesJobData

// Result returned when a single delivery batch finishes processing
export interface ProcessBatchResult {
  success: boolean
  batch_id: string
  status: BatchStatus
}

// Result returned when the cron/manual batch creation job finishes
export interface CreateBatchesResult {
  created: number
  batch_ids: string[]
}

export type BatchJobResult = ProcessBatchResult | CreateBatchesResult

// Redis can be configured with either a full URL or host/port credentials
export function getRedisConnectionOptions(): ConnectionOptions {
  const password = process.env.REDIS_PASSWORD
  const username = process.env.REDIS_USERNAME

  // A complete URL takes precedence because it can include TLS settings
  if (process.env.REDIS_URL) {
    return { url: process.env.REDIS_URL }
  }

  // Fall back to individual connection settings for local Docker Redis
  return {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: Number.parseInt(process.env.REDIS_PORT ?? '6379', 10),
    username,
    password,
    maxRetriesPerRequest: null,
  }
}

// Keep one lazily created queue per server process to avoid duplicate sockets
let batchQueue: Queue<BatchQueueData, BatchJobResult> | null = null

// Lazily create the queue so importing types never opens a Redis connection
export function getBatchQueue(): Queue<BatchQueueData, BatchJobResult> {
  if (!batchQueue) {
    batchQueue = new Queue<BatchQueueData, BatchJobResult>(BATCH_DELIVERY_QUEUE, {
      connection: getRedisConnectionOptions(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    })
  }

  return batchQueue
}

// Add a delivery batch to the queue, respecting its scheduled delivery time
export async function addBatchJob(data: BatchJobData): Promise<Job<BatchQueueData, BatchJobResult>> {
  const queue = getBatchQueue()
  const options: JobsOptions = { jobId: data.batch_id }
  const scheduledAt = Date.parse(data.scheduled_time)

  // Only delay the job when the scheduled time is still in the future
  if (!Number.isNaN(scheduledAt)) {
    const delay = scheduledAt - Date.now()
    if (delay > 1000) {
      options.delay = delay
    }
  }

  return queue.add(PROCESS_BATCH_JOB, data, options)
}

// Queue an on-demand batch creation run (used by POST /api/batches)
export async function addBatchCreationJob(
  hostelBlock?: string
): Promise<Job<BatchQueueData, BatchJobResult>> {
  const queue = getBatchQueue()
  const data: CreateBatchesJobData = { trigger: 'manual', hostel_block: hostelBlock }

  // An on-demand run should start as soon as a worker is available
  return queue.add(CREATE_BATCHES_JOB, data)
}

// Return a small snapshot of queue health for dashboards and health checks
export async function getQueueStats(): Promise<{
  waiting: number
  active: number
  completed: number
  failed: number
  delayed: number
  total: number
}> {
  const queue = getBatchQueue()
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    queue.getWaitingCount(),
    queue.getActiveCount(),
    queue.getCompletedCount(),
    queue.getFailedCount(),
    queue.getDelayedCount(),
  ])

  // Totals include every job currently tracked by Redis
  return {
    waiting,
    active,
    completed,
    failed,
    delayed,
    total: waiting + active + completed + failed + delayed,
  }
}

// Register the 30-minute cron that creates batches from active subscriptions
export async function scheduleBatchCreation(): Promise<string> {
  const queue = getBatchQueue()
  const data: CreateBatchesJobData = { trigger: 'cron' }

  // Upserting keeps the scheduler idempotent across server restarts
  await queue.upsertJobScheduler(
    BATCH_CRON_SCHEDULER_ID,
    { pattern: BATCH_CRON_PATTERN },
    {
      name: CREATE_BATCHES_JOB,
      data,
      opts: { removeOnComplete: 20, removeOnFail: 20 },
    }
  )

  return BATCH_CRON_SCHEDULER_ID
}

// Remove old completed/failed jobs so Redis memory stays bounded
export async function cleanOldJobs(): Promise<void> {
  const queue = getBatchQueue()
  const retention = 24 * 60 * 60 * 1000
  await queue.clean(retention, 100, 'completed')
  await queue.clean(retention, 100, 'failed')
}

// Close the queue during graceful shutdown or hot reload
export async function closeQueue(): Promise<void> {
  if (!batchQueue) return
  await batchQueue.close()
  batchQueue = null
}
