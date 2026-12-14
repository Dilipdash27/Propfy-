// src/lib/messaging/whatsapp.ts
import { MarketplaceRepository } from '../db/repository';
import { assertConsent } from '../security/consent';
import { SupportedLanguage } from '../types/domain';

export interface WhatsAppSendParams {
  userId: string;
  toPhoneE164: string;
  templateName: 'property_match_alert' | 'seller_lead_notification' | 'buyer_followup';
  language: SupportedLanguage;
  bodyParams: string[];
  isMarketing?: boolean;
}

export interface WhatsAppSendResult {
  sent: boolean;
  providerMessageId?: string;
  language: SupportedLanguage;
}

export class WhatsAppService {
  constructor(
    private readonly repo: MarketplaceRepository,
    private readonly config: { accessToken?: string; phoneNumberId?: string }
  ) {}

  async sendTemplateMessage(params: WhatsAppSendParams): Promise<WhatsAppSendResult> {
    const consents = await this.repo.getUserConsents(params.userId);
    const requiredConsent = params.isMarketing ? 'whatsapp_marketing' : 'whatsapp_alerts';
    assertConsent(consents, params.userId, requiredConsent);

    if (!this.config.accessToken || !this.config.phoneNumberId) {
      throw new Error('WhatsApp Business Cloud API credentials are not configured');
    }

    const langCode = params.language === 'hi' ? 'hi' : params.language === 'or' ? 'or' : 'en_US';
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${this.config.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: params.toPhoneE164.replace('+', ''),
          type: 'template',
          template: {
            name: params.templateName,
            language: { code: langCode },
            components: [
              {
                type: 'body',
                parameters: params.bodyParams.map((text) => ({ type: 'text', text })),
              },
            ],
          },
        }),
      }
    );

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`WhatsApp API error: ${err}`);
    }

    const data = (await res.json()) as { messages?: Array<{ id: string }> };
    return {
      sent: true,
      providerMessageId: data.messages?.[0]?.id,
      language: params.language,
    };
  }

  /**
   * Handles inbound WhatsApp "STOP" / "UNSUBSCRIBE" opt-out messages.
   */
  async handleOptOut(userId: string): Promise<void> {
    const now = new Date().toISOString();
    await this.repo.upsertConsent({
      userId,
      consentType: 'whatsapp_alerts',
      granted: false,
      source: 'whatsapp_stop_keyword',
      grantedAt: now,
      revokedAt: now,
    });
    await this.repo.upsertConsent({
      userId,
      consentType: 'whatsapp_marketing',
      granted: false,
      source: 'whatsapp_stop_keyword',
      grantedAt: now,
      revokedAt: now,
    });
  }
}
