# serverless-ingest

> Event-driven **document ingestion & report-generation** pipeline on AWS — defined end-to-end with the AWS CDK.

[![CI](https://github.com/dantedimon/serverless-ingest/actions/workflows/ci.yml/badge.svg)](https://github.com/dantedimon/serverless-ingest/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
![AWS CDK](https://img.shields.io/badge/AWS_CDK-v2-FF9900?logo=amazonaws&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

A client uploads a document straight to S3 with a presigned URL. The object landing in the bucket kicks off a fully event-driven pipeline that processes it and stores a generated report — with dead-letter handling, idempotency, and partial-batch retries throughout. It is an open-source distillation of the serverless document/report pipelines I built on a health-tech platform.

The whole thing is **infrastructure-as-code** (AWS CDK, TypeScript) and can be exercised locally against [LocalStack](https://localstack.cloud) — no AWS account required to try it.

---

## Architecture

```mermaid
flowchart TD
  Client([Client])
  API["API Gateway (HTTP API)"]
  UP["Lambda: create-upload\n(presigned PUT)"]
  S3[("S3 bucket\nincoming/")]
  Q["SQS queue"]
  DLQ["SQS dead-letter queue"]
  PROC["Lambda: process-document"]
  DDB[("DynamoDB\nReports")]
  SNS["SNS topic\n(notifications)"]
  GET["Lambda: get-report"]

  Client -- "POST /uploads" --> API --> UP --> Client
  Client -- "PUT (presigned)" --> S3
  S3 -- "ObjectCreated" --> Q --> PROC
  Q -. "maxReceiveCount=3" .-> DLQ
  PROC --> DDB
  PROC --> SNS
  Client -- "GET /reports/{key}" --> API --> GET --> DDB
```

## What each piece demonstrates

| Concern | How it's handled |
|---|---|
| **Direct-to-S3 uploads** | Presigned `PUT` URLs — the API never proxies file bytes |
| **Event-driven decoupling** | S3 → SQS → Lambda; producer and consumer scale independently |
| **Idempotency** | Conditional `PutItem` (`attribute_not_exists`) keyed by a sha256 of bucket+key, so at-least-once re-delivery processes each object once |
| **Partial-batch retries** | `reportBatchItemFailures` returns only failed messages for redelivery |
| **Poison-message isolation** | Dead-letter queue after 3 receives |
| **Least privilege** | Each Lambda gets only the grants it needs (`grantPut`, `grantReadData`, `grantReadWriteData`) |

---

## Project layout

```
bin/app.ts               # CDK app entrypoint
infra/ingest-stack.ts    # the whole pipeline as IaC
src/handlers/            # Lambda handlers (thin AWS glue)
src/lib/                 # pure, unit-tested domain logic
  report.ts              #   report generation
  events.ts              #   S3-over-SQS event parsing
  idempotency.ts         #   idempotency key derivation
```

The design keeps **all business logic in `src/lib`** as pure functions, so it is unit-tested without mocking AWS. Handlers stay thin.

---

## Run the tests

```bash
npm install
npm run lint
npm run build      # tsc --noEmit (type-checks handlers + CDK)
npm test           # unit tests for the domain logic
npm run synth      # cdk synth — proves the infrastructure compiles
```

## Try it locally with LocalStack

```bash
docker compose -f docker-compose.localstack.yml up -d
npm i -g aws-cdk-local
cdklocal bootstrap
cdklocal deploy

# then: POST /uploads to get a presigned URL, PUT a file to it,
# and GET /reports/{key} to see the generated report.
```

## Deploy to AWS

```bash
npx cdk bootstrap     # once per account/region
npm run deploy
# outputs: ApiUrl, BucketName, TableName
npm run destroy       # tear everything down
```

---

## Design decisions

- **Presigned URLs over API-proxied uploads.** Streaming file bytes through API Gateway + Lambda is slow, size-limited, and expensive. Presigned `PUT` lets the client talk to S3 directly; the pipeline reacts to the resulting event.
- **SQS between S3 and the worker.** A queue absorbs bursts, gives visibility-timeout retries for free, and enables a DLQ. It also decouples ingestion throughput from processing throughput.
- **Idempotency on object identity, not delivery id.** SQS is at-least-once, so the same object can arrive twice. Keying dedup on bucket+key (not the volatile messageId) makes reprocessing genuinely idempotent.
- **Partial-batch failure reporting.** Without it, one poison message fails a whole batch of five and they all get retried. `reportBatchItemFailures` retries only what actually failed.
- **Logic separated from AWS glue.** Pure `src/lib` functions are trivially testable and portable; the SDK calls live in three tiny handlers.

## Tech stack

AWS CDK v2 · Lambda · S3 · SQS/SNS · DynamoDB · API Gateway (HTTP API) · AWS SDK v3 · TypeScript · Jest · LocalStack

## License

[MIT](./LICENSE) © Dmytro Gaiduk
