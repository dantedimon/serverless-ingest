import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE = process.env.TABLE_NAME as string;

/** GET /reports/{key} -> the generated report for an ingested document. */
export const handler = async (
  event: APIGatewayProxyEventV2,
): Promise<APIGatewayProxyResultV2> => {
  const key = event.pathParameters?.key;
  if (!key) {
    return { statusCode: 400, body: JSON.stringify({ error: 'missing key' }) };
  }

  const res = await ddb.send(new GetCommand({ TableName: TABLE, Key: { documentKey: key } }));
  if (!res.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: 'not found' }) };
  }

  return {
    statusCode: 200,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(res.Item),
  };
};
