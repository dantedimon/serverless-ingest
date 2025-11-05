export interface IngestJob {
  bucket: string;
  key: string;
  size: number;
  /** SQS messageId — used to report per-item batch failures back to Lambda. */
  eventId: string;
}

interface SqsRecordLike {
  messageId: string;
  body: string;
}

interface SqsEventLike {
  Records?: SqsRecordLike[];
}

/**
 * S3 delivers `ObjectCreated` notifications to SQS as a JSON envelope in the
 * message body. This normalizes a Lambda SQS event into flat ingest jobs,
 * URL-decoding the object key the way S3 encodes it.
 */
export function parseJobs(event: SqsEventLike): IngestJob[] {
  const jobs: IngestJob[] = [];
  for (const record of event.Records ?? []) {
    let parsed: any;
    try {
      parsed = JSON.parse(record.body);
    } catch {
      continue;
    }
    for (const s3Record of parsed.Records ?? []) {
      const s3 = s3Record?.s3;
      if (!s3?.bucket?.name || !s3?.object?.key) {
        continue;
      }
      jobs.push({
        bucket: s3.bucket.name,
        key: decodeURIComponent(String(s3.object.key).replace(/\+/g, ' ')),
        size: Number(s3.object.size ?? 0),
        eventId: record.messageId,
      });
    }
  }
  return jobs;
}
