#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { IngestStack } from '../infra/ingest-stack';

const app = new App();
new IngestStack(app, 'ServerlessIngestStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});
