import { buildReport, categorize, extensionOf, humanSize } from './report';

describe('humanSize', () => {
  it('formats bytes below 1 KiB as bytes', () => {
    expect(humanSize(512)).toBe('512 B');
  });

  it('formats kilobytes and megabytes', () => {
    expect(humanSize(2048)).toBe('2.0 KB');
    expect(humanSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('extensionOf', () => {
  it('extracts the lowercased extension from a key with a path', () => {
    expect(extensionOf('incoming/abc-report.PDF')).toBe('pdf');
  });

  it('returns an empty string when there is no extension', () => {
    expect(extensionOf('incoming/noext')).toBe('');
  });
});

describe('categorize', () => {
  it('maps known extensions to categories', () => {
    expect(categorize('png')).toBe('image');
    expect(categorize('csv')).toBe('data');
    expect(categorize('pdf')).toBe('document');
  });

  it('falls back to "other" for unknown extensions', () => {
    expect(categorize('xyz')).toBe('other');
  });
});

describe('buildReport', () => {
  it('produces a deterministic report from a document input', () => {
    const fixedNow = () => new Date('2026-01-01T00:00:00.000Z');
    const report = buildReport({ key: 'incoming/uuid-invoice.pdf', size: 3_145_728 }, fixedNow);

    expect(report).toEqual({
      documentKey: 'incoming/uuid-invoice.pdf',
      fileName: 'uuid-invoice.pdf',
      extension: 'pdf',
      sizeBytes: 3_145_728,
      sizeHuman: '3.0 MB',
      category: 'document',
      generatedAt: '2026-01-01T00:00:00.000Z',
    });
  });
});
