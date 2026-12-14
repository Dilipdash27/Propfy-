# PropAI India — AI-Powered Real Estate Marketplace & Lead Generation Agent

An AI-first real estate marketplace built with **Next.js (App Router), TypeScript, Tailwind CSS, Supabase (PostgreSQL + RLS + Private Storage), OpenAI, Razorpay, WhatsApp Business Cloud API, and AI Voice Calling**.

## Key Capabilities

- **Verified Marketplace & PII Protection**: Seller phone numbers, emails, exact addresses, and ownership documents are never exposed publicly. Public APIs return masked DTOs (`PublicPropertyDTO`) for verified, available listings only.
- **Multilingual AI Real Estate Agent (EN / HI / OR)**: Understands natural language requirements (e.g., *"I want to buy a two-bedroom flat in Bhubaneswar within ₹50 lakh"*), queries only verified listings, explains match reasons, and never invents property details or verification status.
- **Server-Verified Monetisation (₹49 / ₹99 Contact Unlock & Seller Plans)**: Uses Razorpay HMAC-SHA256 signature verification, webhook reconciliation, and an atomic PostgreSQL RPC (`unlock_seller_contact_atomic`) with mandatory buyer non-guarantee acknowledgement.
- **Consent-Gated Omnichannel Automation**: WhatsApp alerts and AI voice calls strictly verify `consent_records` before outbound contact and support `STOP` opt-outs.
- **Admin Governance & Fraud Detection**: Listing/document review queue, automated duplicate/contact-bypass fraud scoring, configurable pricing catalog, payment refunds, and immutable audit logs.

## Quick Start

1. Copy environment variables:
   ```bash
   cp .env.example .env.local
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run core business-logic & security tests:
   ```bash
   npm run test:core
   ```
4. Start development server:
   ```bash
   npm run dev
   ```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full database schema, RBAC matrix, workflows, and security/privacy risk analysis, and [DEPLOYMENT.md](DEPLOYMENT.md) for production deployment steps.
