import { AvatarPreset, CountryInfo } from '../types';
import { MEDIA } from './media';

export const COUNTRIES: CountryInfo[] = [
  { code: 'SA', nameAr: 'السعودية', nameEn: 'Saudi Arabia', flag: '🇸🇦' },
  { code: 'AE', nameAr: 'الإمارات', nameEn: 'UAE', flag: '🇦🇪' },
  { code: 'KW', nameAr: 'الكويت', nameEn: 'Kuwait', flag: '🇰🇼' },
  { code: 'QA', nameAr: 'قطر', nameEn: 'Qatar', flag: '🇶🇦' },
  { code: 'BH', nameAr: 'البحرين', nameEn: 'Bahrain', flag: '🇧🇭' },
  { code: 'OM', nameAr: 'عُمان', nameEn: 'Oman', flag: '🇴🇲' },
  { code: 'JO', nameAr: 'الأردن', nameEn: 'Jordan', flag: '🇯🇴' },
  { code: 'EG', nameAr: 'مصر', nameEn: 'Egypt', flag: '🇪🇬' },
  { code: 'MA', nameAr: 'المغرب', nameEn: 'Morocco', flag: '🇲🇦' },
  { code: 'TN', nameAr: 'تونس', nameEn: 'Tunisia', flag: '🇹🇳' },
  { code: 'DZ', nameAr: 'الجزائر', nameEn: 'Algeria', flag: '🇩🇿' },
  { code: 'IQ', nameAr: 'العراق', nameEn: 'Iraq', flag: '🇮🇶' },
  { code: 'LB', nameAr: 'لبنان', nameEn: 'Lebanon', flag: '🇱🇧' },
  { code: 'PS', nameAr: 'فلسطين', nameEn: 'Palestine', flag: '🇵🇸' },
  { code: 'JP', nameAr: 'اليابان', nameEn: 'Japan', flag: '🇯🇵' },
  { code: 'FR', nameAr: 'فرنسا', nameEn: 'France', flag: '🇫🇷' },
  { code: 'GB', nameAr: 'المملكة المتحدة', nameEn: 'United Kingdom', flag: '🇬🇧' },
  { code: 'DE', nameAr: 'ألمانيا', nameEn: 'Germany', flag: '🇩🇪' },
  { code: 'CA', nameAr: 'كندا', nameEn: 'Canada', flag: '🇨🇦' },
  { code: 'US', nameAr: 'الولايات المتحدة', nameEn: 'United States', flag: '🇺🇸' },
  { code: 'TR', nameAr: 'تركيا', nameEn: 'Turkey', flag: '🇹🇷' },
  { code: 'ES', nameAr: 'إسبانيا', nameEn: 'Spain', flag: '🇪🇸' },
  { code: 'IT', nameAr: 'إيطاليا', nameEn: 'Italy', flag: '🇮🇹' },
  { code: 'KR', nameAr: 'كوريا الجنوبية', nameEn: 'South Korea', flag: '🇰🇷' },
  { code: 'NL', nameAr: 'هولندا', nameEn: 'Netherlands', flag: '🇳🇱' },
  { code: 'SE', nameAr: 'السويد', nameEn: 'Sweden', flag: '🇸🇪' },
  { code: 'CH', nameAr: 'سويسرا', nameEn: 'Switzerland', flag: '🇨🇭' },
];

export const DEFAULT_COUNTRY: CountryInfo = COUNTRIES[6]; // Jordan default matching preview example

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: 'butterfly', labelAr: 'فراشة الضوء', labelEn: 'Light Butterfly', bg: '#050507', fg: '#F5F6F8', symbol: '🦋', imageUrl: MEDIA.butterfly },
  { id: 'infinity', labelAr: 'اللانهاية', labelEn: 'Infinity', bg: '#050507', fg: '#F5F6F8', symbol: '∞', imageUrl: MEDIA.infinity },
  { id: 'sigil', labelAr: 'الختم الفضي', labelEn: 'Silver Sigil', bg: '#050507', fg: '#F5F6F8', symbol: '✦', imageUrl: MEDIA.sigil },
  { id: 'clock', labelAr: 'الساعة المكسورة', labelEn: 'Broken Clock', bg: '#050507', fg: '#F5F6F8', symbol: '🕰', imageUrl: MEDIA.clock },
  { id: 'vinyl', labelAr: 'أسطوانة الليل', labelEn: 'Night Vinyl', bg: '#050507', fg: '#F5F6F8', symbol: '◎', imageUrl: MEDIA.vinyl },
  { id: 'blueStar', labelAr: 'النجمة الباهتة', labelEn: 'Pale Star', bg: '#040406', fg: '#93A8BC', symbol: '★', imageUrl: MEDIA.blueStar },
  { id: 'walker', labelAr: 'الراحل بالضوء', labelEn: 'Light Walker', bg: '#050507', fg: '#F5F6F8', symbol: '◈', imageUrl: MEDIA.flameWalker },
  { id: 'stars', labelAr: 'نجوم الليل', labelEn: 'Halftone Stars', bg: '#050507', fg: '#F5F6F8', symbol: '✧', imageUrl: MEDIA.halftoneStars },
];

export function getAvatarPreset(id: string | null | undefined): AvatarPreset | null {
  if (!id) return null;
  return AVATAR_PRESETS.find((p) => p.id === id) ?? null;
}

export function countryCodeToFlag(code: string): string {
  const upper = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🌍';
  const offset = 127397;
  return String.fromCodePoint(...[...upper].map((c) => c.charCodeAt(0) + offset));
}

export function findCountryByCode(code: string): CountryInfo {
  const upper = code.toUpperCase();
  const match = COUNTRIES.find((c) => c.code === upper);
  if (match) return match;
  return {
    code: upper || 'SA',
    nameAr: upper || 'دولة غير معروفة',
    nameEn: upper || 'Global',
    flag: countryCodeToFlag(upper || ''),
  };
}

const TIMEZONE_COUNTRY_MAP: Record<string, string> = {
  'Asia/Amman': 'JO',
  'Asia/Riyadh': 'SA',
  'Asia/Dubai': 'AE',
  'Asia/Kuwait': 'KW',
  'Asia/Qatar': 'QA',
  'Asia/Bahrain': 'BH',
  'Asia/Muscat': 'OM',
  'Africa/Cairo': 'EG',
  'Africa/Casablanca': 'MA',
  'Africa/Tunis': 'TN',
  'Africa/Algiers': 'DZ',
  'Asia/Baghdad': 'IQ',
  'Asia/Beirut': 'LB',
  'Asia/Gaza': 'PS',
  'Asia/Hebron': 'PS',
  'Asia/Jerusalem': 'PS',
  'Asia/Istanbul': 'TR',
  'Europe/Istanbul': 'TR',
  'Asia/Tokyo': 'JP',
  'Asia/Seoul': 'KR',
  'Europe/Paris': 'FR',
  'Europe/London': 'GB',
  'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL',
  'Europe/Stockholm': 'SE',
  'Europe/Zurich': 'CH',
  'America/Toronto': 'CA',
  'America/Vancouver': 'CA',
  'America/New_York': 'US',
  'America/Chicago': 'US',
  'America/Los_Angeles': 'US',
};

export function inferCountryFromTimezone(): CountryInfo | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const code = TIMEZONE_COUNTRY_MAP[tz];
    if (code) return findCountryByCode(code);
  } catch {
    // Ignore
  }
  return null;
}

export async function detectCountryFromIP(): Promise<CountryInfo | null> {
  // Provider 1: ipwho.is
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3200);
    const res = await fetch('https://ipwho.is/', { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success !== false && data.country_code) {
        return findCountryByCode(String(data.country_code));
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // Provider 2: geojs.io
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3200);
    const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.country_code) {
        return findCountryByCode(String(data.country_code));
      }
    }
  } catch {
    // Fall through to timezone guess
  }

  // Fallback 3: instant silent browser timezone inference
  return inferCountryFromTimezone();
}

export function getCountryDisplayName(country: { code: string; nameAr: string; nameEn: string }, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? country.nameAr : country.nameEn;
}

export function formatBilingualCountry(country: { nameAr: string; nameEn: string }): string {
  return `${country.nameAr} || ${country.nameEn}`;
}

