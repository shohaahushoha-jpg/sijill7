export interface TranslateLanguage {
  code: string;
  labelAr: string;
  labelEn: string;
}

export const TRANSLATE_LANGUAGES: TranslateLanguage[] = [
  { code: 'ar', labelAr: 'العربية', labelEn: 'Arabic' },
  { code: 'en', labelAr: 'الإنجليزية', labelEn: 'English' },
  { code: 'fr', labelAr: 'الفرنسية', labelEn: 'French' },
  { code: 'es', labelAr: 'الإسبانية', labelEn: 'Spanish' },
  { code: 'tr', labelAr: 'التركية', labelEn: 'Turkish' },
  { code: 'de', labelAr: 'الألمانية', labelEn: 'German' },
  { code: 'ru', labelAr: 'الروسية', labelEn: 'Russian' },
  { code: 'ko', labelAr: 'الكورية', labelEn: 'Korean' },
  { code: 'ja', labelAr: 'اليابانية', labelEn: 'Japanese' },
  { code: 'hi', labelAr: 'الهندية', labelEn: 'Hindi' },
  { code: 'it', labelAr: 'الإيطالية', labelEn: 'Italian' },
  { code: 'pt', labelAr: 'البرتغالية', labelEn: 'Portuguese' },
  { code: 'zh-CN', labelAr: 'الصينية', labelEn: 'Chinese' },
];

const memoryCache = new Map<string, string>();

function detectSimpleSourceLang(text: string): string {
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN';
  if (/[\u0400-\u04FF]/.test(text)) return 'ru';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return 'en';
}

export async function translateText(text: string, targetLang: string): Promise<string> {
  const key = `${targetLang}::${text}`;
  const cached = memoryCache.get(key);
  if (cached) return cached;

  // Primary free endpoint (supports auto source detection cleanly)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: controller.signal });
    window.clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const joined = data[0].map((chunk: unknown[]) => String(chunk?.[0] ?? '')).join('');
        if (joined.trim()) {
          memoryCache.set(key, joined);
          return joined;
        }
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // Fallback free endpoint (MyMemory)
  const source = detectSimpleSourceLang(text);
  const myMemoryTarget = targetLang === 'zh-CN' ? 'zh' : targetLang;
  if (source === myMemoryTarget) {
    return text;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(
        `${source}|${myMemoryTarget}`
      )}`,
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (!res.ok) {
      throw new Error('Translation service unavailable');
    }
    const data = await res.json();
    const translated = String(data?.responseData?.translatedText ?? '').trim();
    if (!translated) {
      throw new Error('Empty translation');
    }
    memoryCache.set(key, translated);
    return translated;
  } finally {
    window.clearTimeout(timer);
  }
}
