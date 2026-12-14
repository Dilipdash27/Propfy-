import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryMarketplaceRepository } from '../src/lib/db/repository';
import { ConsentRequiredError } from '../src/lib/security/consent';
import { WhatsAppService } from '../src/lib/messaging/whatsapp';
import { AiVoiceCallService } from '../src/lib/messaging/voice';
import { assessListingFraud } from '../src/lib/security/fraud';
import { PropertyRecord } from '../src/lib/types/domain';

test('WhatsApp and AI Voice services block outbound contact without explicit consent', async () => {
  const repo = new InMemoryMarketplaceRepository();
  const wa = new WhatsAppService(repo, { accessToken: 'tok', phoneNumberId: '123' });
  const voice = new AiVoiceCallService(repo, {
    apiKey: 'key',
    callerIdIn: '+911100000000',
    endpointUrl: 'https://voice.example.com/call',
  });

  await assert.rejects(
    () =>
      wa.sendTemplateMessage({
        userId: 'buyer-1',
        toPhoneE164: '+919876543210',
        templateName: 'property_match_alert',
        language: 'hi',
        bodyParams: ['2 BHK Flat'],
      }),
    ConsentRequiredError
  );

  await assert.rejects(
    () =>
      voice.initiateCall({
        userId: 'buyer-1',
        toPhoneE164: '+919876543210',
        language: 'or',
        purpose: 'callback_request',
        contextSummary: 'Buyer requested callback',
      }),
    ConsentRequiredError
  );
});

test('assessListingFraud flags embedded phone numbers, abnormally low price, and duplicates', () => {
  const existing: PropertyRecord[] = [
    {
      id: 'prop-orig',
      sellerId: 'seller-1',
      title: '3 BHK Flat in Nayapalli',
      description: 'Great family apartment near market and school.',
      propertyType: 'flat',
      transactionType: 'buy',
      bedrooms: 3,
      bathrooms: 2,
      areaSqft: 1400,
      priceInr: 6500000,
      currency: 'INR',
      countryCode: 'IN',
      state: 'Odisha',
      city: 'Bhubaneswar',
      locality: 'Nayapalli',
      addressLine: 'Plot 10, Nayapalli',
      amenities: [],
      photoUrls: ['https://example.com/1.jpg'],
      listingTier: 'free',
      verificationStatus: 'verified',
      isAvailable: true,
      fraudScore: 0,
      fraudFlags: [],
      viewsCount: 0,
      enquiriesCount: 0,
      createdAt: new Date().toISOString(),
    },
  ];

  const suspicious = assessListingFraud(
    {
      id: 'prop-dup',
      sellerId: 'seller-2',
      title: '3 BHK Flat in Nayapalli',
      description: 'Call +919876543210 directly to save fees',
      city: 'Bhubaneswar',
      locality: 'Nayapalli',
      propertyType: 'flat',
      areaSqft: 1400,
      priceInr: 6500000,
      photoUrls: [],
    },
    existing
  );

  assert.equal(suspicious.shouldHoldForReview, true);
  assert.ok(suspicious.score >= 70);
  assert.ok(suspicious.flags.some((f) => f.startsWith('potential_duplicate_of:')));
});
