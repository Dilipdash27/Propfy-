// src/lib/ai/i18n.ts
import { SupportedLanguage } from '../types/domain';

export interface LanguagePack {
  code: SupportedLanguage;
  name: string;
  welcome: string;
  askMissingBudget: string;
  askMissingLocation: string;
  noMatches: string;
  unlockPrompt: string;
}

export const LANGUAGE_PACKS: Record<SupportedLanguage, LanguagePack> = {
  en: {
    code: 'en',
    name: 'English',
    welcome:
      'Namaste! I am your PropAI Real Estate Assistant. Tell me what kind of property you are looking for (location, budget, BHK, or property type).',
    askMissingBudget: 'What is your approximate budget (for example, ₹50 lakh or ₹1 crore)?',
    askMissingLocation: 'Which city or locality in India are you looking in?',
    noMatches:
      'I could not find verified, available listings matching all your criteria right now. Would you like to adjust your budget or locality, or receive WhatsApp alerts when a verified match arrives?',
    unlockPrompt:
      'You can unlock verified seller contact details for ₹49 (Basic) or ₹99 (Premium). Note: Payment unlocks contact details only and does not guarantee ownership or availability.',
  },
  hi: {
    code: 'hi',
    name: 'हिन्दी (Hindi)',
    welcome:
      'नमस्ते! मैं आपका PropAI रियल एस्टेट सहायक हूँ। कृपया बताएं कि आप किस प्रकार की प्रॉपर्टी खोज रहे हैं (शहर, बजट, BHK, या प्रॉपर्टी प्रकार)।',
    askMissingBudget: 'आपका अनुमानित बजट क्या है (उदाहरण के लिए, ₹50 लाख या ₹1 करोड़)?',
    askMissingLocation: 'आप किस शहर या इलाके में प्रॉपर्टी देख रहे हैं?',
    noMatches:
      'अभी आपकी सभी शर्तों से मेल खाने वाली कोई सत्यापित (Verified) प्रॉपर्टी उपलब्ध नहीं है। क्या आप बजट या क्षेत्र बदलना चाहेंगे, या नई प्रॉपर्टी आने पर WhatsApp अलर्ट पाना चाहेंगे?',
    unlockPrompt:
      'आप ₹49 (बेसिक) या ₹99 (प्रीमियम) में सत्यापित विक्रेता का संपर्क नंबर अनलॉक कर सकते हैं। नोट: भुगतान केवल संपर्क विवरण अनलॉक करने के लिए है, स्वामित्व की गारंटी नहीं।',
  },
  or: {
    code: 'or',
    name: 'ଓଡ଼ିଆ (Odia)',
    welcome:
      'ନମସ୍କାର! ମୁଁ ଆପଣଙ୍କର PropAI ରିଅଲ୍ ଇଷ୍ଟେଟ୍ ସହାୟକ। ଦୟାକରି ଆପଣ କେଉଁ ପ୍ରକାରର ପ୍ରପର୍ଟି ଖୋଜୁଛନ୍ତି କୁହନ୍ତୁ (ସହର, ବଜେଟ୍, BHK କିମ୍ବା ପ୍ରପର୍ଟି ପ୍ରକାର)।',
    askMissingBudget: 'ଆପଣଙ୍କର ଆନୁମାନିକ ବଜେଟ୍ କେତେ (ଉଦାହରଣ ସ୍ୱରୂପ, ₹50 ଲକ୍ଷ କିମ୍ବା ₹1 କୋଟି)?',
    askMissingLocation: 'ଆପଣ କେଉଁ ସହର କିମ୍ବା ଅଞ୍ଚଳରେ ପ୍ରପର୍ଟି ଖୋଜୁଛନ୍ତି?',
    noMatches:
      'ବର୍ତ୍ତମାନ ଆପଣଙ୍କ ଆବଶ୍ୟକତା ଅନୁଯାୟୀ କୌଣସି ଯାଞ୍ଚ ହୋଇଥିବା (Verified) ପ୍ରପର୍ଟି ଉପଲବ୍ଧ ନାହିଁ। ଆପଣ ବଜେଟ୍ କିମ୍ବା ସ୍ଥାନ ପରିବର୍ତ୍ତନ କରିବାକୁ ଚାହୁଁଛନ୍ତି କି, କିମ୍ବା WhatsApp ଆଲର୍ଟ ପାଇବାକୁ ଚାହୁଁଛନ୍ତି କି?',
    unlockPrompt:
      'ଆପଣ ₹49 (ବେସିକ୍) କିମ୍ବା ₹99 (ପ୍ରିମିୟମ୍) ଦେଇ ଯାଞ୍ଚ ହୋଇଥିବା ବିକ୍ରେତାଙ୍କ ଯୋଗାଯୋଗ ନମ୍ବର ଅନଲକ୍ କରିପାରିବେ।',
  },
};

export function detectLanguageFromText(text: string): SupportedLanguage {
  if (/[\u0B00-\u0B7F]/.test(text)) return 'or'; // Odia Unicode block
  if (/[\u0900-\u097F]/.test(text)) return 'hi'; // Devanagari Unicode block
  return 'en';
}
