// Next.js calls this once per server instance, so it is the right place to
// start long-lived BullMQ workers. Edge runtime has no Redis sockets.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  // The worker is opt-in so builds and serverless previews stay quiet
  if (process.env.BATCH_WORKER_ENABLED !== 'true') {
    console.info(
      'Batch worker disabled. Set BATCH_WORKER_ENABLED=true to process delivery jobs.'
    )
    return
  }

  const hasRedis = Boolean(process.env.REDIS_URL || process.env.REDIS_HOST)
  if (!hasRedis) {
    console.warn('Batch worker skipped: configure REDIS_URL or REDIS_HOST.')
    return
  }

  // Import inside register so Redis code never loads on the edge runtime
  const { startBatchProcessing } = await import('./lib/batchProcessor')
  await startBatchProcessing()
  console.info('Batch delivery worker and 30-minute scheduler started.')
}
