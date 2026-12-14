'use client';
import { useState } from 'react';
import { BuyerRequirements, PublicPropertyDTO, SupportedLanguage } from '@/lib/types/domain';

interface ChatMessage {
  sender: 'user' | 'assistant';
  text: string;
  matches?: Array<{ property: PublicPropertyDTO; matchScore: number; matchReasons: string[] }>;
}

export function AiAssistantChat() {
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [input, setInput] = useState('');
  const [requirements, setRequirements] = useState<BuyerRequirements>({});
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: 'assistant',
      text: 'Namaste! Tell me what property you are looking for (e.g., "I want to buy a 2BHK flat in Bhubaneswar within ₹50 lakh").',
    },
  ]);

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userText = input.trim();
    setInput('');
    setMessages((prev) => [...prev, { sender: 'user', text: userText }]);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          language,
          previousRequirements: requirements,
        }),
      });
      const data = await res.json();
      if (data.extractedRequirements) {
        setRequirements(data.extractedRequirements);
      }
      setMessages((prev) => [
        ...prev,
        {
          sender: 'assistant',
          text: data.reply ?? data.error ?? 'Unable to respond right now.',
          matches: data.recommendedProperties ?? [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: 'assistant', text: 'Network error while contacting AI assistant.' },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-[520px] flex-col rounded-xl border bg-white shadow-sm">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div>
          <h2 className="font-semibold text-slate-900">AI Real Estate Assistant</h2>
          <p className="text-xs text-slate-500">Recommends verified listings only</p>
        </div>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
          className="rounded-lg border px-2.5 py-1 text-xs font-medium"
        >
          <option value="en">English</option>
          <option value="hi">हिन्दी (Hindi)</option>
          <option value="or">ଓଡ଼ିଆ (Odia)</option>
        </select>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m, idx) => (
          <div key={idx} className={m.sender === 'user' ? 'text-right' : 'text-left'}>
            <div
              className={`inline-block max-w-[85%] rounded-lg px-3.5 py-2 text-sm whitespace-pre-line ${
                m.sender === 'user'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-800'
              }`}
            >
              {m.text}
            </div>
            {m.matches && m.matches.length > 0 && (
              <div className="mt-2 space-y-2 text-left">
                {m.matches.map((item) => (
                  <div key={item.property.id} className="rounded-lg border bg-white p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-900">
                      <span>{item.property.title}</span>
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">
                        Verified • {item.matchScore}% Match
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      ₹{(item.property.priceInr / 100_000).toFixed(1)} Lakh • {item.property.locality},{' '}
                      {item.property.city}
                    </p>
                    <p className="mt-1 text-slate-500">Why: {item.matchReasons.join(' • ')}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={sendMessage} className="flex gap-2 border-t p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe your property requirement..."
          className="flex-1 rounded-lg border px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {loading ? '...' : 'Send'}
        </button>
      </form>
    </div>
  );
}
