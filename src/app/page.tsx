'use client';
import { useEffect, useState } from 'react';
import { AiAssistantChat } from '@/components/AiAssistantChat';
import { UnlockContactModal } from '@/components/UnlockContactModal';
import { PublicPropertyDTO } from '@/lib/types/domain';

export default function HomePage() {
  const [city, setCity] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [maxPriceLakhs, setMaxPriceLakhs] = useState('');
  const [properties, setProperties] = useState<PublicPropertyDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [unlockTarget, setUnlockTarget] = useState<PublicPropertyDTO | null>(null);

  async function fetchProperties() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (city) params.set('city', city);
      if (propertyType) params.set('propertyType', propertyType);
      if (maxPriceLakhs) params.set('maxPriceInr', String(Number(maxPriceLakhs) * 100_000));
      const res = await fetch(`/api/properties?${params.toString()}`);
      const data = await res.json();
      setProperties(data.properties ?? []);
    } catch {
      setProperties([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchProperties();
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <section className="rounded-2xl bg-gradient-to-r from-indigo-700 to-violet-700 p-8 text-white">
        <h1 className="text-3xl font-bold">
          Find Verified Properties in India with Your AI Real Estate Agent
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-indigo-100">
          Chat naturally in English, Hindi, or Odia. Every listing is screened for ownership
          documents, and seller contacts are protected until you choose to unlock for ₹49 or ₹99.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 rounded-xl bg-white p-3 text-slate-900 sm:grid-cols-4">
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City (e.g., Bhubaneswar)"
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <select
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
          >
            <option value="">All Property Types</option>
            <option value="flat">Flat / Apartment</option>
            <option value="house">Independent House</option>
            <option value="villa">Villa</option>
            <option value="plot">Plot / Land</option>
            <option value="commercial">Commercial</option>
          </select>
          <input
            type="number"
            value={maxPriceLakhs}
            onChange={(e) => setMaxPriceLakhs(e.target.value)}
            placeholder="Max Budget (₹ Lakhs)"
            className="rounded-lg border px-3 py-2 text-sm"
          />
          <button
            onClick={fetchProperties}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {loading ? 'Searching...' : 'Search Verified Listings'}
          </button>
        </div>
      </section>

      <section className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className="text-xl font-semibold text-slate-900">Verified Properties</h2>
          {properties.length === 0 ? (
            <div className="mt-4 rounded-xl border bg-white p-8 text-center text-sm text-slate-500">
              No verified properties loaded yet. Connect Supabase and submit/approve a listing, or
              try asking the AI Assistant on the right.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {properties.map((p) => (
                <div key={p.id} className="rounded-xl border bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                      {p.sellerBadge} • Verified
                    </span>
                    <span className="text-xs text-slate-500">{p.areaSqft} sq.ft</span>
                  </div>
                  <h3 className="mt-2 font-semibold text-slate-900">{p.title}</h3>
                  <p className="text-xs text-slate-500">
                    {p.locality}, {p.city}, {p.state}
                  </p>
                  <p className="mt-2 text-lg font-bold text-indigo-700">
                    ₹{(p.priceInr / 100_000).toFixed(2)} Lakh
                  </p>
                  <button
                    onClick={() => setUnlockTarget(p)}
                    className="mt-3 w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Unlock Seller Contact (₹49 / ₹99)
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <AiAssistantChat />
        </div>
      </section>

      {unlockTarget && (
        <UnlockContactModal
          propertyId={unlockTarget.id}
          propertyTitle={unlockTarget.title}
          onClose={() => setUnlockTarget(null)}
        />
      )}
    </div>
  );
}
