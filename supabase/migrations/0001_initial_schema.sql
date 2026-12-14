-- 0001_initial_schema.sql
-- PropAI India: Core PostgreSQL / Supabase Schema

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Enums
CREATE TYPE user_role AS ENUM ('buyer', 'seller_owner', 'seller_dealer', 'admin');
CREATE TYPE kyc_status AS ENUM ('unverified', 'pending', 'verified', 'rejected');
CREATE TYPE supported_language AS ENUM ('en', 'hi', 'or');

CREATE TYPE property_type AS ENUM ('flat', 'house', 'villa', 'plot', 'commercial');
CREATE TYPE transaction_type AS ENUM ('buy', 'rent');
CREATE TYPE listing_tier AS ENUM ('free', 'featured', 'premium');
CREATE TYPE verification_status AS ENUM ('draft', 'pending_review', 'verified', 'rejected', 'suspended');

CREATE TYPE document_type AS ENUM ('sale_deed', 'ror_patta', 'encumbrance_cert', 'rera_registration', 'owner_id', 'other');
CREATE TYPE document_review_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TYPE payment_provider AS ENUM ('razorpay', 'stripe');
CREATE TYPE payment_purpose AS ENUM (
  'contact_unlock_basic',
  'contact_unlock_premium',
  'seller_featured',
  'seller_subscription'
);
CREATE TYPE payment_status AS ENUM ('created', 'authorized', 'captured', 'failed', 'refunded');
CREATE TYPE unlock_tier AS ENUM ('basic_49', 'premium_99');

CREATE TYPE lead_status AS ENUM ('new', 'qualified', 'contacted', 'unlocked', 'site_visit', 'closed', 'lost');
CREATE TYPE consent_type AS ENUM ('privacy_policy', 'data_processing', 'whatsapp_alerts', 'whatsapp_marketing', 'ai_voice_calls');

-- 1. Profiles (1:1 with Supabase auth.users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'buyer',
  full_name TEXT NOT NULL,
  email TEXT,
  phone_e164 TEXT,
  preferred_language supported_language NOT NULL DEFAULT 'en',
  kyc_status kyc_status NOT NULL DEFAULT 'unverified',
  city TEXT,
  country_code CHAR(2) NOT NULL DEFAULT 'IN',
  is_suspended BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_profiles_role ON profiles(role);
CREATE INDEX idx_profiles_phone ON profiles(phone_e164) WHERE phone_e164 IS NOT NULL;

-- 2. Consent Records (DPDP Act & TRAI compliance)
CREATE TABLE consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  consent_type consent_type NOT NULL,
  granted BOOLEAN NOT NULL,
  source TEXT NOT NULL, -- 'web_signup', 'unlock_checkout', 'whatsapp_optin', 'dashboard'
  ip_address INET,
  user_agent TEXT,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  UNIQUE (user_id, consent_type)
);

CREATE INDEX idx_consent_user ON consent_records(user_id);

-- 3. Properties
CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  property_type property_type NOT NULL,
  transaction_type transaction_type NOT NULL DEFAULT 'buy',
  bedrooms SMALLINT CHECK (bedrooms >= 0 AND bedrooms <= 20),
  bathrooms SMALLINT CHECK (bathrooms >= 0 AND bathrooms <= 20),
  area_sqft INTEGER NOT NULL CHECK (area_sqft > 0),
  price_inr BIGINT NOT NULL CHECK (price_inr > 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  country_code CHAR(2) NOT NULL DEFAULT 'IN',
  state TEXT NOT NULL,
  city TEXT NOT NULL,
  locality TEXT NOT NULL,
  address_line TEXT NOT NULL, -- Masked in public APIs
  pincode TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  listing_tier listing_tier NOT NULL DEFAULT 'free',
  verification_status verification_status NOT NULL DEFAULT 'pending_review',
  verification_notes TEXT,
  verified_by UUID REFERENCES profiles(id),
  verified_at TIMESTAMPTZ,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  fraud_score SMALLINT NOT NULL DEFAULT 0 CHECK (fraud_score >= 0 AND fraud_score <= 100),
  fraud_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  views_count INTEGER NOT NULL DEFAULT 0,
  enquiries_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_properties_search ON properties(verification_status, is_available, country_code, city, property_type, price_inr);
CREATE INDEX idx_properties_seller ON properties(seller_id);
CREATE INDEX idx_properties_locality_trgm ON properties USING GIN (locality gin_trgm_ops);

-- 4. Property Public Media
CREATE TABLE property_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  public_url TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Private Ownership Documents (Private Bucket: property-documents)
CREATE TABLE property_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  document_type document_type NOT NULL,
  storage_path TEXT NOT NULL, -- Never exposed publicly; signed URLs generated for admin/owner only
  review_status document_review_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES profiles(id),
  review_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_property_docs_status ON property_documents(review_status);

-- 6. Admin-Configurable Pricing Catalog
CREATE TABLE pricing_configs (
  code TEXT PRIMARY KEY, -- 'buyer_unlock_basic', 'buyer_unlock_premium', 'seller_featured_30d', 'seller_pro_monthly', 'seller_pro_annual'
  display_name TEXT NOT NULL,
  purpose payment_purpose NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0), -- 4900 = ₹49.00
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  duration_days INTEGER,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default India launch pricing
INSERT INTO pricing_configs (code, display_name, purpose, amount_minor, currency, duration_days, features) VALUES
  ('buyer_unlock_basic', 'Basic Verified Seller Contact', 'contact_unlock_basic', 4900, 'INR', NULL, '["Verified seller phone number", "Direct call & WhatsApp link"]'::jsonb),
  ('buyer_unlock_premium', 'Premium Property Lead & Contact Access', 'contact_unlock_premium', 9900, 'INR', NULL, '["Verified seller phone & email", "Priority AI callback", "WhatsApp property brief"]'::jsonb),
  ('seller_featured_30d', 'Featured Listing (30 Days)', 'seller_featured', 49900, 'INR', 30, '["Top search placement", "AI matching priority", "Verified badge highlight"]'::jsonb),
  ('seller_pro_monthly', 'Seller Pro Monthly', 'seller_subscription', 149900, 'INR', 30, '["Up to 15 active listings", "Qualified buyer leads", "Analytics dashboard"]'::jsonb),
  ('seller_pro_annual', 'Seller Pro Annual', 'seller_subscription', 1499900, 'INR', 365, '["Unlimited listings", "Priority AI lead routing", "Dedicated support"]'::jsonb);

-- 7. Payments
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  provider payment_provider NOT NULL DEFAULT 'razorpay',
  provider_order_id TEXT UNIQUE NOT NULL,
  provider_payment_id TEXT UNIQUE,
  provider_signature TEXT,
  purpose payment_purpose NOT NULL,
  reference_id UUID, -- property_id or subscription_id
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  status payment_status NOT NULL DEFAULT 'created',
  verified_on_server BOOLEAN NOT NULL DEFAULT FALSE,
  refund_id TEXT,
  refund_reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_user ON payments(user_id);
CREATE INDEX idx_payments_status ON payments(status);

-- 8. Contact Unlocks (Server-gated access to seller contact)
CREATE TABLE contact_unlocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  payment_id UUID NOT NULL UNIQUE REFERENCES payments(id) ON DELETE RESTRICT,
  tier unlock_tier NOT NULL,
  acknowledgement_accepted BOOLEAN NOT NULL DEFAULT FALSE CHECK (acknowledgement_accepted = TRUE),
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (buyer_id, property_id)
);

-- 9. Seller Subscriptions
CREATE TABLE seller_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan_code TEXT NOT NULL REFERENCES pricing_configs(code),
  payment_id UUID REFERENCES payments(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'cancelled')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ends_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Leads
CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  seller_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  property_id UUID REFERENCES properties(id) ON DELETE SET NULL,
  status lead_status NOT NULL DEFAULT 'new',
  requirements JSONB NOT NULL DEFAULT '{}'::jsonb,
  match_score SMALLINT CHECK (match_score >= 0 AND match_score <= 100),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_leads_buyer ON leads(buyer_id);
CREATE INDEX idx_leads_seller ON leads(seller_id);

-- 11. Saved Properties
CREATE TABLE saved_properties (
  buyer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (buyer_id, property_id)
);

-- 12. AI Conversations & Messages
CREATE TABLE ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('web', 'whatsapp', 'voice')),
  language supported_language NOT NULL DEFAULT 'en',
  extracted_requirements JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  recommended_property_ids UUID[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. WhatsApp & Voice Call Logs
CREATE TABLE whatsapp_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  phone_e164 TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  template_name TEXT,
  language supported_language NOT NULL DEFAULT 'en',
  provider_message_id TEXT,
  status TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE voice_call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  lead_id UUID REFERENCES leads(id) ON DELETE SET NULL,
  phone_e164 TEXT NOT NULL,
  language supported_language NOT NULL DEFAULT 'en',
  provider_call_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('scheduled', 'initiated', 'completed', 'failed', 'opted_out')),
  duration_seconds INTEGER,
  summary TEXT,
  consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Immutable Audit Logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
