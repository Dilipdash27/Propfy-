import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryMarketplaceRepository } from '../src/lib/db/repository';
import { RealEstateAiAgent } from '../src/lib/ai/real-estate-agent';
import { parseBuyerRequirements } from '../src/lib/ai/matcher';

test('parseBuyerRequirements parses Bhubaneswar 2-bedroom flat within ₹50 lakh', () => {
  const req = parseBuyerRequirements(
    'I want to buy a two-bedroom flat in Bhubaneswar within ₹50 lakh.'
  );
  assert.equal(req.transactionType, 'buy');
  assert.equal(req.propertyType, 'flat');
  assert.equal(req.bedrooms, 2);
  assert.equal(req.city, 'Bhubaneswar');
  assert.equal(req.maxPriceInr, 5000000);
});

test('RealEstateAiAgent recommends ONLY verified properties and never exposes seller phone or unverified listings', async () => {
  const repo = new InMemoryMarketplaceRepository();
  repo.profiles.set('buyer-1', {
    id: 'buyer-1',
    role: 'buyer',
    fullName: 'Ananya Das',
    preferredLanguage: 'en',
    kycStatus: 'unverified',
    countryCode: 'IN',
    isSuspended: false,
  });
  repo.profiles.set('seller-1', {
    id: 'seller-1',
    role: 'seller_owner',
    fullName: 'Bikash Panda',
    phoneE164: '+919999988888',
    preferredLanguage: 'or',
    kycStatus: 'verified',
    countryCode: 'IN',
    isSuspended: false,
  });

  // Verified matching property
  repo.properties.set('prop-verified', {
    id: 'prop-verified',
    sellerId: 'seller-1',
    title: '2 BHK Verified Flat in Khandagiri',
    description: 'Ready to move 2 BHK apartment in Khandagiri, Bhubaneswar.',
    propertyType: 'flat',
    transactionType: 'buy',
    bedrooms: 2,
    bathrooms: 2,
    areaSqft: 1050,
    priceInr: 4600000,
    currency: 'INR',
    countryCode: 'IN',
    state: 'Odisha',
    city: 'Bhubaneswar',
    locality: 'Khandagiri',
    addressLine: 'Secret Address 123',
    amenities: ['Parking'],
    photoUrls: ['https://example.com/a.jpg'],
    listingTier: 'free',
    verificationStatus: 'verified',
    isAvailable: true,
    fraudScore: 0,
    fraudFlags: [],
    viewsCount: 5,
    enquiriesCount: 0,
    createdAt: new Date().toISOString(),
  });

  // Unverified listing (must NEVER be recommended)
  repo.properties.set('prop-unverified', {
    id: 'prop-unverified',
    sellerId: 'seller-1',
    title: 'Suspicious Cheap 2 BHK in Patia',
    description: 'Unverified listing',
    propertyType: 'flat',
    transactionType: 'buy',
    bedrooms: 2,
    bathrooms: 2,
    areaSqft: 1200,
    priceInr: 2500000,
    currency: 'INR',
    countryCode: 'IN',
    state: 'Odisha',
    city: 'Bhubaneswar',
    locality: 'Patia',
    addressLine: 'Secret Address 456',
    amenities: [],
    photoUrls: [],
    listingTier: 'free',
    verificationStatus: 'pending_review',
    isAvailable: true,
    fraudScore: 10,
    fraudFlags: [],
    viewsCount: 0,
    enquiriesCount: 0,
    createdAt: new Date().toISOString(),
  });

  const agent = new RealEstateAiAgent(repo);
  const response = await agent.handleMessage({
    userId: 'buyer-1',
    message: 'I want to buy a two-bedroom flat in Bhubaneswar within ₹50 lakh.',
  });

  assert.equal(response.recommendedProperties.length, 1);
  assert.equal(response.recommendedProperties[0].property.id, 'prop-verified');
  assert.equal('addressLine' in response.recommendedProperties[0].property, false);
  assert.equal(response.reply.includes('+919999988888'), false);
  assert.equal(response.leadCreated, true);
});
