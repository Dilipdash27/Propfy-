'use client';
import { useState } from 'react';

export default function SellerDashboardPage() {
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('Bhubaneswar');
  const [locality, setLocality] = useState('');
  const [priceInr, setPriceInr] = useState('');
  const [areaSqft, setAreaSqft] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [description, setDescription] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg('Submitting listing for verification...');
    try {
      const res = await fetch('/api/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          state: 'Odisha',
          city,
          locality,
          propertyType: 'flat',
          transactionType: 'buy',
          priceInr: Number(priceInr),
          areaSqft: Number(areaSqft),
          addressLine,
          description,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Submission failed');
      setStatusMsg(`Submitted! Status: ${data.property.verification_status}`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error submitting property');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Seller & Dealer Dashboard</h1>
        <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-800">
          Free Basic Plan • Upgrade to Featured (₹499) or Pro
        </span>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Submit Property for Verification</h2>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g., 2 BHK Flat in Patia)"
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="rounded-lg border px-3 py-2 text-sm"
            />
            <input
              required
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              placeholder="Locality"
              className="rounded-lg border px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              type="number"
              value={priceInr}
              onChange={(e) => setPriceInr(e.target.value)}
              placeholder="Price in INR (e.g., 4800000)"
              className="rounded-lg border px-3 py-2 text-sm"
            />
            <input
              required
              type="number"
              value={areaSqft}
              onChange={(e) => setAreaSqft(e.target.value)}
              placeholder="Area (sq.ft)"
              className="rounded-lg border px-3 py-2 text-sm"
            />
          </div>
          <input
            required
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
            placeholder="Exact Address (kept private until buyer unlocks)"
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Property description (do not include phone numbers)"
            className="w-full rounded-lg border px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Submit Listing for Admin Review
          </button>
          {statusMsg && <p className="text-xs text-slate-700">{statusMsg}</p>}
        </form>

        <div className="space-y-4">
          <div className="rounded-xl border bg-white p-6">
            <h2 className="font-semibold text-slate-900">Private Ownership Document Upload</h2>
            <p className="mt-1 text-xs text-slate-500">
              Upload Sale Deed, ROR/Patta, Encumbrance Certificate, or Owner ID. Documents are stored
              in a private encrypted bucket accessible only to authorized reviewers.
            </p>
          </div>
          <div className="rounded-xl border bg-white p-6">
            <h2 className="font-semibold text-slate-900">Lead & Enquiry Activity</h2>
            <p className="mt-1 text-xs text-slate-500">
              Track listing views, qualified AI leads, and buyers who unlocked your contact details.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
