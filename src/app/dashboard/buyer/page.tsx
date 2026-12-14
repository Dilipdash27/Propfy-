'use client';
import { useState } from 'react';

export default function BuyerDashboardPage() {
  const [waAlerts, setWaAlerts] = useState(false);
  const [aiCalls, setAiCalls] = useState(false);
  const [callbackRequested, setCallbackRequested] = useState(false);

  async function toggleConsent(consentType: 'whatsapp_alerts' | 'ai_voice_calls', granted: boolean) {
    await fetch('/api/privacy/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consentType, granted, source: 'buyer_dashboard' }),
    });
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Buyer Dashboard</h1>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-slate-900">Unlocked Seller Contacts</h2>
          <p className="mt-2 text-sm text-slate-500">
            Contacts you unlock via ₹49 or ₹99 verified payments appear here with direct call &
            WhatsApp links.
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-slate-900">Saved Favourite Properties</h2>
          <p className="mt-2 text-sm text-slate-500">
            Bookmark properties during your search to compare prices and localities.
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <h2 className="font-semibold text-slate-900">AI Callback & Alerts Consent</h2>
          <div className="mt-3 space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={waAlerts}
                onChange={(e) => {
                  setWaAlerts(e.target.checked);
                  toggleConsent('whatsapp_alerts', e.target.checked);
                }}
              />
              <span>Receive matching property alerts on WhatsApp</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={aiCalls}
                onChange={(e) => {
                  setAiCalls(e.target.checked);
                  toggleConsent('ai_voice_calls', e.target.checked);
                }}
              />
              <span>Allow AI Voice Agent follow-up calls (EN / HI / OR)</span>
            </label>
          </div>
          <button
            onClick={() => setCallbackRequested(true)}
            disabled={!aiCalls || callbackRequested}
            className="mt-4 w-full rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {callbackRequested ? 'AI Callback Scheduled' : 'Request AI Agent Callback'}
          </button>
        </div>
      </div>
    </div>
  );
}
