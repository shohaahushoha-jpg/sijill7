import React, { useEffect, useState } from 'react';
import { RefreshCw, Clock } from 'lucide-react';
import { Language, RestoreWindow } from '../types';
import { MEDIA } from '../lib/media';
import { formatCountdown, t } from '../lib/i18n';
import { TraceSeal } from './TraceSeal';
import { AppleEmoji } from './AppleEmoji';

interface RestoreBannerProps {
  lang: Language;
  kind: 'public' | 'private';
  restore: RestoreWindow;
  creditsLeft: number;
  onRestore: () => void;
  onExpired: () => void;
}

export const RestoreBanner: React.FC<RestoreBannerProps> = ({
  lang,
  kind,
  restore,
  creditsLeft,
  onRestore,
  onExpired,
}) => {
  const [remainingMs, setRemainingMs] = useState<number>(() => Math.max(0, restore.expiresAt - Date.now()));

  useEffect(() => {
    const tick = () => {
      const left = Math.max(0, restore.expiresAt - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        onExpired();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [restore.expiresAt, onExpired]);

  if (remainingMs <= 0) return null;

  const canRestore = creditsLeft > 0;

  return (
    <div className="noir-panel animate-fade-soft relative flex flex-col gap-2.5 overflow-hidden rounded-xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      {/* Shattered antique clock blended softly into the grace countdown backdrop */}
      <img
        src={MEDIA.clock}
        alt=""
        aria-hidden="true"
        className="blend-screen pointer-events-none absolute -end-3 top-1/2 h-28 w-28 -translate-y-1/2 object-contain opacity-25 grayscale"
      />

      <div className="relative z-10 space-y-0.5">
        <div className="font-cinema flex flex-wrap items-center gap-2 text-sm font-medium text-[#E8E6E1]">
          {kind === 'public' ? (
            <TraceSeal days={restore.savedStreak} size="sm" />
          ) : (
            <AppleEmoji emoji="🪶" size={16} white />
          )}
          <span>{t(lang, 'restoreAvailable')}</span>
          <span aria-hidden="true" className="text-[#50535D]">·</span>
          <span className="font-mono tabular-nums text-xs text-[#93A8BC]">
            {restore.savedStreak} {lang === 'ar' ? 'يوم أثَر' : 'd'}
          </span>
        </div>
        <div className="font-ui flex items-center gap-1.5 text-[11px] text-[#848791]">
          <Clock className="h-3 w-3 shrink-0 text-[#93A8BC]" />
          <span>{t(lang, 'restoreCountdownLabel')}:</span>
          <span className="font-mono tabular-nums font-medium text-[#E8E6E1]" dir="ltr">
            {formatCountdown(remainingMs)}
          </span>
        </div>
      </div>

      <div className="font-ui relative z-10 shrink-0">
        {canRestore ? (
          <button
            type="button"
            onClick={onRestore}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E8E6E1] px-3 py-1.5 text-[11px] font-semibold text-[#020203] transition-colors hover:bg-white sm:w-auto"
          >
            <RefreshCw className="h-3 w-3 shrink-0" />
            <span>{t(lang, 'restoreButton', { left: creditsLeft })}</span>
          </button>
        ) : (
          <span className="text-[11px] font-medium text-[#646872]">
            {t(lang, 'restoreExhausted')}
          </span>
        )}
      </div>
    </div>
  );
};
