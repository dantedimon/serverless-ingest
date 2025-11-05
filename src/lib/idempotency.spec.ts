import { idempotencyKey } from './idempotency';

describe('idempotencyKey', () => {
  it('is deterministic for the same bucket and key', () => {
    const a = idempotencyKey({ bucket: 'b', key: 'incoming/x.pdf' });
    const b = idempotencyKey({ bucket: 'b', key: 'incoming/x.pdf' });
    expect(a).toBe(b);
  });

  it('differs when the key differs', () => {
    const a = idempotencyKey({ bucket: 'b', key: 'incoming/x.pdf' });
    const b = idempotencyKey({ bucket: 'b', key: 'incoming/y.pdf' });
    expect(a).not.toBe(b);
  });

  it('produces a 64-character hex sha256 digest', () => {
    expect(idempotencyKey({ bucket: 'b', key: 'k' })).toMatch(/^[0-9a-f]{64}$/);
  });
});
