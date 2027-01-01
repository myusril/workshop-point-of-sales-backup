export function makeIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID().slice(0, 64);
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export interface IdempotencyController {
  keyFor: (payload: unknown) => string;
  reset: () => void;
}

export function createIdempotencyController(): IdempotencyController {
  let key: string | null = null;
  let signature: string | null = null;
  return {
    keyFor(payload: unknown) {
      const nextSignature = JSON.stringify(payload);
      if (!key || signature !== nextSignature) {
        key = makeIdempotencyKey();
        signature = nextSignature;
      }
      return key;
    },
    reset() {
      key = null;
      signature = null;
    },
  };
}
