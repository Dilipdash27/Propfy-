// Minimal ambient declarations for offline TypeScript compilation without @types/node
declare class Buffer {
  static from(input: string, encoding?: string): Buffer;
  readonly length: number;
  toString(encoding?: string): string;
}

declare module 'crypto' {
  export function randomUUID(): string;
  export function createHmac(
    algorithm: string,
    key: string
  ): {
    update(data: string): { digest(encoding: string): string };
  };
  export function timingSafeEqual(a: Buffer, b: Buffer): boolean;
}

declare module 'node:test' {
  export default function test(name: string, fn: () => void | Promise<void>): void;
}

declare module 'node:assert/strict' {
  const assert: {
    equal(actual: unknown, expected: unknown, message?: string): void;
    ok(value: unknown, message?: string): asserts value;
    match(value: string, regexp: RegExp, message?: string): void;
    throws(fn: () => unknown, error?: unknown): void;
    doesNotThrow(fn: () => unknown): void;
    rejects(fn: () => Promise<unknown>, error?: unknown): Promise<void>;
  };
  export default assert;
}
