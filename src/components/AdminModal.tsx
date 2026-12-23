import React, { useState } from 'react';
import { X, Trash2, Shield, RotateCcw } from 'lucide-react';
import { Language, PublicPost } from '../types';
import { formatBilingualCountry } from '../lib/countries';
import { formatRelativeTime, t } from '../lib/i18n';
import { TraceSeal } from './TraceSeal';
import { AppleFlag, AppleText } from './AppleEmoji';

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  posts: PublicPost[];
  onDeletePost: (postId: string) => void;
  onResetDemoData: () => void;
}

const ADMIN_PASSCODE = '1234';

export const AdminModal: React.FC<AdminModalProps> = ({
  open,
  onClose,
  lang,
  posts,
  onDeletePost,
  onResetDemoData,
}) => {
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const totalComments = posts.reduce((sum, p) => sum + p.comments.length, 0);

  const handleClose = () => {
    setPassword('');
    setError(null);
    onClose();
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === ADMIN_PASSCODE) {
      setUnlocked(true);
      setError(null);
      setPassword('');
    } else {
      setError(t(lang, 'adminWrongPass'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'adminTitle')}
    >
      <div className="noir-panel animate-fade-soft flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E8E6E1]/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#93A8BC]" />
            <h2 className="font-display text-base text-[#E8E6E1]">{t(lang, 'adminTitle')}</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={t(lang, 'close')}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/14 text-[#848791] transition-colors hover:bg-[#111216] hover:text-[#E8E6E1]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {!unlocked ? (
          <form onSubmit={handleUnlock} className="font-ui space-y-3.5 p-5">
            <p className="font-cinema text-xs text-[#848791]">{t(lang, 'adminPassPrompt')}</p>
            <div>
              <label className="mb-1.5 block text-[11px] text-[#D2D4DC]">{t(lang, 'adminPassLabel')}</label>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                autoFocus
                className="h-9 w-full rounded-lg border border-[#E8E6E1]/16 bg-[#020203] px-3 text-xs text-[#E8E6E1] focus:border-[#93A8BC] focus:outline-none"
                placeholder="••••"
              />
            </div>
            {error && <p className="text-[11px] font-medium text-[#D89B9B]">{error}</p>}
            <button
              type="submit"
              className="w-full cursor-pointer rounded-lg bg-[#E8E6E1] px-3.5 py-2 text-xs font-semibold text-[#020203] transition-colors hover:bg-white"
            >
              {t(lang, 'adminUnlock')}
            </button>
          </form>
        ) : (
          <div className="font-ui flex min-h-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E6E1]/10 px-5 py-3">
              <div className="flex items-center gap-5 text-[11px] text-[#848791]">
                <div>
                  <span>{t(lang, 'adminStatsPosts')}: </span>
                  <span className="font-mono font-semibold tabular-nums text-[#E8E6E1]">
                    {posts.length}
                  </span>
                </div>
                <div>
                  <span>{t(lang, 'adminStatsComments')}: </span>
                  <span className="font-mono font-semibold tabular-nums text-[#E8E6E1]">
                    {totalComments}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onResetDemoData}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/16 bg-[#020203] px-2.5 py-1 text-[11px] font-medium text-[#D2D4DC] hover:border-[#93A8BC]/50"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t(lang, 'adminResetDemo')}</span>
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {posts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-[#E8E6E1]/12 bg-[#020203]/85 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#848791]">
                      <AppleFlag code={p.countryCode} flag={p.countryFlag} size={14} />
                      <span dir="auto">
                        {formatBilingualCountry({
                          nameAr: p.countryNameAr,
                          nameEn: p.countryNameEn,
                        })}
                      </span>
                      <span aria-hidden="true" className="text-[#3C3F49]">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E8E6E1]">
                        <TraceSeal days={p.streakCount} size="sm" />
                        <span>{p.streakCount}</span>
                      </span>
                      <span aria-hidden="true" className="text-[#3C3F49]">·</span>
                      <span>{formatRelativeTime(p.createdAt, lang)}</span>
                    </div>
                    <p className="font-cinema mt-1 line-clamp-2 text-xs text-[#DCDBD5]">
                      <AppleText text={p.content} emojiSize={15} />
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeletePost(p.id)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[#3B2626] bg-[#140B0B] px-2.5 py-1 text-[11px] font-medium text-[#D89B9B] transition-colors hover:bg-[#1E1010]"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{t(lang, 'adminDeletePost')}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
