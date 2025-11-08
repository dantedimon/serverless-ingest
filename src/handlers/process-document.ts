import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { SQSBatchResponse, SQSEvent } from 'aws-lambda';
import { parseJobs } from '../lib/events';
import { idempotencyKey } from '../lib/idempotency';
import { buildReport } from '../lib/report';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE = process.env.TABLE_NAME as string;

/**
 * SQS-triggered worker. Reports per-item failures so only failed messages are
 * retried (and eventually land in the DLQ) instead of the whole batch.
 */
export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  const batchItemFailures: { itemIdentifier: string }[] = [];

  for (const job of parseJobs(event)) {
    try {
      const id = idempotencyKey(job);

      // Reserve the id with a conditional write. If it already exists this is a
      // duplicate delivery of an already-processed object, so we skip it.
      try {
        await ddb.send(
          new PutCommand({
            TableName: TABLE,
            Item: { documentKey: id, status: 'processing', sourceKey: job.key },
            ConditionExpression: 'attribute_not_exists(documentKey)',
          }),
        );
      } catch (err: any) {
        if (err?.name === 'ConditionalCheckFailedException') {
          continue;
        }
        throw err;
      }

      const report = buildReport({ key: job.key, size: job.size });

      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { documentKey: id },
          UpdateExpression: 'SET #s = :done, report = :r',
          ExpressionAttributeNames: { '#s': 'status' },
          ExpressionAttributeValues: { ':done': 'done', ':r': report },
        }),
      );
    } catch {
      batchItemFailures.push({ itemIdentifier: job.eventId });
    }
  }

  return { batchItemFailures };
};
