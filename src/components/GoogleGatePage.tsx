import React, { useState } from 'react';
import { Globe, Loader2, ShieldCheck, ExternalLink } from 'lucide-react';
import { Language } from '../types';
import { MEDIA } from '../lib/media';
import { AmbientVideo } from './AmbientVideo';
import { MonogramS } from './MonogramS';
import {
  getAuthErrorCode,
  isEmbeddedInIframe,
  signInWithGoogle,
  signInWithGoogleRedirect,
  type SijillAuthUser,
} from '../lib/supabase';

interface GoogleGatePageProps {
  lang: Language;
  onToggleLang: () => void;
  onSignedIn: (user: SijillAuthUser) => void;
}

const GoogleGIcon: React.FC = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

function formatAuthError(code: string, lang: Language, inIframe: boolean): string {
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return lang === 'ar'
      ? 'تم إغلاق نافذة Google قبل إكمال تسجيل الدخول. حاول مرة أخرى.'
      : 'The Google sign-in window was closed before completing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return lang === 'ar'
      ? inIframe
        ? 'حظر المتصفح النافذة المنبثقة داخل المعاينة. اضغط على «فتح في نافذة مستقلة» أدناه لإكمال الدخول بدون خطأ.'
        : 'حظر المتصفح نافذة Google المنبثقة. اسمح بالنوافذ المنبثقة أو استخدم خيار إعادة التوجيه أدناه.'
      : inIframe
      ? 'Your browser blocked the Google popup inside the preview. Tap "Open in a new tab" below to sign in cleanly.'
      : 'Your browser blocked the Google popup. Allow popups or use the redirect option below.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return lang === 'ar'
      ? `النطاق الحالي غير مضاف في إعدادات Supabase Redirect URLs: ${host}`
      : `Current domain is not allowed in Supabase Redirect URLs: ${host}`;
  }
  if (code === 'auth/provider-not-enabled') {
    return lang === 'ar'
      ? 'مزوّد Google غير مفعّل بعد في لوحة Supabase Auth.'
      : 'Google provider is not enabled yet in Supabase Auth.';
  }
  if (code === 'auth/network-request-failed') {
    return lang === 'ar'
      ? 'تعذّر الاتصال بخوادم Google. تحقق من اتصال الإنترنت وحاول مجدداً.'
      : 'Could not reach Google servers. Check your internet connection and try again.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/redirect-blocked-in-iframe') {
    return lang === 'ar'
      ? 'المعاينة المدمجة تمنع إعادة توجيه Google. افتح التطبيق في نافذة مستقلة لتسجيل الدخول بسهولة.'
      : 'Embedded preview blocks Google redirects. Open the app in a new tab to sign in easily.';
  }
  return lang === 'ar'
    ? `تعذّر إكمال تسجيل الدخول بحساب Google${code ? ` (${code})` : ''}. جرّب فتح التطبيق في نافذة مستقلة.`
    : `Could not complete Google sign-in${code ? ` (${code})` : ''}. Try opening the app in a new tab.`;
}

/**
 * Mandatory full-screen Google-only Sign-In gate rendered before any user can enter Sijill.
 * No guest bypass, no close button, and no password form.
 */
export const GoogleGatePage: React.FC<GoogleGatePageProps> = ({
  lang,
  onToggleLang,
  onSignedIn,
}) => {
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inIframe = isEmbeddedInIframe();
  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '/';

  const handleGooglePopup = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInWithGoogle();
      if (result.status === 'signed_in') {
        onSignedIn(result.user);
      }
    } catch (err) {
      const code = getAuthErrorCode(err);
      setError(formatAuthError(code, lang, inIframe));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRedirect = async () => {
    setError(null);
    setRedirecting(true);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setRedirecting(false);
      const code = getAuthErrorCode(err);
      setError(formatAuthError(code, lang, inIframe));
    }
  };

  return (
    <main className="isolate relative flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-[#020203] px-0 py-10 text-[#E8E6E1] sm:px-4">
      {/* Smooth RAM-cached noir ambient video background with instant poster */}
      <AmbientVideo
        src={MEDIA.blossomVideo}
        poster={MEDIA.blossomPoster}
        preload="auto"
        className="absolute inset-0 h-full w-full object-cover opacity-75"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#020203]/52 via-[#020203]/46 to-[#020203]/82"
      />

      {/* Atmospheric drifting poetry lines framing the sign-in screen */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative z-[4] mb-5 w-[92%] max-w-lg px-2 text-center select-none sm:mb-6"
      >
        <p
          dir="auto"
          className="font-poetry text-[17px] leading-[2] text-[#F5F4F0]/90 drop-shadow-[0_2px_18px_rgba(0,0,0,0.95)] sm:text-xl sm:leading-[2.1]"
        >
          {lang === 'ar' ? (
            <>
              أَكتُبُ لِنَفسي أَحرُفاً مَخفِيَّة
              <br />
              وَأَرى سَناها كَالشُّموسِ مُضِيَّة
            </>
          ) : (
            <>
              I write in secret, words meant for my eyes,
              <br />
              Their quiet fire outshining morning skies.
            </>
          )}
        </p>
      </div>

      {/* Minimal language toggle */}
      <button
        type="button"
        onClick={onToggleLang}
        aria-label="Toggle language"
        className="font-ui absolute top-4 end-4 z-20 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8E6E1]/24 bg-[#050507]/85 px-3 text-xs font-medium text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/55 hover:text-white"
      >
        <Globe className="h-3.5 w-3.5 text-[#93A8BC]" />
        <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
      </button>

      {/* Decorative floating sigil centered in the empty right-side space beside the card on iPad & Desktop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-[5] hidden w-[calc(50%-14.5rem)] items-center justify-center px-2 select-none md:flex"
      >
        <img
          src="/assets/aistudio/gate_sigil_alpha.png"
          alt=""
          decoding="async"
          className="animate-sigil-float h-auto max-h-[88dvh] w-full max-w-[340px] object-contain opacity-95 drop-shadow-[0_0_26px_rgba(232,230,225,0.26)] md:max-w-[380px] lg:max-w-[440px] xl:max-w-[490px]"
        />
      </div>

      {/* Mandatory Google-Only Gate Card — comfortable 92% width on phones */}
      <section
        aria-label={lang === 'ar' ? 'تسجيل الدخول بحساب Google' : 'Sign in with Google'}
        className="noir-panel animate-fade-soft relative z-10 w-[92%] max-w-md overflow-hidden rounded-2xl p-6 shadow-2xl sm:w-full sm:p-8"
      >
        {/* Subtle architectural corner ticks */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 start-3 h-3 w-3 border-t border-s border-[#E8E6E1]/28"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3 end-3 h-3 w-3 border-t border-e border-[#E8E6E1]/28"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 start-3 h-3 w-3 border-b border-s border-[#E8E6E1]/22"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 end-3 h-3 w-3 border-b border-e border-[#E8E6E1]/22"
        />

        <div className="flex flex-col items-center text-center">
          <MonogramS size={56} className="mb-3" />

          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-medium leading-none text-[#F2F0EB]">
              {lang === 'ar' ? 'سِجلّ' : 'Sijill'}
            </h1>
            <span aria-hidden="true" className="flex flex-col gap-[3px]">
              <span className="h-px w-7 bg-white/80" />
              <span className="h-px w-4 bg-white/55" />
            </span>
            <span
              dir="ltr"
              className="font-ui text-xs font-medium tracking-[0.26em] text-[#E8E6E1]/90 uppercase"
            >
              {lang === 'ar' ? 'SIJILL' : 'سِجلّ'}
            </span>
          </div>

          <p className="font-ui mt-1 text-[10px] tracking-[0.24em] text-[#93A8BC]/85 uppercase">
            {lang === 'ar' ? 'SHADOWS & PAPER' : 'الظلال والورق'}
          </p>

          <p className="font-poetry mt-4 max-w-sm text-lg leading-relaxed text-[#E2E0DA] sm:mt-5">
            {lang === 'ar'
              ? 'تفرُّدي يَزِنُهُ قلمي ولا يُقاس'
              : 'My uniqueness is weighed by my pen, beyond measure.'}
          </p>

          <div className="my-5 h-px w-full bg-gradient-to-r from-transparent via-[#E8E6E1]/18 to-transparent" />

          <p className="font-ui text-sm leading-relaxed text-[#B6B9C4]">
            {lang === 'ar'
              ? 'للدخول إلى سِجلّ ومشاركة يومياتك مع الجميع حول العالم، يجب تسجيل الدخول بحساب Google فقط.'
              : 'To enter Sijill and share entries with everyone worldwide, please sign in with Google.'}
          </p>

          <div className="mt-6 w-full space-y-3">
            <button
              type="button"
              onClick={() => void handleGooglePopup()}
              disabled={loading || redirecting}
              className="font-ui flex h-[54px] w-full cursor-pointer items-center justify-center gap-3 rounded-xl bg-white px-5 text-[15px] font-semibold text-[#1F1F1F] transition-colors hover:bg-[#F1F1F1] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {loading || redirecting ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#1F1F1F]" />
              ) : (
                <GoogleGIcon />
              )}
              <span>
                {redirecting
                  ? lang === 'ar'
                    ? 'جاري الانتقال إلى Google...'
                    : 'Redirecting to Google...'
                  : lang === 'ar'
                  ? 'الدخول باستخدام Google'
                  : 'Continue with Google'}
              </span>
            </button>

            {inIframe ? (
              <a
                href={standaloneUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-ui flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E8E6E1]/20 bg-[#050507] px-4 text-xs font-medium text-[#D2D5DD] transition-colors hover:border-[#93A8BC] hover:text-white"
              >
                <ExternalLink className="h-4 w-4 text-[#93A8BC]" />
                <span>
                  {lang === 'ar'
                    ? 'فتح في نافذة مستقلة لتسجيل الدخول'
                    : 'Open in a new tab to sign in'}
                </span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => void handleGoogleRedirect()}
                disabled={loading || redirecting}
                className="font-ui flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E8E6E1]/20 bg-[#050507] px-4 text-xs font-medium text-[#D2D5DD] transition-colors hover:border-[#93A8BC] hover:text-white disabled:opacity-50"
              >
                <ExternalLink className="h-4 w-4 text-[#93A8BC]" />
                <span>
                  {lang === 'ar'
                    ? 'الدخول عبر إعادة توجيه Google'
                    : 'Sign in via Google redirect'}
                </span>
              </button>
            )}
          </div>

          {error && (
            <p className="font-ui mt-3 text-xs leading-relaxed text-[#D89B9B]" role="alert">
              {error}
            </p>
          )}

          <div className="font-ui mt-5 flex items-start gap-2.5 rounded-xl border border-[#93A8BC]/22 bg-[#050507]/90 p-3.5 text-start text-xs leading-relaxed text-[#C4C7D0]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#93A8BC]" />
            <span>
              {lang === 'ar'
                ? 'هويتك محمية بالكامل: لا يظهر اسمك أو بريدك الإلكتروني لأي مستخدم — يظهر بلدك فقط عند النشر العام، ومذكراتك الخاصة مشفّرة لحسابك.'
                : 'Your identity stays private: your name and email are never shown publicly — only your country appears on public posts.'}
            </span>
          </div>
        </div>
      </section>
    </main>
  );
};
