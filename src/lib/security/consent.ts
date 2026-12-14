// src/lib/security/consent.ts
import { ConsentRecord, ConsentType } from '../types/domain';

export class ConsentRequiredError extends Error {
  public readonly statusCode = 403;
  constructor(consentType: ConsentType) {
    super(`Explicit user consent '${consentType}' is required before this communication.`);
    this.name = 'ConsentRequiredError';
  }
}

export function hasActiveConsent(
  records: ConsentRecord[],
  userId: string,
  consentType: ConsentType
): boolean {
  const record = records.find((r) => r.userId === userId && r.consentType === consentType);
  return Boolean(record && record.granted && !record.revokedAt);
}

export function assertConsent(
  records: ConsentRecord[],
  userId: string,
  consentType: ConsentType
): void {
  if (!hasActiveConsent(records, userId, consentType)) {
    throw new ConsentRequiredError(consentType);
  }
}
