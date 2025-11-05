import { createHash } from 'crypto';

/**
 * Deterministic idempotency id for an ingested object. Keyed on bucket + object
 * key so that at-least-once SQS re-delivery of the same S3 object is processed
 * exactly once (enforced by a conditional write in the processor).
 */
export function idempotencyKey(job: { bucket: string; key: string }): string {
  return createHash('sha256').update(`${job.bucket}/${job.key}`).digest('hex');
}
