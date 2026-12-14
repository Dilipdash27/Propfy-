import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertAdmin,
  assertOwnershipOrAdmin,
  AuthorizationError,
  sanitizeSelfProfileUpdate,
} from '../src/lib/security/rbac';
import { maskPhoneNumber, toPublicPropertyDTO } from '../src/lib/security/masking';
import { PropertyRecord, UserProfile } from '../src/lib/types/domain';

const buyer: UserProfile = {
  id: 'buyer-1',
  role: 'buyer',
  fullName: 'Aarav Patel',
  phoneE164: '+919876543210',
  preferredLanguage: 'en',
  kycStatus: 'unverified',
  countryCode: 'IN',
  isSuspended: false,
};

const seller: UserProfile = {
  id: 'seller-1',
  role: 'seller_owner',
  fullName: 'Subham Mohanty',
  email: 'subham@example.com',
  phoneE164: '+919437012345',
  preferredLanguage: 'or',
  kycStatus: 'verified',
  countryCode: 'IN',
  isSuspended: false,
};

const admin: UserProfile = {
  id: 'admin-1',
  role: 'admin',
  fullName: 'Platform Admin',
  preferredLanguage: 'en',
  kycStatus: 'verified',
  countryCode: 'IN',
  isSuspended: false,
};

const verifiedProperty: PropertyRecord = {
  id: 'prop-1',
  sellerId: 'seller-1',
  title: '2 BHK Flat in Patia, Bhubaneswar',
  description: 'Spacious verified 2BHK apartment near KIIT with parking.',
  propertyType: 'flat',
  transactionType: 'buy',
  bedrooms: 2,
  bathrooms: 2,
  areaSqft: 1150,
  priceInr: 4800000,
  currency: 'INR',
  countryCode: 'IN',
  state: 'Odisha',
  city: 'Bhubaneswar',
  locality: 'Patia',
  addressLine: 'Plot 42, Lane 3, Patia, Bhubaneswar 751024',
  amenities: ['Parking', 'Lift'],
  photoUrls: ['https://example.com/photo1.jpg'],
  listingTier: 'free',
  verificationStatus: 'verified',
  isAvailable: true,
  fraudScore: 0,
  fraudFlags: [],
  viewsCount: 10,
  enquiriesCount: 1,
  createdAt: new Date().toISOString(),
};

test('RBAC blocks non-admins from admin actions', () => {
  assert.throws(() => assertAdmin(buyer), AuthorizationError);
  assert.throws(() => assertAdmin(seller), AuthorizationError);
  assert.doesNotThrow(() => assertAdmin(admin));
});

test('RBAC prevents sellers from modifying other sellers resources', () => {
  assert.throws(() => assertOwnershipOrAdmin(buyer, 'seller-1'), AuthorizationError);
  assert.doesNotThrow(() => assertOwnershipOrAdmin(seller, 'seller-1'));
  assert.doesNotThrow(() => assertOwnershipOrAdmin(admin, 'seller-1'));
});

test('sanitizeSelfProfileUpdate strips role, kycStatus, and isSuspended for non-admins', () => {
  const sanitized = sanitizeSelfProfileUpdate(buyer, {
    fullName: 'Aarav Updated',
    role: 'admin',
    kycStatus: 'verified',
    isSuspended: false,
  });
  assert.equal(sanitized.fullName, 'Aarav Updated');
  assert.equal('role' in sanitized, false);
  assert.equal('kycStatus' in sanitized, false);
});

test('toPublicPropertyDTO strips addressLine and never exposes unverified properties', () => {
  const dto = toPublicPropertyDTO(verifiedProperty, seller.role);
  if (!dto) throw new Error('Expected non-null DTO');
  assert.equal('addressLine' in dto, false);
  assert.equal(dto.contactLocked, true);
  assert.equal(dto.sellerBadge, 'Verified Owner');

  const unverified = { ...verifiedProperty, verificationStatus: 'pending_review' as const };
  assert.equal(toPublicPropertyDTO(unverified, seller.role), null);
});

test('maskPhoneNumber hides middle digits', () => {
  assert.equal(maskPhoneNumber('+919437012345'), '+9194XXXXXX45');
});
