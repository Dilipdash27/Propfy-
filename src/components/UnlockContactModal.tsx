'use client';
import { useState } from 'react';
import { NON_GUARANTEE_DISCLOSURE } from '@/lib/security/masking';
import { UnlockTier } from '@/lib/types/domain';

interface Props {
  propertyId: string;
  propertyTitle: string;
  onClose: () => void;
}

export function UnlockContactModal({ propertyId, propertyTitle, onClose }: Props) {
  const [tier, setTier] = useState<UnlockTier>('basic_49');
  const [acknowledged, setAcknowledged] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout() {
    if (!acknowledged) {
      setError('Please accept the disclosure before proceeding.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId,
          tier,
          acknowledgementAccepted: acknowledged,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to initiate checkout');
      alert(`Razorpay Order Created: ${data.providerOrderId} (₹${data.amountMinor / 100})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-semibold text-slate-900">Unlock Verified Seller Contact</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            ✕
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-600">{propertyTitle}</p>

        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-center justify-between rounded-lg border p-3 hover:border-indigo-500">
            <div>
              <input
                type="radio"
                name="tier"
                checked={tier === 'basic_49'}
                onChange={() => setTier('basic_49')}
                className="mr-2"
              />
              <span className="font-medium">Basic Verified Contact</span>
              <p className="ml-6 text-xs text-slate-500">Verified seller phone & WhatsApp link</p>
            </div>
            <span className="font-bold text-indigo-700">₹49</span>
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border p-3 hover:border-indigo-500">
            <div>
              <input
                type="radio"
                name="tier"
                checked={tier === 'premium_99'}
                onChange={() => setTier('premium_99')}
                className="mr-2"
              />
              <span className="font-medium">Premium Lead & Contact Access</span>
              <p className="ml-6 text-xs text-slate-500">
                Phone + Email + Priority AI Callback + WhatsApp Brief
              </p>
            </div>
            <span className="font-bold text-indigo-700">₹99</span>
          </label>
        </div>

        <div className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <p>{NON_GUARANTEE_DISCLOSURE}</p>
          <label className="mt-2 flex items-start gap-2 font-medium">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5"
            />
            <span>I understand and accept that this payment unlocks contact details only.</span>
          </label>
        </div>

        {error && <p className="mt-3 text-xs text-red-600">{error}</p>}

        <div className="mt-5 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-lg border px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={handleCheckout}
            disabled={loading || !acknowledged}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? 'Processing...' : `Pay ₹${tier === 'premium_99' ? '99' : '49'} & Unlock`}
          </button>
        </div>
      </div>
    </div>
  );
}
