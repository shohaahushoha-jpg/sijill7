import React from 'react';
import { X, Download, Copy, ExternalLink } from 'lucide-react';
import { CountryInfo, Language } from '../types';
import { formatBilingualCountry } from '../lib/countries';
import { MEDIA } from '../lib/media';
import { t } from '../lib/i18n';
import { MonogramS } from './MonogramS';
import { TraceSeal, getTraceTierLabel } from './TraceSeal';
import { AppleFlag } from './AppleEmoji';

interface ShareCardModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  rank?: number;
  streakCount: number;
  country: CountryInfo;
  onCopied: () => void;
}

export const ShareCardModal: React.FC<ShareCardModalProps> = ({
  open,
  onClose,
  lang,
  rank,
  streakCount,
  country,
  onCopied,
}) => {
  if (!open) return null;

  const bilingualCountry = formatBilingualCountry(country);
  const tierLabelAr = getTraceTierLabel(streakCount, 'ar');
  const tierLabelEn = getTraceTierLabel(streakCount, 'en');
  const tierDisplay = lang === 'ar' ? `${tierLabelAr} · ${tierLabelEn}` : `${tierLabelEn} · ${tierLabelAr}`;

  const shareText =
    lang === 'ar'
      ? `أُوثّق أيامي في سِجلّ — ${streakCount} يوم أثَر (${tierLabelAr}${rank ? ` ✦ المركز #${rank}` : ''}) ${country.flag} ${bilingualCountry}`
      : `Recording my daily Trace on Sijill — ${streakCount} days (${tierLabelEn}${rank ? ` ✦ Rank #${rank}` : ''}) ${country.flag} ${bilingualCountry}`;

  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      onCopied();
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadPng = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 675;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#020203';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const glow = ctx.createRadialGradient(900, 340, 12, 900, 340, 310);
    glow.addColorStop(0, 'rgba(232, 230, 225, 0.14)');
    glow.addColorStop(0.45, 'rgba(147, 168, 188, 0.08)');
    glow.addColorStop(1, 'rgba(2, 2, 3, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pad = 42;
    ctx.fillStyle = '#07070A';
    ctx.strokeStyle = 'rgba(232, 230, 225, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2, 20);
    ctx.fill();
    ctx.stroke();

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = src;
      });

    const [starsImg, traceImg, logoImg] = await Promise.all([
      loadImg(MEDIA.halftoneStars),
      loadImg(streakCount >= 50 ? MEDIA.sigil : MEDIA.infinity),
      loadImg(MEDIA.brandLogo),
    ]);

    if (starsImg) {
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(starsImg, pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);
      ctx.restore();
    }

    if (traceImg) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const box = streakCount >= 50 ? 260 : 290;
      ctx.drawImage(traceImg, 805, 195, box, box);
      ctx.restore();
    }

    if (logoImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(124, 128, 22, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(logoImg, 96, 100, 56, 56);
      ctx.restore();
    }

    ctx.fillStyle = '#E8E6E1';
    ctx.font = '600 30px "Plus Jakarta Sans", "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText('SIJILL  |  سِجلّ', 158, 138);

    ctx.fillStyle = '#848791';
    ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`DAILY TRACE  ·  ${tierLabelEn.toUpperCase()}`, 106, 265);

    if (rank) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 106px "JetBrains Mono", monospace';
      ctx.fillText(`#${rank}`, 102, 386);

      ctx.fillStyle = '#E8E6E1';
      ctx.font = '700 76px "JetBrains Mono", monospace';
      ctx.fillText(`${streakCount}d`, 480, 376);
      ctx.fillStyle = '#93A8BC';
      ctx.font = '500 20px "Plus Jakarta Sans", "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(tierDisplay, 480, 416);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 108px "JetBrains Mono", monospace';
      ctx.fillText(`${streakCount}d`, 102, 386);
      ctx.fillStyle = '#93A8BC';
      ctx.font = '500 24px "Plus Jakarta Sans", "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(tierDisplay, 106, 434);
    }

    ctx.strokeStyle = '#1D1F26';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(106, 488);
    ctx.lineTo(1094, 488);
    ctx.stroke();

    ctx.fillStyle = '#E8E6E1';
    ctx.font = '500 21px "Plus Jakarta Sans", "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(`${country.flag}  ${bilingualCountry}`, 106, 540);

    ctx.fillStyle = '#5C5F69';
    ctx.font = '400 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Shadow & Paper · Zero Ads', 870, 540);

    const link = document.createElement('a');
    link.download = `sijill-trace-${streakCount}d.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'shareRankTitle')}
    >
      <div className="noir-panel animate-fade-soft w-full max-w-md rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3 className="font-display text-lg text-[#E8E6E1]">{t(lang, 'shareRankTitle')}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/15 text-[#848791] hover:bg-[#111216] hover:text-[#E8E6E1]"
            aria-label={t(lang, 'close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Crisp static atmospheric preview card (zero lag on open) */}
        <div className="relative overflow-hidden rounded-xl border border-[#E8E6E1]/20 bg-[#020203] p-5">
          <img
            src={MEDIA.halftoneStars}
            alt=""
            className="blend-screen pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.16]"
          />
          <img
            src={MEDIA.sigil}
            alt=""
            className="blend-screen pointer-events-none absolute -end-6 -bottom-6 h-32 w-32 object-contain opacity-[0.18]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#020203]/45 via-transparent to-[#020203]/70" />

          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MonogramS size={26} />
              <span className="font-display text-sm tracking-wider text-[#E8E6E1]">Sijill | سِجلّ</span>
            </div>
            <AppleFlag code={country.code} flag={country.flag} size={20} />
          </div>

          <div className="relative z-10 mt-6 flex items-end justify-between gap-4">
            {rank ? (
              <>
                <div>
                  <div className="font-ui text-[11px] text-[#848791]">{t(lang, 'rank')}</div>
                  <div className="font-mono tabular-nums mt-0.5 text-4xl font-bold text-[#E8E6E1]" dir="ltr">
                    #{rank}
                  </div>
                </div>
                <div className="text-end">
                  <div className="font-ui text-[11px] text-[#93A8BC]">{getTraceTierLabel(streakCount, lang)}</div>
                  <div className="mt-0.5 flex items-center justify-end gap-2 font-mono tabular-nums text-3xl font-bold text-[#E8E6E1]" dir="ltr">
                    <span>{streakCount}</span>
                    <TraceSeal days={streakCount} size="lg" />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="font-ui text-[11px] text-[#93A8BC]">{getTraceTierLabel(streakCount, lang)}</div>
                  <div className="mt-0.5 flex items-center gap-2 font-mono tabular-nums text-4xl font-bold text-[#E8E6E1]" dir="ltr">
                    <span>{streakCount}</span>
                    <TraceSeal days={streakCount} size="lg" />
                  </div>
                </div>
                <div className="font-ui text-end text-[11px] text-[#848791]">
                  {lang === 'ar' ? 'أثَر يومي' : 'Daily Trace'}
                </div>
              </>
            )}
          </div>

          <div className="relative z-10 mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E6E1]/12 pt-3 text-[11px] text-[#9C9EA8]">
            <span className="font-cinema inline-flex items-center gap-1.5 text-xs">
              <AppleFlag code={country.code} flag={country.flag} size={15} />
              <span>{bilingualCountry}</span>
            </span>
            <span className="font-ui">{lang === 'ar' ? 'هوية سرية' : 'Private'}</span>
          </div>
        </div>

        <div className="font-ui mt-4 grid grid-cols-3 gap-2">
          <a
            href={xUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E8E6E1] px-3 py-2 text-[11px] font-semibold text-[#020203] hover:bg-white"
          >
            <ExternalLink className="h-3 w-3 shrink-0" />
            <span>X</span>
          </a>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/16 bg-[#0C0D11] px-3 py-2 text-[11px] font-medium text-[#E8E6E1] hover:border-[#E8E6E1]/40"
          >
            <Download className="h-3 w-3 shrink-0" />
            <span>{t(lang, 'downloadCard')}</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/16 bg-[#0C0D11] px-3 py-2 text-[11px] font-medium text-[#E8E6E1] hover:border-[#E8E6E1]/40"
          >
            <Copy className="h-3 w-3 shrink-0" />
            <span>{t(lang, 'copyShareText')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
