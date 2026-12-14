-- 0003_functions_and_triggers.sql
-- Atomic database transactions & anti-tampering triggers

-- 1. Automatic updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_properties_updated_at BEFORE UPDATE ON properties FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_leads_updated_at BEFORE UPDATE ON leads FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_ai_conv_updated_at BEFORE UPDATE ON ai_conversations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Prevent non-admins from escalating role, kyc_status, or is_suspended
CREATE OR REPLACE FUNCTION prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() AND current_setting('role', true) <> 'service_role' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Unauthorized: cannot modify role';
    END IF;
    IF NEW.kyc_status IS DISTINCT FROM OLD.kyc_status THEN
      RAISE EXCEPTION 'Unauthorized: cannot modify kyc_status';
    END IF;
    IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
      RAISE EXCEPTION 'Unauthorized: cannot modify is_suspended';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_guard
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION prevent_profile_privilege_escalation();

-- 3. Atomic Contact Unlock RPC (called by server-side API after Razorpay HMAC verification)
CREATE OR REPLACE FUNCTION unlock_seller_contact_atomic(
  p_payment_id UUID,
  p_provider_payment_id TEXT,
  p_provider_signature TEXT,
  p_buyer_id UUID,
  p_property_id UUID,
  p_tier unlock_tier,
  p_acknowledgement BOOLEAN
)
RETURNS TABLE (
  unlock_id UUID,
  seller_id UUID,
  seller_name TEXT,
  seller_phone TEXT,
  seller_email TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment payments%ROWTYPE;
  v_property properties%ROWTYPE;
  v_seller profiles%ROWTYPE;
  v_unlock_id UUID;
BEGIN
  IF p_acknowledgement IS NOT TRUE THEN
    RAISE EXCEPTION 'Buyer must accept non-guarantee disclosure before unlocking contact';
  END IF;

  -- Lock payment row
  SELECT * INTO v_payment FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found';
  END IF;

  IF v_payment.user_id <> p_buyer_id THEN
    RAISE EXCEPTION 'Payment does not belong to buyer';
  END IF;

  -- Verify property is verified & available
  SELECT * INTO v_property FROM properties WHERE id = p_property_id;
  IF NOT FOUND OR v_property.verification_status <> 'verified' OR v_property.is_available IS NOT TRUE THEN
    RAISE EXCEPTION 'Property is not verified or unavailable';
  END IF;

  -- Idempotency: if already captured & unlocked, return existing unlock
  SELECT id INTO v_unlock_id
  FROM contact_unlocks
  WHERE buyer_id = p_buyer_id AND property_id = p_property_id;

  IF v_unlock_id IS NULL THEN
    UPDATE payments
    SET status = 'captured',
        provider_payment_id = COALESCE(p_provider_payment_id, provider_payment_id),
        provider_signature = COALESCE(p_provider_signature, provider_signature),
        verified_on_server = TRUE
    WHERE id = p_payment_id;

    INSERT INTO contact_unlocks (
      buyer_id, property_id, seller_id, payment_id, tier, acknowledgement_accepted
    ) VALUES (
      p_buyer_id, p_property_id, v_property.seller_id, p_payment_id, p_tier, TRUE
    )
    RETURNING id INTO v_unlock_id;

    -- Increment property enquiries_count and update or create lead
    UPDATE properties SET enquiries_count = enquiries_count + 1 WHERE id = p_property_id;

    INSERT INTO leads (buyer_id, seller_id, property_id, status, notes)
    VALUES (p_buyer_id, v_property.seller_id, p_property_id, 'unlocked', 'Buyer unlocked seller contact')
    ON CONFLICT DO NOTHING;

    INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      p_buyer_id,
      'contact_unlocked',
      'property',
      p_property_id,
      jsonb_build_object('tier', p_tier, 'payment_id', p_payment_id)
    );
  END IF;

  SELECT * INTO v_seller FROM profiles WHERE id = v_property.seller_id;

  RETURN QUERY SELECT
    v_unlock_id,
    v_seller.id,
    v_seller.full_name,
    v_seller.phone_e164,
    CASE WHEN p_tier = 'premium_99' THEN v_seller.email ELSE NULL END;
END;
$$;
