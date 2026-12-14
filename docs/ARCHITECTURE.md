# Architecture & System Design: PropAI India

**AI-Powered Real Estate Marketplace & Lead Generation Agent**

---

## 1. System Overview

PropAI India is an AI-first real estate marketplace launching in India (with multi-currency, multi-country extensibility). Rather than acting as a passive classifieds board, it combines:
- **Verified Marketplace**: Listings from individual owners and dealers, gated by private ownership document review and admin approval.
- **AI Real Estate Agent**: Multilingual conversational assistant (English, Hindi, Odia) that captures requirements, queries *only* verified active listings, explains match rationale, and never hallucinates property or seller details.
- **Monetised Contact Unlock & Lead Engine**: Buyers pay ₹49 (Basic Verified Contact) or ₹99 (Premium Lead/Contact Access) via Razorpay (server-verified) to unlock masked seller contact details. Sellers can use free basic listings or paid featured/subscription plans.
- **Consent-Gated Omnichannel Automation**: WhatsApp Business Cloud API and AI Voice Calling for property alerts, qualification, and follow-ups—strictly gated by explicit user consent and opt-out controls.

---

## 2. Database Schema Design (PostgreSQL / Supabase)

Full SQL migrations are in `supabase/migrations/`:
- `0001_initial_schema.sql`: Core tables, enums, constraints, and indexes.
- `0002_rls_policies.sql`: Row-Level Security policies enforcing least-privilege access.
- `0003_functions_and_triggers.sql`: Atomic contact-unlock RPC, view/enquiry counters, audit triggers, and updated_at triggers.

### Core Entities & Relationships

1. **`profiles`** (1:1 with `auth.users`):
   - `id` (UUID PK), `role` (`buyer` | `seller_owner` | `seller_dealer` | `admin`), `full_name`, `email`, `phone_e164` (private—never exposed in public listing queries), `preferred_language` (`en` | `hi` | `or`), `kyc_status`, `is_suspended`, `deleted_at`.
2. **`consent_records`**:
   - Tracks explicit opt-in/opt-out for `whatsapp_marketing`, `whatsapp_alerts`, `ai_voice_calls`, `privacy_policy`, `data_processing` with `granted`, `granted_at`, `revoked_at`, `source`, and `ip_address`.
3. **`properties`**:
   - `id`, `seller_id` (FK -> `profiles`), `title`, `description`, `property_type` (`flat` | `house` | `villa` | `plot` | `commercial`), `transaction_type` (`buy` | `rent`), `bedrooms`, `bathrooms`, `area_sqft`, `price_inr` (bigint, exact rupees), `currency` (default `'INR'`), `country_code` (default `'IN'`), `state`, `city`, `locality`, `address_line` (masked until unlock/approval), `latitude`, `longitude`, `listing_tier` (`free` | `featured` | `premium`), `verification_status` (`draft` | `pending_review` | `verified` | `rejected` | `suspended`), `is_available`, `fraud_score`, `fraud_flags` (JSONB), `views_count`, `enquiries_count`.
4. **`property_media`** & **`property_documents`**:
   - `property_media`: Publicly viewable property photos (stored in public/signed media bucket).
   - `property_documents`: Private ownership/identity documents (`sale_deed`, `ror_patta`, `encumbrance_cert`, `rera_registration`, `owner_id`) stored in a **private** Supabase Storage bucket (`property-documents`), accessible *only* to the uploading seller and `admin` roles via short-lived signed URLs.
5. **`pricing_configs`**:
   - Admin-configurable pricing catalog (`buyer_unlock_basic` ₹49, `buyer_unlock_premium` ₹99, `seller_featured_30d`, `seller_pro_monthly`, `seller_pro_annual`) with `amount_minor` (paise/cents), `currency`, `is_active`, and `features` (JSONB).
6. **`payments`**:
   - `id`, `user_id`, `provider` (`razorpay` | `stripe`), `provider_order_id`, `provider_payment_id`, `provider_signature`, `purpose` (`contact_unlock_basic` | `contact_unlock_premium` | `seller_featured` | `seller_subscription`), `reference_id` (property_id or plan_id), `amount_minor`, `currency`, `status` (`created` | `authorized` | `captured` | `failed` | `refunded`), `verified_on_server` (boolean), `refund_id`, `refund_reason`.
7. **`contact_unlocks`**:
   - `id`, `buyer_id`, `property_id`, `seller_id`, `payment_id` (FK -> `payments`, UNIQUE), `tier` (`basic_49` | `premium_99`), `unlocked_at`, `acknowledgement_accepted` (confirms buyer accepted non-guarantee terms).
   - Unique constraint on `(buyer_id, property_id)` to prevent duplicate charges for the same property.
8. **`seller_subscriptions`**:
   - `id`, `seller_id`, `plan_code`, `payment_id`, `status` (`active` | `expired` | `cancelled`), `starts_at`, `ends_at`.
9. **`leads`**, **`ai_conversations`**, **`ai_messages`**, **`voice_call_logs`**, **`whatsapp_logs`**:
   - Full CRM & omnichannel audit trail with lead status (`new` -> `qualified` -> `contacted` -> `unlocked` -> `site_visit` -> `closed` | `lost`).
10. **`saved_properties`** & **`audit_logs`**:
    - Buyer favourites and immutable admin/security audit trail.

---

## 3. User Roles & Permissions (RBAC)

| Capability | Guest | Buyer | Seller (Owner / Dealer) | Admin |
|---|---|---|---|---|
| Search `verified` & `available` properties (masked seller phone) | Yes | Yes | Yes | Yes |
| View seller phone / email / exact address | **No** | **Only if `contact_unlocks` exists** | Own listings only | Yes |
| Chat with AI Real Estate Agent | Limited (session) | Yes (persisted) | Yes | Yes |
| Save favourites / request AI callback | No | Yes | No | Yes |
| Pay ₹49 / ₹99 to unlock contact | No | Yes | No | No |
| Submit / edit / delete own property | No | No | Yes (status resets on critical edit) | Yes |
| Upload ownership documents (private bucket) | No | No | Own properties only | Yes |
| Approve / reject / suspend listings & KYC | **No** | **No** | **No** | **Yes** |
| Modify `pricing_configs` or process refunds | **No** | **No** | **No** | **Yes** |
| View AI conversation & call logs | Own only | Own only | Lead summaries only | Yes (with privacy controls) |

**Critical Security Rule**: Users can *never* update `role`, `verification_status`, `kyc_status`, `verified_on_server`, or `seller_subscriptions.status` from client requests. Those columns are protected by PostgreSQL RLS policies and `SECURITY DEFINER` server functions.

---

## 4. Buyer-to-Seller Lead Workflow

1. **Discovery & Requirement Capture**:
   - Buyer searches via filters or chats with the AI Agent in English, Hindi, or Odia (e.g., *"I want to buy a two-bedroom flat in Bhubaneswar within ₹50 lakh"*).
   - AI Agent extracts structured criteria (`transaction_type: buy`, `property_type: flat`, `bedrooms: 2`, `city: Bhubaneswar`, `max_price_inr: 5000000`) and asks clarifying questions (timeline, preferred localities) if needed.
2. **Verified-Only Matching**:
   - Backend queries `properties` where `verification_status = 'verified'`, `is_available = true`, and `fraud_score < 70`.
   - Incomplete or suspicious listings are flagged internally and never presented as verified.
   - AI explains *why* each returned listing matches using only database-verified fields.
3. **Consent-Gated Omnichannel Follow-Up**:
   - If the buyer has granted `whatsapp_alerts` or `ai_voice_calls` consent, the system sends matching property cards via WhatsApp or schedules an AI Voice qualification/follow-up call in the buyer's preferred language.
   - Every message includes a one-click opt-out (`STOP` on WhatsApp / opt-out link).
4. **Contact Unlock & Seller Notification**:
   - Buyer clicks "Unlock Seller Contact" (₹49 Basic or ₹99 Premium), reads and accepts the mandatory **Non-Guarantee Disclosure**, and completes payment.
   - Server verifies Razorpay signature + records `contact_unlocks` atomically.
   - Buyer immediately sees verified seller phone/name; Seller receives a qualified lead notification (subject to seller notification preferences).

---

## 5. Payment & Contact-Unlock Workflow

```
Buyer                    Next.js API                  Razorpay                PostgreSQL (RLS + RPC)
  |                           |                           |                           |
  |-- POST /payments/create-order (propertyId, tier, ack) |                           |
  |                           |-- Fetch price from pricing_configs ------------------>|
  |                           |-- Create Razorpay Order ->|                           |
  |                           |<-- order_id --------------|                           |
  |                           |-- Insert payment (status='created') ----------------->|
  |<-- { orderId, amount } ---|                           |                           |
  |                           |                           |                           |
  |-- Checkout UI ----------->|-------------------------->|                           |
  |<-- { paymentId, sig } ----|<--------------------------|                           |
  |                           |                           |                           |
  |-- POST /payments/verify ->|                           |                           |
  |                           |-- Verify HMAC-SHA256(orderId|paymentId, secret)       |
  |                           |-- Call RPC unlock_seller_contact_atomic() ----------->|
  |                           |                           |   [BEGIN TX]              |
  |                           |                           |   1. Lock payment row     |
  |                           |                           |   2. Mark verified/captured|
  |                           |                           |   3. Insert contact_unlock|
  |                           |                           |   4. Update lead='unlocked'|
  |                           |                           |   [COMMIT]                |
  |<-- { unlocked: true, sellerContact } -----------------|                           |
```

**Idempotency & Webhook Safety**:
- Razorpay webhook (`POST /api/payments/webhook`) also verifies `x-razorpay-signature` using `RAZORPAY_WEBHOOK_SECRET` and runs the same idempotent atomic unlock if the client closed the browser before `/verify` completed.
- Duplicate unlock attempts for the same `(buyer_id, property_id)` are blocked before creating a new order.

---

## 6. Security, Privacy & Compliance Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **PII / Seller Phone Leakage** | Public property DTOs strip `phone_e164`, `email`, and exact `address_line`. Contact details are returned *only* via `/api/unlocks` after verifying a row in `contact_unlocks`. |
| **Client-Side Payment Spoofing** | Prices are never trusted from the client; `/create-order` reads `pricing_configs`. `/verify` validates HMAC-SHA256 with `RAZORPAY_KEY_SECRET` on the server. |
| **Privilege Escalation (Self-Verification)** | RLS `WITH CHECK` prevents non-admins from setting `verification_status = 'verified'` or editing `role`. |
| **Private Document Exposure** | Ownership deeds & IDs live in private bucket `property-documents` with no public URL; admins/owners access via short-lived signed URLs (60s–300s). |
| **AI Hallucination of Listings/Verification** | AI Agent uses strict tool-calling against live DB results, post-validates that every cited `property_id` exists in the tool output, and enforces a system prompt forbidding fabricated details. |
| **DPDP Act 2023 & TRAI Compliance** | Explicit purpose-specific consent (`consent_records`), privacy notice, one-click opt-out, and `/api/privacy/delete-account` anonymization/deletion workflow. |
| **Consumer Protection / Misleading Claims** | Mandatory checkout disclosure: *"Payment unlocks verified seller contact details only and does not guarantee property ownership, legal title, availability, or transaction completion."* |
