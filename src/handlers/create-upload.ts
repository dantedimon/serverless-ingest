import { randomUUID } from 'crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';

const s3 = new S3Client({});
const BUCKET = process.env.BUCKET_NAME as string;

/**
 * POST /uploads -> returns a short-lived presigned S3 PUT URL. The client
 * uploads straight to S3; the object landing under `incoming/` triggers the
 * rest of the pipeline via S3 -> SQS notifications.
 */
export const handler = async (
  event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyResultV2> => {
  const body = event.body ? JSON.parse(event.body) : {};
  const fileName = typeof body.fileName === 'string' ? body.fileName : `upload-${randomUUID()}`;
  const key = `incoming/${randomUUID()}-${fileName}`;

  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: BUCKET, Key: key }),
    { expiresIn: 900 },
  );

  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ uploadUrl, key, expiresIn: 900 }),
  };
};
