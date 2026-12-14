// src/lib/security/rbac.ts
import { UserProfile, UserRole } from '../types/domain';

export class AuthorizationError extends Error {
  public readonly statusCode = 403;
  constructor(message = 'Forbidden: insufficient permissions') {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export function assertActiveUser(user: UserProfile | null): asserts user is UserProfile {
  if (!user) {
    throw new AuthorizationError('Authentication required');
  }
  if (user.isSuspended || user.deletedAt) {
    throw new AuthorizationError('Account is suspended or deleted');
  }
}

export function assertRole(user: UserProfile | null, allowedRoles: UserRole[]): asserts user is UserProfile {
  assertActiveUser(user);
  if (!allowedRoles.includes(user.role)) {
    throw new AuthorizationError(`Role '${user.role}' is not authorized for this action`);
  }
}

export function assertAdmin(user: UserProfile | null): asserts user is UserProfile {
  assertRole(user, ['admin']);
}

export function assertSeller(user: UserProfile | null): asserts user is UserProfile {
  assertRole(user, ['seller_owner', 'seller_dealer', 'admin']);
}

export function assertBuyer(user: UserProfile | null): asserts user is UserProfile {
  assertRole(user, ['buyer']);
}

/**
 * Ensures a seller can only mutate their own resource, unless actor is an admin.
 */
export function assertOwnershipOrAdmin(user: UserProfile | null, ownerId: string): void {
  assertActiveUser(user);
  if (user.role !== 'admin' && user.id !== ownerId) {
    throw new AuthorizationError('You do not own this resource');
  }
}

/**
 * Prevents privilege escalation when a non-admin updates their own profile.
 */
export function sanitizeSelfProfileUpdate(
  actor: UserProfile,
  patch: Partial<UserProfile>
): Partial<UserProfile> {
  if (actor.role === 'admin') {
    return patch;
  }
  // Strip protected fields
  const {
    role: _role,
    kycStatus: _kyc,
    isSuspended: _susp,
    deletedAt: _del,
    id: _id,
    ...safeFields
  } = patch;
  return safeFields;
}
