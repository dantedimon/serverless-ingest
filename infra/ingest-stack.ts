import * as path from 'path';
import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import {
  HttpApi,
  HttpMethod,
} from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3n from 'aws-cdk-lib/aws-s3-notifications';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';

/**
 * Event-driven ingestion pipeline:
 *
 *   POST /uploads ── presigned PUT ──► S3 (incoming/)
 *                                        │  ObjectCreated
 *                                        ▼
 *                                      SQS ──► Lambda (processor) ──► DynamoDB
 *                                        │            │
 *                                        ▼            └─► SNS (notify)
 *                                       DLQ
 *
 *   GET /reports/{key} ◄── Lambda ◄── DynamoDB
 */
export class IngestStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const table = new dynamodb.Table(this, 'ReportsTable', {
      partitionKey: { name: 'documentKey', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const bucket = new s3.Bucket(this, 'DocumentsBucket', {
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const deadLetterQueue = new sqs.Queue(this, 'IngestDlq', {
      retentionPeriod: Duration.days(14),
    });
    const queue = new sqs.Queue(this, 'IngestQueue', {
      visibilityTimeout: Duration.seconds(60),
      deadLetterQueue: { queue: deadLetterQueue, maxReceiveCount: 3 },
    });

    bucket.addEventNotification(
      s3.EventType.OBJECT_CREATED,
      new s3n.SqsDestination(queue),
      { prefix: 'incoming/' },
    );

    const topic = new sns.Topic(this, 'ReportsTopic');

    const environment = {
      TABLE_NAME: table.tableName,
      BUCKET_NAME: bucket.bucketName,
      TOPIC_ARN: topic.topicArn,
    };
    const entry = (file: string): string =>
      path.join(__dirname, '..', 'src', 'handlers', file);

    const processor = new NodejsFunction(this, 'ProcessDocument', {
      runtime: Runtime.NODEJS_20_X,
      entry: entry('process-document.ts'),
      environment,
      timeout: Duration.seconds(30),
    });
    processor.addEventSource(
      new SqsEventSource(queue, { batchSize: 5, reportBatchItemFailures: true }),
    );
    table.grantReadWriteData(processor);
    topic.grantPublish(processor);

    const createUpload = new NodejsFunction(this, 'CreateUpload', {
      runtime: Runtime.NODEJS_20_X,
      entry: entry('create-upload.ts'),
      environment,
    });
    bucket.grantPut(createUpload);

    const getReport = new NodejsFunction(this, 'GetReport', {
      runtime: Runtime.NODEJS_20_X,
      entry: entry('get-report.ts'),
      environment,
    });
    table.grantReadData(getReport);

    const api = new HttpApi(this, 'IngestApi');
    api.addRoutes({
      path: '/uploads',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('CreateUploadIntegration', createUpload),
    });
    api.addRoutes({
      path: '/reports/{key}',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('GetReportIntegration', getReport),
    });

    new CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });
    new CfnOutput(this, 'BucketName', { value: bucket.bucketName });
    new CfnOutput(this, 'TableName', { value: table.tableName });
  }
}
