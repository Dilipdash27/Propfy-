# Production Deployment Guide

## 1. Supabase Setup (Database, Auth, Private Storage)

1. Create a Supabase project (Mumbai `ap-south-1` region recommended for India launch).
2. Run the SQL migrations in order via Supabase CLI (`supabase db push`) or the SQL Editor:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
   - `supabase/migrations/0003_functions_and_triggers.sql`
3. Create Storage buckets:
   - `property-media`: **Public** bucket for listing photos.
   - `property-documents`: **Private** bucket (`public = false`) for ownership deeds and KYC IDs.
4. Enable Phone/OTP, Email, and Social OAuth providers in **Supabase Auth**.
5. Promote your initial admin user in SQL:
   ```sql
   UPDATE profiles SET role = 'admin', kyc_status = 'verified' WHERE email = 'admin@yourdomain.com';
   ```

## 2. Razorpay Setup (India Payments)

1. Create a Razorpay account and enable Live/Test API keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`).
2. Configure a Webhook pointing to `https://yourdomain.com/api/payments/webhook` for `payment.captured` and `refund.processed` events, and set `RAZORPAY_WEBHOOK_SECRET`.

## 3. OpenAI, WhatsApp & AI Voice Setup

1. Set `OPENAI_API_KEY` and `OPENAI_MODEL=gpt-4o-mini` (or `gpt-4o`).
2. In Meta Business Manager, configure WhatsApp Business Cloud API templates (`property_match_alert`, `seller_lead_notification`, `buyer_followup`) in `en_US`, `hi`, and `or`, and point the webhook to `/api/webhooks/whatsapp`.
3. Configure your telephony/AI voice provider (`VOICE_PROVIDER_API_KEY`, `VOICE_CALLER_ID_IN`) with India DLT/TRAI compliance.

## 4. Vercel Deployment

1. Import the repository into Vercel.
2. Add all environment variables from `.env.example` in Vercel Project Settings (never expose `SUPABASE_SERVICE_ROLE_KEY` or `RAZORPAY_KEY_SECRET` to `NEXT_PUBLIC_*`).
3. Deploy:
   ```bash
   vercel --prod
   ```
