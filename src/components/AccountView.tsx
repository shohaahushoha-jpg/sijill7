import React, { useRef, useState } from 'react';
import { Trash2, Upload, MapPin, RefreshCw, LogOut, Lock, Star, PenLine, Download, ShieldCheck, KeyRound } from 'lucide-react';
import { CountryInfo, Language, PrivateDiaryEntry, PublicPost, UserProfile } from '../types';
import { COUNTRIES, formatBilingualCountry, getCountryDisplayName } from '../lib/countries';
import { MEDIA } from '../lib/media';
import { formatFullDate, formatRelativeTime, t } from '../lib/i18n';
import { AvatarBadge } from './AvatarBadge';
import { TraceSeal } from './TraceSeal';
import { AppleEmoji, AppleFlag, AppleText } from './AppleEmoji';
import { AmbientVideo } from './AmbientVideo';

interface AccountViewProps {
  lang: Language;
  profile: UserProfile;
  myPosts: PublicPost[];
  privateEntries: PrivateDiaryEntry[];
  onUpdateAvatarCustom: (dataUrl: string | null) => void;
  onUpdateCountry: (country: CountryInfo) => void;
  onUpdateDiaryAuthorName: (name: string) => void;
  onAutoDetectCountry: () => Promise<void>;
  onExportBackup: () => void | Promise<void>;
  onImportBackup: (file: File) => void | Promise<void>;
  onDeletePublicPost: (postId: string) => void;
  onDeletePrivateEntry: (entryId: string) => void;
  onSimulateMissedDay: () => void;
  onSimulateExpire: () => void;
  onOpenSignIn: () => void;
  onSignOut: () => void;
  onJumpToDiary: () => void;
}

type AccountTab = 'settings' | 'public' | 'private';

export const AccountView: React.FC<AccountViewProps> = ({
  lang,
  profile,
  myPosts,
  privateEntries,
  onUpdateAvatarCustom,
  onUpdateCountry,
  onUpdateDiaryAuthorName,
  onAutoDetectCountry,
  onExportBackup,
  onImportBackup,
  onDeletePublicPost,
  onDeletePrivateEntry,
  onSimulateMissedDay,
  onSimulateExpire,
  onOpenSignIn,
  onSignOut,
  onJumpToDiary,
}) => {
  const [subTab, setSubTab] = useState<AccountTab>('settings');
  const [detecting, setDetecting] = useState(false);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [confirmDeleteEntryId, setConfirmDeleteEntryId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const lockedCount = privateEntries.filter((e) => Boolean(e.passwordHash)).length;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        onUpdateAvatarCustom(canvas.toDataURL('image/jpeg', 0.84));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAutoDetect = async () => {
    setDetecting(true);
    try {
      await onAutoDetectCountry();
    } finally {
      setDetecting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      {/* Atmospheric Header with Eclipse video (auto-pauses offscreen for 60fps smoothness) */}
      <div className="isolate relative flex min-h-[112px] flex-wrap items-center justify-between gap-3 overflow-hidden rounded-2xl border border-[#E8E6E1]/14 bg-[#020203] p-5">
        <AmbientVideo
          src={MEDIA.eclipseDuelVideo}
          poster={MEDIA.eclipsePoster}
          preload="auto"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <img
          src={MEDIA.sigil}
          alt=""
          aria-hidden="true"
          className="blend-screen pointer-events-none absolute -end-6 top-1/2 h-28 w-28 -translate-y-1/2 object-contain opacity-[0.16]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#020203]/88 via-[#020203]/56 to-[#020203]/86" />

        <div className="relative z-10 flex items-center gap-3">
          <AvatarBadge
            presetId={profile.avatarPresetId}
            customDataUrl={profile.avatarCustomDataUrl}
            size="lg"
          />
          <div>
            <h1 className="font-display text-lg text-[#E8E6E1]">{t(lang, 'accountTitle')}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#848791]">
              <AppleFlag code={profile.country.code} flag={profile.country.flag} size={15} />
              <span className="font-cinema text-[#E8E6E1]" dir="auto">{formatBilingualCountry(profile.country)}</span>
              <span aria-hidden="true" className="text-[#3C3F49]">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E8E6E1]">
                <TraceSeal days={profile.streaks.publicStreak} size="xs" />
                <span>{profile.streaks.publicStreak}</span>
              </span>
              <span aria-hidden="true" className="text-[#3C3F49]">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E8E6E1]">
                <AppleEmoji emoji="🪶" size={14} white />
                <span>{profile.streaks.privateStreak}</span>
              </span>
            </div>
            {profile.isSignedIn && profile.localAccountLabel && (
              <p className="font-ui mt-0.5 text-[10px] text-[#93A8BC]">{profile.localAccountLabel}</p>
            )}
          </div>
        </div>

        <div className="font-ui relative z-10 flex shrink-0 items-center gap-1.5">
          {profile.isSignedIn ? (
            <>
              <button
                type="button"
                onClick={onOpenSignIn}
                className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[#93A8BC]/35 bg-[#020203]/80 px-2.5 text-[11px] font-medium text-[#E8E6E1] hover:border-[#E8E6E1]/60"
              >
                {t(lang, 'switchAccountBtn')}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8E6E1]/18 bg-[#020203]/80 px-3 text-[11px] font-medium text-[#E8E6E1] hover:border-[#E8E6E1]/50"
              >
                <LogOut className="h-3 w-3" />
                <span>{t(lang, 'signOut')}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="inline-flex h-8 cursor-pointer items-center rounded-lg bg-[#E8E6E1] px-3 text-[11px] font-semibold text-[#020203] hover:bg-white"
            >
              {t(lang, 'signIn')}
            </button>
          )}
        </div>
      </div>

      {/* Compact Sub-tabs */}
      <div className="flex items-center gap-1 rounded-lg border border-[#1A1D24] bg-[#0A0B0F] p-1">
        {(['settings', 'public', 'private'] as AccountTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSubTab(tab)}
            className={`flex-1 cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              subTab === tab ? 'bg-[#FFFFFF] text-[#040406]' : 'text-[#98A0AE] hover:text-[#FFFFFF]'
            }`}
          >
            {tab === 'settings'
              ? t(lang, 'tabOverview')
              : tab === 'public'
              ? `${t(lang, 'tabHistoryPublic')} (${myPosts.length})`
              : `${t(lang, 'tabHistoryPrivate')} (${privateEntries.length})`}
          </button>
        ))}
      </div>

      {subTab === 'settings' && (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {/* Gallery-only Profile Photo (NO preset avatars) */}
          <section className="flex flex-col justify-between rounded-xl border border-[#1A1D24] bg-[#0A0B0F] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <AvatarBadge customDataUrl={profile.avatarCustomDataUrl} size="lg" />
                <div>
                  <h2 className="text-xs font-semibold text-[#FFFFFF]">{t(lang, 'avatarSectionTitle')}</h2>
                  <p className="mt-0.5 text-[11px] text-[#848791]">{t(lang, 'avatarGalleryOnlyHint')}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#E8E6E1] px-3 text-xs font-semibold text-[#020203] hover:bg-white"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{t(lang, 'uploadPhoto')}</span>
                </button>
                {profile.avatarCustomDataUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateAvatarCustom(null)}
                    className="h-9 cursor-pointer rounded-lg border border-[#3B2626] bg-[#140B0B] px-3 text-xs text-[#D89B9B] hover:bg-[#1E1010]"
                  >
                    {t(lang, 'removePhoto')}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Owner Name on every Private Diary sheet */}
          <section className="noir-panel flex flex-col justify-between rounded-xl p-4">
            <div className="flex items-center gap-1.5">
              <PenLine className="h-3.5 w-3.5 text-[#93A8BC]" />
              <h2 className="font-ui text-xs font-semibold text-[#E8E6E1]">{t(lang, 'diaryAuthorLabel')}</h2>
            </div>
            <p className="font-cinema mt-1 text-xs text-[#848791]">
              {lang === 'ar'
                ? 'يُطبع هذا الاسم على كل ورقة من أوراق مذكراتك الخاصة فقط ولا يظهر في العام.'
                : 'Printed on every sheet of your private diary only — never shown publicly.'}
            </p>
            <input
              type="text"
              maxLength={40}
              value={profile.diaryAuthorName || ''}
              onChange={(e) => onUpdateDiaryAuthorName(e.target.value)}
              placeholder={t(lang, 'diaryAuthorPlaceholder')}
              className="font-display mt-3 h-9 w-full rounded-lg border border-[#E8E6E1]/16 bg-[#020203] px-3 text-sm text-[#E8E6E1] placeholder-[#4A4D56] focus:border-[#93A8BC] focus:outline-none"
            />
          </section>

          {/* Privacy, Optional Entry Lock Shortcut & Local Backup Export/Import */}
          <section className="noir-panel flex flex-col justify-between rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#93A8BC]" />
                <h2 className="text-xs font-semibold text-[#E8E6E1]">
                  {t(lang, 'privacyBackupTitle')}
                </h2>
              </div>
              <span className="font-mono text-[10.5px] text-[#93A8BC]">
                {lockedCount}/{privateEntries.length}{' '}
                {lang === 'ar' ? 'ورقة مقفلة' : 'locked'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#848791]">
              {t(lang, 'privacyBackupDesc')}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void onExportBackup()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#E8E6E1] px-3 text-xs font-semibold text-[#020203] hover:bg-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t(lang, 'exportBackupBtn')}</span>
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onImportBackup(file);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8E6E1]/18 bg-[#020203] px-3 text-xs font-medium text-[#E8E6E1] hover:border-[#93A8BC]"
              >
                <Upload className="h-3.5 w-3.5 text-[#93A8BC]" />
                <span>{t(lang, 'importBackupBtn')}</span>
              </button>

              <button
                type="button"
                onClick={onJumpToDiary}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8E6E1]/18 bg-[#020203] px-3 text-xs font-medium text-[#E8E6E1] hover:border-[#93A8BC]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#93A8BC]" />
                <span>{t(lang, 'diaryEntryLockTitle')}</span>
              </button>
            </div>
          </section>

          {/* Country */}
          <section className="flex flex-col justify-between rounded-xl border border-[#1A1D24] bg-[#0A0B0F] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#FFFFFF]">{t(lang, 'countrySectionTitle')}</h2>
              <button
                type="button"
                onClick={handleAutoDetect}
                disabled={detecting}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#1A1D24] bg-[#040406] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:border-[#343A47] disabled:opacity-50"
              >
                <MapPin className="h-3 w-3" />
                <span>{detecting ? t(lang, 'detectingCountry') : t(lang, 'autoDetectCountry')}</span>
              </button>
            </div>
            <select
              value={profile.country.code}
              onChange={(e) => {
                const found = COUNTRIES.find((c) => c.code === e.target.value);
                if (found) onUpdateCountry(found);
              }}
              className="mt-2.5 h-9 w-full rounded-lg border border-[#E8E6E1]/16 bg-[#020203] px-3 text-xs text-[#E8E6E1] focus:border-[#93A8BC] focus:outline-none"
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag}  {c.nameAr} || {c.nameEn}
                </option>
              ))}
            </select>
          </section>

          {/* Restore Credits with blended shattered clock */}
          <section className="noir-panel relative overflow-hidden rounded-xl p-4 md:col-span-2">
            <img
              src={MEDIA.clock}
              alt=""
              aria-hidden="true"
              className="blend-screen pointer-events-none absolute -end-6 -bottom-8 h-32 w-32 object-contain opacity-[0.14] grayscale"
            />
            <div className="relative z-10 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-ui text-xs font-semibold text-[#E8E6E1]">{t(lang, 'restoreCreditsTitle')}</h2>
                <p className="font-cinema mt-0.5 text-xs text-[#848791]">{t(lang, 'restoreCreditsDesc')}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1 font-mono tabular-nums text-sm font-semibold text-[#93A8BC]">
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{profile.streaks.restoresRemaining}/3</span>
              </div>
            </div>

            <div className="font-ui relative z-10 mt-3 flex flex-wrap gap-2 border-t border-[#E8E6E1]/10 pt-3">
              <button
                type="button"
                onClick={onSimulateMissedDay}
                className="cursor-pointer rounded-md border border-[#E8E6E1]/14 bg-[#020203] px-3 py-1.5 text-[11px] text-[#D2D4DC] hover:border-[#E8E6E1]/40"
              >
                {t(lang, 'simulateRiskBtn')}
              </button>
              {profile.streaks.publicRestore && (
                <button
                  type="button"
                  onClick={onSimulateExpire}
                  className="cursor-pointer rounded-md border border-[#3B2626] bg-[#140B0B] px-3 py-1.5 text-[11px] text-[#D89B9B] hover:bg-[#1E1010]"
                >
                  {t(lang, 'simulateExpireBtn')}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {subTab === 'public' && (
        <div>
          {myPosts.length === 0 ? (
            <div className="rounded-xl border border-[#1A1D24] bg-[#0A0B0F] p-8 text-center text-xs text-[#98A0AE]">
              {t(lang, 'noMyPublicPosts')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {myPosts.map((post) => (
              <article key={post.id} className="rounded-xl border border-[#1A1D24] bg-[#0A0B0F] p-3.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#98A0AE]">
                  <div className="flex items-center gap-1.5">
                    <AppleFlag code={post.countryCode} flag={post.countryFlag} size={14} />
                    <span>{getCountryDisplayName({ code: post.countryCode, nameAr: post.countryNameAr, nameEn: post.countryNameEn }, lang)}</span>
                    <span aria-hidden="true" className="text-[#343A47]">·</span>
                    <span>{formatRelativeTime(post.createdAt, lang)}</span>
                    <span aria-hidden="true" className="text-[#343A47]">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#F5F6F8]">
                      <TraceSeal days={post.streakCount} size="xs" />
                      <span>{post.streakCount}</span>
                    </span>
                  </div>
                  {confirmDeletePostId === post.id ? (
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => { onDeletePublicPost(post.id); setConfirmDeletePostId(null); }} className="cursor-pointer font-medium text-[#FCA5A5]">
                        {t(lang, 'confirmDelete')}
                      </button>
                      <button type="button" onClick={() => setConfirmDeletePostId(null)} className="cursor-pointer text-[#646C7A]">
                        {t(lang, 'cancel')}
                      </button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setConfirmDeletePostId(post.id)} className="cursor-pointer text-[#646C7A] hover:text-[#FCA5A5]">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#F5F6F8]">
                  <AppleText text={post.content} emojiSize={16} />
                </p>
                {post.imageDataUrl && (
                  <div className="mt-2.5 overflow-hidden rounded-lg border border-[#E8E6E1]/14 bg-[#020203]">
                    <img
                      src={post.imageDataUrl}
                      alt=""
                      loading="lazy"
                      className="max-h-56 w-full object-cover"
                    />
                  </div>
                )}
              </article>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'private' && (
        <div>
          {privateEntries.length === 0 ? (
            <div className="noir-panel font-cinema rounded-xl p-8 text-center text-xs text-[#848791]">
              {t(lang, 'noDiaryYet')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {privateEntries.map((entry) => {
              const isLocked = Boolean(entry.passwordHash);
              return (
                <article key={entry.id} className="noir-panel rounded-xl p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isLocked && <Lock className="h-3 w-3 text-[#93A8BC]" />}
                        {entry.isImportant && <Star className="h-3 w-3 text-[#93A8BC]" fill="#93A8BC" />}
                        <h3 className="text-xs font-bold text-[#FFFFFF]">
                          <AppleText text={entry.title} emojiSize={15} />
                        </h3>
                      </div>
                      <time dateTime={entry.createdAt} className="mt-0.5 block text-[10.5px] text-[#98A0AE]">
                        {formatFullDate(new Date(entry.createdAt), lang)}
                      </time>
                    </div>
                    {confirmDeleteEntryId === entry.id ? (
                      <div className="flex items-center gap-2 text-[11px]">
                        <button type="button" onClick={() => { onDeletePrivateEntry(entry.id); setConfirmDeleteEntryId(null); }} className="cursor-pointer text-[#FCA5A5]">
                          {t(lang, 'confirmDelete')}
                        </button>
                        <button type="button" onClick={() => setConfirmDeleteEntryId(null)} className="cursor-pointer text-[#646C7A]">
                          {t(lang, 'cancel')}
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setConfirmDeleteEntryId(entry.id)} className="cursor-pointer text-[#646C7A] hover:text-[#FCA5A5]">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {isLocked ? (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-dashed border-[#93A8BC]/30 bg-[#020203]/70 px-3 py-2 text-[11px] text-[#848791]">
                      <span className="inline-flex items-center gap-1.5">
                        <Lock className="h-3 w-3 text-[#93A8BC]" />
                        <span>{t(lang, 'sheetLockedBadge')}</span>
                      </span>
                      <button
                        type="button"
                        onClick={onJumpToDiary}
                        className="cursor-pointer font-medium text-[#E8E6E1] underline-offset-4 hover:underline"
                      >
                        {t(lang, 'sheetUnlockBtn')}
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#E2E8F0]">
                      <AppleText text={entry.content} emojiSize={16} />
                    </p>
                  )}
                </article>
              );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
