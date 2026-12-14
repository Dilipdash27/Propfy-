// src/lib/ai/real-estate-agent.ts
import crypto from 'crypto';
import { MarketplaceRepository } from '../db/repository';
import { toPublicPropertyDTO } from '../security/masking';
import { BuyerRequirements, PublicPropertyDTO, SupportedLanguage } from '../types/domain';
import { detectLanguageFromText, LANGUAGE_PACKS } from './i18n';
import { matchVerifiedProperties, parseBuyerRequirements, PropertyMatch } from './matcher';

export interface AgentChatInput {
  userId: string;
  message: string;
  language?: SupportedLanguage;
  previousRequirements?: BuyerRequirements;
  openAiApiKey?: string;
  openAiModel?: string;
}

export interface AgentChatOutput {
  reply: string;
  language: SupportedLanguage;
  extractedRequirements: BuyerRequirements;
  recommendedProperties: Array<{
    property: PublicPropertyDTO;
    matchScore: number;
    matchReasons: string[];
  }>;
  missingQuestions: string[];
  leadCreated: boolean;
}

const SYSTEM_PROMPT = `
You are PropAI, a professional, trustworthy Indian real estate assistant.
STRICT RULES:
1. NEVER invent property details, prices, locations, seller identities, verification status, or availability.
2. ONLY reference properties provided in the VERIFIED_MATCHES JSON context.
3. Never reveal seller phone numbers, emails, or exact street addresses; direct buyers to unlock verified seller contact for ₹49 or ₹99.
4. Clearly state that contact unlock does not guarantee property ownership or transaction success.
5. Respond in the user's requested language (English, Hindi, or Odia).
`;

export class RealEstateAiAgent {
  constructor(private readonly repo: MarketplaceRepository) {}

  async handleMessage(input: AgentChatInput): Promise<AgentChatOutput> {
    const language = input.language ?? detectLanguageFromText(input.message);
    const pack = LANGUAGE_PACKS[language];

    // 1. Parse natural language requirements
    const requirements = parseBuyerRequirements(input.message, input.previousRequirements ?? {});

    // 2. Identify missing critical fields to ask relevant follow-up questions
    const missingQuestions: string[] = [];
    if (!requirements.city) missingQuestions.push(pack.askMissingLocation);
    if (!requirements.maxPriceInr) missingQuestions.push(pack.askMissingBudget);

    // 3. Query ONLY verified, available, non-suspicious properties
    const verifiedListings = await this.repo.listVerifiedProperties();
    const matches = matchVerifiedProperties(verifiedListings, requirements, 5);

    // 4. Convert to public-safe DTOs (strips seller phone, email, exact address)
    const recommendedProperties: AgentChatOutput['recommendedProperties'] = [];
    for (const m of matches) {
      const seller = await this.repo.getProfileById(m.property.sellerId);
      const dto = toPublicPropertyDTO(m.property, seller?.role ?? 'seller_owner');
      if (dto) {
        recommendedProperties.push({
          property: dto,
          matchScore: m.score,
          matchReasons: m.reasons,
        });
      }
    }

    // 5. Record/update lead if user provided actionable requirements
    let leadCreated = false;
    if (requirements.city || requirements.maxPriceInr || requirements.propertyType) {
      const topMatch = matches[0];
      await this.repo.createLead({
        id: crypto.randomUUID(),
        buyerId: input.userId,
        sellerId: topMatch?.property.sellerId ?? null,
        propertyId: topMatch?.property.id ?? null,
        status: matches.length > 0 ? 'qualified' : 'new',
        requirements,
        matchScore: topMatch?.score ?? null,
        notes: `AI chat (${language}): ${input.message.slice(0, 200)}`,
        createdAt: new Date().toISOString(),
      });
      leadCreated = true;
    }

    // 6. Generate grounded response (use OpenAI if configured, else deterministic grounded template)
    let reply: string;
    if (input.openAiApiKey) {
      reply = await this.generateOpenAiReply({
        apiKey: input.openAiApiKey,
        model: input.openAiModel ?? 'gpt-4o-mini',
        language,
        userMessage: input.message,
        matches,
        missingQuestions,
      });
    } else {
      reply = this.buildGroundedDeterministicReply(language, matches, missingQuestions);
    }

    return {
      reply,
      language,
      extractedRequirements: requirements,
      recommendedProperties,
      missingQuestions,
      leadCreated,
    };
  }

  private buildGroundedDeterministicReply(
    language: SupportedLanguage,
    matches: PropertyMatch[],
    missingQuestions: string[]
  ): string {
    const pack = LANGUAGE_PACKS[language];
    if (matches.length === 0) {
      const q = missingQuestions.length > 0 ? `\n\n${missingQuestions[0]}` : '';
      return `${pack.noMatches}${q}`;
    }

    const lines = matches.map((m, idx) => {
      const lakhs = (m.property.priceInr / 100_000).toFixed(1);
      const why = m.reasons.join('; ');
      return `${idx + 1}. ${m.property.title} — ₹${lakhs} Lakh (${m.property.locality}, ${m.property.city}) [Verified]\n   Why it matches: ${why}`;
    });

    const followUp = missingQuestions.length > 0 ? `\n\n${missingQuestions[0]}` : '';
    return `Here are ${matches.length} verified properties matching your requirements:\n\n${lines.join('\n\n')}\n\n${pack.unlockPrompt}${followUp}`;
  }

  private async generateOpenAiReply(params: {
    apiKey: string;
    model: string;
    language: SupportedLanguage;
    userMessage: string;
    matches: PropertyMatch[];
    missingQuestions: string[];
  }): Promise<string> {
    const groundedContext = params.matches.map((m) => ({
      id: m.property.id,
      title: m.property.title,
      city: m.property.city,
      locality: m.property.locality,
      priceInr: m.property.priceInr,
      bedrooms: m.property.bedrooms,
      areaSqft: m.property.areaSqft,
      verificationStatus: m.property.verificationStatus,
      matchReasons: m.reasons,
    }));

    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: params.model,
          temperature: 0.2,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            {
              role: 'system',
              content: `TARGET_LANGUAGE=${params.language}\nVERIFIED_MATCHES=${JSON.stringify(groundedContext)}\nFOLLOWUP_QUESTIONS=${JSON.stringify(params.missingQuestions)}`,
            },
            { role: 'user', content: params.userMessage },
          ],
        }),
      });

      if (!res.ok) {
        return this.buildGroundedDeterministicReply(
          params.language,
          params.matches,
          params.missingQuestions
        );
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return (
        data.choices?.[0]?.message?.content?.trim() ||
        this.buildGroundedDeterministicReply(params.language, params.matches, params.missingQuestions)
      );
    } catch {
      return this.buildGroundedDeterministicReply(
        params.language,
        params.matches,
        params.missingQuestions
      );
    }
  }
}
