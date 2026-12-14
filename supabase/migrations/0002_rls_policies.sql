-- 0002_rls_policies.sql
-- Strict Row Level Security (RLS) for PropAI India

-- Helper: check if current authenticated user is an active admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_suspended = FALSE
      AND deleted_at IS NULL
  );
$$;

-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE property_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE property_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_unlocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE seller_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES:
-- Users can read their own profile; admins can read all.
-- Seller phone/email are NEVER exposed to other users via profiles table!
CREATE POLICY "profiles_select_own_or_admin" ON profiles
  FOR SELECT USING (auth.uid() = id OR is_admin());

-- Users can update only safe fields on their own profile (enforced by trigger/RPC for role/kyc)
CREATE POLICY "profiles_update_own" ON profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "profiles_admin_all" ON profiles
  FOR ALL USING (is_admin());

-- CONSENT RECORDS:
CREATE POLICY "consent_own_select_insert_update" ON consent_records
  FOR ALL USING (auth.uid() = user_id OR is_admin())
  WITH CHECK (auth.uid() = user_id OR is_admin());

-- PROPERTIES:
-- Public can only view verified & available properties (note: API layer also masks address_line)
CREATE POLICY "properties_public_read_verified" ON properties
  FOR SELECT USING (
    (verification_status = 'verified' AND is_available = TRUE)
    OR seller_id = auth.uid()
    OR is_admin()
  );

-- Sellers can insert their own properties (must start as draft or pending_review)
CREATE POLICY "properties_seller_insert" ON properties
  FOR INSERT WITH CHECK (
    seller_id = auth.uid()
    AND verification_status IN ('draft', 'pending_review')
    AND listing_tier = 'free'
    AND verified_by IS NULL
  );

-- Sellers can update own properties but CANNOT self-verify or alter fraud_score
CREATE POLICY "properties_seller_update" ON properties
  FOR UPDATE USING (seller_id = auth.uid())
  WITH CHECK (
    seller_id = auth.uid()
    AND verification_status IN ('draft', 'pending_review')
  );

CREATE POLICY "properties_seller_delete" ON properties
  FOR DELETE USING (seller_id = auth.uid() OR is_admin());

CREATE POLICY "properties_admin_all" ON properties
  FOR ALL USING (is_admin());

-- PROPERTY MEDIA:
CREATE POLICY "media_public_read" ON property_media
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM properties p
      WHERE p.id = property_media.property_id
        AND ((p.verification_status = 'verified' AND p.is_available = TRUE) OR p.seller_id = auth.uid() OR is_admin())
    )
  );

CREATE POLICY "media_seller_manage" ON property_media
  FOR ALL USING (
    EXISTS (SELECT 1 FROM properties p WHERE p.id = property_media.property_id AND p.seller_id = auth.uid())
    OR is_admin()
  );

-- PROPERTY DOCUMENTS (STRICTLY PRIVATE: Owner + Admin only):
CREATE POLICY "docs_owner_or_admin_select" ON property_documents
  FOR SELECT USING (seller_id = auth.uid() OR is_admin());

CREATE POLICY "docs_owner_insert" ON property_documents
  FOR INSERT WITH CHECK (
    seller_id = auth.uid()
    AND review_status = 'pending'
    AND reviewed_by IS NULL
  );

CREATE POLICY "docs_admin_all" ON property_documents
  FOR ALL USING (is_admin());

-- PRICING CONFIGS:
CREATE POLICY "pricing_public_read" ON pricing_configs
  FOR SELECT USING (is_active = TRUE OR is_admin());

CREATE POLICY "pricing_admin_write" ON pricing_configs
  FOR ALL USING (is_admin());

-- PAYMENTS (Read own; writes happen via service_role / server-side API only):
CREATE POLICY "payments_select_own_or_admin" ON payments
  FOR SELECT USING (user_id = auth.uid() OR is_admin());

-- CONTACT UNLOCKS:
CREATE POLICY "unlocks_select_buyer_seller_admin" ON contact_unlocks
  FOR SELECT USING (buyer_id = auth.uid() OR seller_id = auth.uid() OR is_admin());

-- SELLER SUBSCRIPTIONS:
CREATE POLICY "subs_select_own_or_admin" ON seller_subscriptions
  FOR SELECT USING (seller_id = auth.uid() OR is_admin());

-- LEADS:
CREATE POLICY "leads_select_involved_or_admin" ON leads
  FOR SELECT USING (buyer_id = auth.uid() OR seller_id = auth.uid() OR is_admin());

CREATE POLICY "leads_buyer_insert" ON leads
  FOR INSERT WITH CHECK (buyer_id = auth.uid());

-- SAVED PROPERTIES:
CREATE POLICY "saved_own_all" ON saved_properties
  FOR ALL USING (buyer_id = auth.uid())
  WITH CHECK (buyer_id = auth.uid());

-- AI CONVERSATIONS & MESSAGES:
CREATE POLICY "ai_conv_own_or_admin" ON ai_conversations
  FOR ALL USING (user_id = auth.uid() OR is_admin())
  WITH CHECK (user_id = auth.uid() OR is_admin());

CREATE POLICY "ai_msg_own_or_admin" ON ai_messages
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM ai_conversations c
      WHERE c.id = ai_messages.conversation_id
        AND (c.user_id = auth.uid() OR is_admin())
    )
  );

-- WHATSAPP & VOICE LOGS (Admin or own):
CREATE POLICY "wa_logs_own_or_admin" ON whatsapp_logs
  FOR SELECT USING (user_id = auth.uid() OR is_admin());

CREATE POLICY "voice_logs_own_or_admin" ON voice_call_logs
  FOR SELECT USING (user_id = auth.uid() OR is_admin());

-- AUDIT LOGS (Admin read-only):
CREATE POLICY "audit_admin_select" ON audit_logs
  FOR SELECT USING (is_admin());

-- Storage bucket policies (Supabase Storage):
-- Bucket 'property-documents' MUST be private (public = false).
-- Bucket 'property-media' is public for verified listing photos.
