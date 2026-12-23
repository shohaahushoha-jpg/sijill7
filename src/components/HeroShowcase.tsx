import React, { useState } from 'react';
import { Pause, Play, Share2 } from 'lucide-react';
import { Language } from '../types';
import { MEDIA } from '../lib/media';
import { t } from '../lib/i18n';
import { MonogramS } from './MonogramS';
import { TraceSeal, getTraceTierLabel } from './TraceSeal';
import { AppleEmoji } from './AppleEmoji';
import { AmbientVideo } from './AmbientVideo';

interface HeroShowcaseProps {
  lang: Language;
  streakDays: number;
  privateStreakDays: number;
  onShareClick: () => void;
  onGoDiary: () => void;
}

/**
 * First-viewport melancholic cinema header with a continuously looping
 * hardware-accelerated blossom video that never pauses on scroll.
 */
export const HeroShowcase: React.FC<HeroShowcaseProps> = ({
  lang,
  streakDays,
  privateStreakDays,
  onShareClick,
  onGoDiary,
}) => {
  const [userPaused, setUserPaused] = useState(false);

  const togglePlayback = () => {
    setUserPaused((prev) => !prev);
  };

  return (
      <section className="gpu-layer isolate relative overflow-hidden rounded-2xl border border-[#E8E6E1]/12 bg-[#020203]">
      {/* Continuous seamless RAM-cached looping blossom petals video */}
      <AmbientVideo
        src={MEDIA.blossomVideo}
        poster={MEDIA.blossomPoster}
        paused={userPaused}
        preload="auto"
        className="absolute inset-0 h-full w-full object-cover opacity-65"
      />


      {/* Subtle star-dust veil blended into upper tree canopy */}
      <img
        src={MEDIA.halftoneStars}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="blend-screen pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.07]"
      />

      {/* Crisp atmospheric scrim */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#020203]/40 via-[#020203]/48 to-[#020203]/96" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#020203]/80 via-transparent to-[#020203]/72" />

      {/* Delicate architectural corner frame ticks (special noir cinema touch) */}
      <span aria-hidden="true" className="pointer-events-none absolute top-2.5 start-2.5 z-10 h-3 w-3 border-t border-s border-[#E8E6E1]/28" />
      <span aria-hidden="true" className="pointer-events-none absolute top-2.5 end-2.5 z-10 h-3 w-3 border-t border-e border-[#E8E6E1]/28" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 start-2.5 z-10 h-3 w-3 border-b border-s border-[#E8E6E1]/22" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-2.5 end-2.5 z-10 h-3 w-3 border-b border-e border-[#E8E6E1]/22" />

      {/* Larger floating silhouette harmonized softly into the smoky tree tone — zero halo, zero box */}
      <img
        src={MEDIA.brushArc}
        alt=""
        aria-hidden="true"
        decoding="async"
        className={`gpu-layer blend-screen animate-soul-float pointer-events-none absolute top-0 left-[26%] z-10 h-28 w-auto object-contain opacity-[0.6] grayscale sm:top-1 sm:left-[28%] sm:h-36 md:h-40 ${
          userPaused ? 'rain-paused' : ''
        }`}
        style={{
          maskImage: 'radial-gradient(ellipse 84% 82% at 50% 50%, black 48%, transparent 96%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 84% 82% at 50% 50%, black 48%, transparent 96%)',
        }}
      />

      {/* Luminous butterfly hovering quietly above the tree canopy */}
      <img
        src={MEDIA.butterfly}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="blend-screen pointer-events-none absolute -top-1 end-2 z-10 h-24 w-24 object-contain opacity-80 sm:end-5 sm:h-32 sm:w-32"
      />

      {/* Faint antique shattered clock tucked behind bottom-start */}
      <img
        src={MEDIA.clock}
        alt=""
        aria-hidden="true"
        decoding="async"
        className="blend-screen pointer-events-none absolute -bottom-10 start-4 h-28 w-28 object-contain opacity-[0.16] sm:h-36 sm:w-36"
      />

      {/* Subtle motion toggle */}
      <button
        type="button"
        onClick={togglePlayback}
        aria-label={userPaused ? t(lang, 'playMotion') : t(lang, 'pauseMotion')}
        title={userPaused ? t(lang, 'playMotion') : t(lang, 'pauseMotion')}
        className="font-ui absolute top-3.5 start-3.5 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E8E6E1]/20 bg-[#020203]/80 text-[#E8E6E1]/85 transition-colors hover:border-[#E8E6E1]/55 hover:text-[#FFFFFF]"
      >
        {userPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
      </button>

      {/* Hero content (balanced space so the larger floating figure sits unobstructed among the rain & branches) */}
      <div className="relative z-10 flex flex-col gap-4 px-5 pt-24 pb-5 sm:px-6 sm:pt-28 sm:pb-6">
        <div className="max-w-md space-y-2.5">
          <div className="flex items-center gap-3">
            <MonogramS size={44} className="shrink-0" />
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2.5">
                <h1 className="font-display text-lg font-medium leading-none text-[#F2F0EB] sm:text-xl">
                  {lang === 'ar' ? 'سِجلّ' : 'Sijill'}
                </h1>
                {/* Two delicate parallel white lines separating Arabic & English site names */}
                <span aria-hidden="true" className="flex flex-col gap-[3px]">
                  <span className="h-px w-8 bg-white/85" />
                  <span className="h-px w-5 bg-white/60" />
                </span>
                <span
                  dir="ltr"
                  className="font-ui text-[11px] font-medium tracking-[0.28em] text-[#E8E6E1]/90 uppercase sm:text-xs"
                >
                  {lang === 'ar' ? 'SIJILL' : 'سِجلّ'}
                </span>
              </div>
              <div className="font-ui text-[10px] tracking-[0.22em] text-[#93A8BC]/85 uppercase">
                {lang === 'ar' ? 'SHADOWS & PAPER' : 'الظلال والورق'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="h-px w-10 bg-gradient-to-r from-[#E8E6E1]/55 to-transparent" />
            <span className="h-1 w-1 rotate-45 bg-[#E8E6E1]/65" />
            <span className="h-px w-16 bg-gradient-to-l from-[#E8E6E1]/40 to-transparent" />
          </div>

          <p className="font-poetry text-sm sm:text-base leading-relaxed text-[#D8D4CD]/92 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            {lang === 'ar'
              ? 'تفرُّدي يَزِنُهُ قلمي ولا يُقاس'
              : 'My uniqueness is weighed by my pen, beyond measure.'}
          </p>
        </div>

        {/* Fine lunar horizon line separating the tree scene from controls */}
        <div className="h-px w-full bg-gradient-to-r from-transparent via-[#E8E6E1]/20 to-transparent" />

        {/* Minimal unlit Trace readout + actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-2.5 rounded-xl border border-[#E8E6E1]/14 bg-[#020203]/85 px-3 py-1.5"
              title={getTraceTierLabel(streakDays, lang)}
            >
              <TraceSeal days={streakDays} size="md" />
              <div className="leading-tight">
                <div className="font-mono tabular-nums text-sm font-semibold text-[#E8E6E1]">
                  {streakDays}
                </div>
                <div className="font-ui text-[10px] text-[#848791]">
                  {getTraceTierLabel(streakDays, lang)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onGoDiary}
              className="font-ui inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/20 bg-[#020203]/85 px-3 text-xs font-medium text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/55"
            >
              <AppleEmoji emoji="🪶" size={15} white />
              <span>{t(lang, 'navDiary')}</span>
              <span className="font-mono tabular-nums text-[10px] text-[#93A8BC]">
                {privateStreakDays}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onShareClick}
            className="font-ui inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E8E6E1] px-3.5 text-xs font-semibold text-[#020203] transition-colors hover:bg-white"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{t(lang, 'shareStreakBtn')}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
