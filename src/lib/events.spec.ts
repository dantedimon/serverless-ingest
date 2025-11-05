import { parseJobs } from './events';

function s3Notification(bucket: string, key: string, size: number): string {
  return JSON.stringify({
    Records: [
      {
        s3: {
          bucket: { name: bucket },
          object: { key, size },
        },
      },
    ],
  });
}

describe('parseJobs', () => {
  it('normalizes an S3-over-SQS notification into ingest jobs', () => {
    const jobs = parseJobs({
      Records: [
        { messageId: 'm1', body: s3Notification('docs-bucket', 'incoming/a.pdf', 100) },
        { messageId: 'm2', body: s3Notification('docs-bucket', 'incoming/b.csv', 200) },
      ],
    });

    expect(jobs).toEqual([
      { bucket: 'docs-bucket', key: 'incoming/a.pdf', size: 100, eventId: 'm1' },
      { bucket: 'docs-bucket', key: 'incoming/b.csv', size: 200, eventId: 'm2' },
    ]);
  });

  it('URL-decodes the object key the way S3 encodes it', () => {
    const [job] = parseJobs({
      Records: [{ messageId: 'm1', body: s3Notification('b', 'incoming/my+file%20name.pdf', 1) }],
    });
    expect(job.key).toBe('incoming/my file name.pdf');
  });

  it('skips malformed message bodies without throwing', () => {
    const jobs = parseJobs({ Records: [{ messageId: 'm1', body: 'not-json' }] });
    expect(jobs).toEqual([]);
  });
});
