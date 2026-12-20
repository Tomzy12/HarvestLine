export interface SocialChannelConfig {
  id: 'whatsapp' | 'facebook' | 'instagram' | 'x' | 'tiktok';
  name: string;
  handle: string;
  url: string;
}

/**
 * Centralized platform contact numbers and social media channels.
 * Update supportPhone, smsGateway, whatsappNumber, and socialChannels
 * with your live business contact details and page URLs.
 */
export const SITE_CONTACT = {
  legalEntityName: 'HarvestLine Direct Farm Marketplace',
  policyVersion: '1.0',
  policyEffectiveDate: 'December 19, 2026',
  supportPhone: '+254 700 427 837',
  smsGateway: '+254 700 427 837',
  whatsappNumber: '',
  regionalDesks: "Agro-Hub Lane, Nakuru & Limuru Dispatch Bays",
  operatingHours: 'Mon–Sat · 06:00 AM – 07:00 PM EAT',
  socialChannels: [
    {
      id: 'whatsapp',
      name: 'WhatsApp Orders & Support',
      handle: 'Contact number pending',
      url: '',
    },
    {
      id: 'facebook',
      name: 'Facebook',
      handle: 'Page coming soon',
      url: '',
    },
    {
      id: 'instagram',
      name: 'Instagram',
      handle: 'Page coming soon',
      url: '',
    },
    {
      id: 'x',
      name: 'X (Twitter)',
      handle: 'Page coming soon',
      url: '',
    },
    {
      id: 'tiktok',
      name: 'TikTok',
      handle: 'Page coming soon',
      url: '',
    },
  ] as SocialChannelConfig[],
};
