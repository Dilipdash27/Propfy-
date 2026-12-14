// src/lib/messaging/voice.ts
import { MarketplaceRepository } from '../db/repository';
import { assertConsent } from '../security/consent';
import { SupportedLanguage } from '../types/domain';

export interface VoiceCallRequest {
  userId: string;
  toPhoneE164: string;
  language: SupportedLanguage;
  purpose: 'requirement_qualification' | 'buyer_followup' | 'callback_request';
  contextSummary: string;
}

export interface VoiceCallResult {
  initiated: boolean;
  providerCallId: string;
  language: SupportedLanguage;
}

export class AiVoiceCallService {
  constructor(
    private readonly repo: MarketplaceRepository,
    private readonly config: { apiKey?: string; callerIdIn?: string; endpointUrl?: string }
  ) {}

  async initiateCall(req: VoiceCallRequest): Promise<VoiceCallResult> {
    const consents = await this.repo.getUserConsents(req.userId);
    assertConsent(consents, req.userId, 'ai_voice_calls');

    if (!this.config.apiKey || !this.config.endpointUrl) {
      throw new Error('AI Voice Calling provider is not configured');
    }

    const res = await fetch(this.config.endpointUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: req.toPhoneE164,
        from: this.config.callerIdIn,
        language: req.language,
        purpose: req.purpose,
        systemContext: req.contextSummary,
        disclosure:
          'This is an automated AI assistant call from PropAI India. Press 9 anytime to opt out.',
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Voice provider error: ${err}`);
    }

    const data = (await res.json()) as { callId: string };
    return {
      initiated: true,
      providerCallId: data.callId,
      language: req.language,
    };
  }
}
