'use client';
import { useEffect, useState } from 'react';

interface PricingItem {
  code: string;
  display_name: string;
  amount_minor: number;
  currency: string;
  is_active: boolean;
}

export default function AdminDashboardPage() {
  const [pricing, setPricing] = useState<PricingItem[]>([]);

  useEffect(() => {
    fetch('/api/admin/pricing')
      .then((r) => r.json())
      .then((d) => setPricing(d.pricing ?? []))
      .catch(() => setPricing([]));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Admin Governance & Analytics</h1>
        <span className="rounded bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
          Restricted: Authorised Admins Only
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-slate-900">Listing & Document Review Queue</h2>
          <p className="mt-2 text-xs text-slate-500">
            Approve, reject, or suspend listings after reviewing private ownership documents and
            fraud scores.
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-slate-900">Payments, Unlocks & Refunds</h2>
          <p className="mt-2 text-xs text-slate-500">
            Monitor Razorpay server-verified transactions, contact unlocks, and issue refunds.
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-slate-900">AI Conversations & Call Audits</h2>
          <p className="mt-2 text-xs text-slate-500">
            Review AI chat transcripts, WhatsApp delivery logs, and voice call summaries with
            privacy controls.
          </p>
        </div>
      </div>

      <div className="rounded-xl border bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Configurable Pricing Catalog</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs text-slate-500">
                <th className="py-2">Code</th>
                <th className="py-2">Plan Name</th>
                <th className="py-2">Amount</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {pricing.map((item) => (
                <tr key={item.code} className="border-b">
                  <td className="py-2 font-mono text-xs">{item.code}</td>
                  <td className="py-2">{item.display_name}</td>
                  <td className="py-2 font-semibold">
                    {item.currency} {(item.amount_minor / 100).toFixed(2)}
                  </td>
                  <td className="py-2">
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">
                      {item.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                </tr>
              ))}
              {pricing.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-xs text-slate-500">
                    Connect Supabase to load live pricing_configs (defaults: ₹49 Basic, ₹99 Premium).
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
