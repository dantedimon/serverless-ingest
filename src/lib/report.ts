export type ReportCategory = 'image' | 'document' | 'data' | 'other';

export interface DocumentInput {
  key: string;
  size: number;
  contentType?: string;
}

export interface Report {
  documentKey: string;
  fileName: string;
  extension: string;
  sizeBytes: number;
  sizeHuman: string;
  category: ReportCategory;
  generatedAt: string;
}

const CATEGORY_BY_EXT: Record<string, ReportCategory> = {
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  pdf: 'document',
  doc: 'document',
  docx: 'document',
  txt: 'document',
  md: 'document',
  csv: 'data',
  json: 'data',
  xml: 'data',
  xlsx: 'data',
};

export function humanSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

export function extensionOf(key: string): string {
  const base = key.split('/').pop() ?? key;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function categorize(ext: string): ReportCategory {
  return CATEGORY_BY_EXT[ext] ?? 'other';
}

/**
 * Pure, deterministic report generation. The `now` seam keeps it testable
 * without mocking the clock globally.
 */
export function buildReport(input: DocumentInput, now: () => Date = () => new Date()): Report {
  const fileName = input.key.split('/').pop() ?? input.key;
  const extension = extensionOf(input.key);
  return {
    documentKey: input.key,
    fileName,
    extension,
    sizeBytes: input.size,
    sizeHuman: humanSize(input.size),
    category: categorize(extension),
    generatedAt: now().toISOString(),
  };
}
