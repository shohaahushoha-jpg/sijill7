import React, { useEffect, useState } from 'react';
import { ExternalLink, Copy, Check, X } from 'lucide-react';
import type { Language } from '../types';

interface InAppBrowserBannerProps {
  lang: Language;
}

type InAppSource = 'instagram' | 'tiktok' | null;

function detectInAppBrowser(): InAppSource {
  if (typeof navigator === 'undefined') return null;
  const ua = (navigator.userAgent || '').toLowerCase();
  if (ua.includes('instagram')) return 'instagram';
  if (
    ua.includes('tiktok') ||
    ua.includes('bytedancewebview') ||
    ua.includes('musical_ly') ||
    ua.includes('bytelocale')
  ) {
    return 'tiktok';
  }
  return null;
}

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
}

/**
 * Gentle top banner shown when a visitor opens Sijill from inside Instagram
 * or TikTok, guiding them to open the link in Safari or Chrome for smooth
 * video playback and Google Sign-In.
 */
export const InAppBrowserBanner: React.FC<InAppBrowserBannerProps> = ({ lang }) => {
  const [source, setSource] = useState<InAppSource>(null);
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSource(detectInAppBrowser());
  }, []);

  if (!source || dismissed) return null;

  const isAr = lang === 'ar';
  const appName = source === 'instagram' ? (isAr ? 'إنستغرام' : 'Instagram') : isAr ? 'تيك توك' : 'TikTok';
  const browserName = isIOSDevice() ? 'Safari' : 'Chrome';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked inside restricted webview
    }
  };

  return (
    <div
      role="banner"
      className="font-ui relative z-50 w-full border-b border-[#93A8BC]/30 bg-[#0A0C12] px-3 py-2.5 text-[#E8E6E1]"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2 text-xs leading-snug">
          <ExternalLink className="h-4 w-4 shrink-0 text-[#93A8BC]" />
          <p className="min-w-0 text-[12px] text-[#DCE0E8]">
            {isAr
              ? `أنت تتصفح من داخل ${appName}. لتجربة سلسة وتسجيل دخول آمن، اضغط على (•••) واختر الفتح في متصفح ${browserName}.`
              : `You're inside ${appName}. For smooth video playback and sign-in, tap (•••) and open in ${browserName}.`}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-[#E8E6E1]/20 bg-[#141720] px-2.5 text-[11px] font-medium text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/45"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3 text-[#93A8BC]" />
            )}
            <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ الرابط' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label={isAr ? 'إغلاق التنبيه' : 'Dismiss banner'}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#848791] transition-colors hover:text-[#E8E6E1]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
