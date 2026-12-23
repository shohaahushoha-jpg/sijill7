import React, { useState } from 'react';
import { X, ShieldCheck, Loader2, ExternalLink } from 'lucide-react';
import { Language } from '../types';
import { t } from '../lib/i18n';
import { MonogramS } from './MonogramS';
import {
  getAuthErrorCode,
  isEmbeddedInIframe,
  signInWithGoogle,
  signInWithGoogleRedirect,
  type SijillAuthUser,
} from '../lib/supabase';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  onSignedIn: (user: SijillAuthUser) => void;
}

const GoogleGIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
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

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  onClose,
  lang,
  onSignedIn,
}) => {
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inIframe = isEmbeddedInIframe();
  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '/';

  if (!open) return null;

  const handleClose = () => {
    setError(null);
    setLoading(false);
    setRedirecting(false);
    onClose();
  };

  const mapModalError = (code: string): string => {
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return lang === 'ar'
        ? 'تم إغلاق نافذة اختيار الحساب قبل الإكمال.'
        : 'The Google account window was closed before completing.';
    }
    if (code === 'auth/popup-blocked') {
      return lang === 'ar'
        ? inIframe
          ? 'حظر المتصفح النافذة المنبثقة داخل المعاينة. اضغط على «فتح في نافذة مستقلة» أدناه.'
          : 'حظر المتصفح نافذة Google المنبثقة. اسمح بالنوافذ المنبثقة أو استخدم إعادة التوجيه.'
        : inIframe
        ? 'Popup was blocked inside the preview. Tap "Open in a new tab" below.'
        : 'Popup was blocked. Allow popups or use redirect below.';
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return lang === 'ar'
        ? `النطاق غير مصرح في Supabase Redirect URLs: ${host}`
        : `Domain not allowed in Supabase Redirect URLs: ${host}`;
    }
    if (code === 'auth/provider-not-enabled') {
      return lang === 'ar'
        ? 'مزوّد Google غير مفعّل في لوحة Supabase Auth.'
        : 'Google provider is not enabled in Supabase Auth.';
    }
    if (code === 'auth/redirect-blocked-in-iframe') {
      return lang === 'ar'
        ? 'المعاينة المدمجة تمنع إعادة توجيه Google. افتح التطبيق في نافذة مستقلة لتسجيل الدخول.'
        : 'Embedded preview blocks Google redirects. Open the app in a new tab to sign in.';
    }
    return lang === 'ar'
      ? `تعذّر إتمام تسجيل الدخول${code ? ` (${code})` : ''}.`
      : `Could not complete sign-in${code ? ` (${code})` : ''}.`;
  };

  const handlePopupClick = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInWithGoogle();
      if (result.status === 'signed_in') {
        onSignedIn(result.user);
        handleClose();
      }
    } catch (err) {
      setError(mapModalError(getAuthErrorCode(err)));
    } finally {
      setLoading(false);
    }
  };

  const handleRedirectClick = async () => {
    setError(null);
    setRedirecting(true);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setRedirecting(false);
      setError(mapModalError(getAuthErrorCode(err)));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'googleOnlyTitle')}
    >
      <div className="noir-panel animate-fade-soft relative w-full max-w-sm overflow-hidden rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MonogramS size={26} />
            <h2 className="text-base font-semibold text-[#E8E6E1]">{t(lang, 'googleOnlyTitle')}</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t(lang, 'close')}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/14 text-[#848791] transition-colors hover:bg-[#111216] hover:text-[#E8E6E1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#A3A6B0]">
          {t(lang, 'googleOnlyDesc')}
        </p>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={() => void handlePopupClick()}
            disabled={loading || redirecting}
            className="flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-white px-4 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F1F1F1] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading || redirecting ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#1F1F1F]" />
            ) : (
              <GoogleGIcon />
            )}
            <span>
              {redirecting
                ? lang === 'ar'
                  ? 'جاري الانتقال إلى Google...'
                  : 'Redirecting to Google...'
                : t(lang, 'googleSignInBtn')}
            </span>
          </button>

          {inIframe ? (
            <a
              href={standaloneUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#E8E6E1]/16 bg-[#050507] px-3 text-[11px] font-medium text-[#B8BAC2] transition-colors hover:border-[#93A8BC] hover:text-[#E8E6E1]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#93A8BC]" />
              <span>
                {lang === 'ar'
                  ? 'فتح في نافذة مستقلة لتسجيل الدخول'
                  : 'Open in a new tab to sign in'}
              </span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => void handleRedirectClick()}
              disabled={loading || redirecting}
              className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E8E6E1]/16 bg-[#050507] px-3 text-[11px] font-medium text-[#B8BAC2] transition-colors hover:border-[#93A8BC] hover:text-[#E8E6E1] disabled:opacity-50"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#93A8BC]" />
              <span>{t(lang, 'redirectSignInBtn')}</span>
            </button>
          )}
        </div>

        {error && (
          <p className="mt-3 text-xs leading-relaxed text-[#D89B9B]" role="alert">
            {error}
          </p>
        )}

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#93A8BC]/22 bg-[#050507] p-3 text-xs leading-relaxed text-[#C5C7CE]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#93A8BC]" />
          <span>{t(lang, 'googlePendingNotice')}</span>
        </div>
      </div>
    </div>
  );
};
