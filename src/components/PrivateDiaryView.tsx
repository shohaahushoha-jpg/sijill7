import React, { useEffect, useMemo, useState } from 'react';
import {
  Lock,
  Unlock,
  Trash2,
  Star,
  Crown,
  Calendar,
  ScrollText,
  Eye,
  EyeOff,
  Check,
  PenLine,
  Search,
  KeyRound,
  Shield,
  X,
} from 'lucide-react';
import { DraftState, Language, PrivateDiaryEntry, UserProfile } from '../types';
import { MEDIA } from '../lib/media';
import { formatFullDate, formatShortDate, t } from '../lib/i18n';
import { countWords, validateUserContent } from '../lib/validation';
import { getDiaryImage } from '../lib/mediaDb';
import { RestoreBanner } from './RestoreBanner';
import { AppleEmoji, AppleEmojiInput, AppleEmojiTextarea, AppleText } from './AppleEmoji';
import { AmbientVideo } from './AmbientVideo';

interface PrivateDiaryViewProps {
  lang: Language;
  profile: UserProfile;
  entries: PrivateDiaryEntry[];
  drafts: DraftState;
  diaryEntryUnlocked: boolean;
  unlockedSheetIds: Set<string>;
  onUnlockDiaryEntry: (password: string) => Promise<boolean>;
  onSaveDiaryEntryLock: (password: string) => Promise<void>;
  onRemoveDiaryEntryLock: () => void;
  onLockDiaryEntryNow: () => void;
  onTogglePaperTheme: (theme: 'film' | 'night') => void;
  onUpdateAuthorName: (name: string) => void;
  onDraftChange: (patch: Partial<DraftState>) => void;
  onSaveEntry: (
    title: string,
    content: string,
    isImportant: boolean,
    password?: string,
    imageIds?: string[]
  ) => Promise<void>;
  onUnlockSheet: (entryId: string, password: string) => Promise<boolean>;
  onRelockSheet: (entryId: string) => void;
  onRelockAllSheets: () => void;
  onSetSheetPassword: (entryId: string, password: string) => Promise<void>;
  onRemoveSheetPassword: (entryId: string) => void;
  onToggleImportant: (entryId: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onRestorePrivateStreak: () => void;
  onPrivateRestoreExpired: () => void;
}

type DiaryFilter = 'all' | 'important' | 'locked';

const MIN_PWD_LENGTH = 2;

/** Lightweight obsidian dialog (no video, no backdrop blur for smooth 60fps on all devices). */
const SheetModal: React.FC<{
  onClose: () => void;
  closeLabel: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ onClose, closeLabel, title, subtitle, children }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4"
    role="dialog"
    aria-modal="true"
    aria-label={title}
  >
    <div className="noir-panel animate-fade-soft relative w-full max-w-sm rounded-2xl p-5 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-[#E8E6E1]">{title}</h3>
          {subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-[#9C9EA8]">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/14 text-[#848791] transition-colors hover:bg-[#111216] hover:text-[#E8E6E1]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  </div>
);

/** Lazy-loads gallery photos from IndexedDB strictly when the owning sheet is unlocked. */
const SheetPhotoGallery: React.FC<{
  imageIds: string[];
  onZoom: (url: string) => void;
}> = ({ imageIds, onZoom }) => {
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all(imageIds.map((id) => getDiaryImage(id))).then((results) => {
      if (!active) return;
      setUrls(results.filter((u): u is string => Boolean(u)));
    });
    return () => {
      active = false;
    };
  }, [imageIds]);

  if (urls.length === 0) return null;

  return (
    <div className="relative z-10 mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {urls.map((url, idx) => (
        <button
          key={`${imageIds[idx] || idx}`}
          type="button"
          onClick={() => onZoom(url)}
          className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-lg border border-[#E8E6E1]/16 bg-[#020203]"
        >
          <img
            src={url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        </button>
      ))}
    </div>
  );
};

export const PrivateDiaryView: React.FC<PrivateDiaryViewProps> = ({
  lang,
  profile,
  entries,
  drafts,
  diaryEntryUnlocked,
  unlockedSheetIds,
  onUnlockDiaryEntry,
  onSaveDiaryEntryLock,
  onRemoveDiaryEntryLock,
  onLockDiaryEntryNow,
  onTogglePaperTheme,
  onUpdateAuthorName,
  onDraftChange,
  onSaveEntry,
  onUnlockSheet,
  onRelockSheet,
  onRelockAllSheets,
  onSetSheetPassword,
  onRemoveSheetPassword,
  onToggleImportant,
  onDeleteEntry,
  onRestorePrivateStreak,
  onPrivateRestoreExpired,
}) => {
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<DiaryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Optional master diary entry lock screen & setup modal
  const [entryPwdInput, setEntryPwdInput] = useState('');
  const [showEntryPwd, setShowEntryPwd] = useState(false);
  const [entryPwdError, setEntryPwdError] = useState<string | null>(null);
  const [unlockingEntry, setUnlockingEntry] = useState(false);

  const [entryLockModalOpen, setEntryLockModalOpen] = useState(false);
  const [newEntryLockPwd, setNewEntryLockPwd] = useState('');
  const [showNewEntryLockPwd, setShowNewEntryLockPwd] = useState(false);
  const [entryLockError, setEntryLockError] = useState<string | null>(null);

  // Per-entry "after writing" password choice modal
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [savePwd, setSavePwd] = useState('');
  const [showSavePwd, setShowSavePwd] = useState(false);
  const [savePwdError, setSavePwdError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Unlock modal for clicking a locked sheet
  const [unlockTarget, setUnlockTarget] = useState<PrivateDiaryEntry | null>(null);
  const [unlockInput, setUnlockInput] = useState('');
  const [showUnlockInput, setShowUnlockInput] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  // Manage password modal (add/change/remove password on an existing unlocked sheet)
  const [manageTarget, setManageTarget] = useState<PrivateDiaryEntry | null>(null);
  const [managePwd, setManagePwd] = useState('');
  const [showManagePwd, setShowManagePwd] = useState(false);
  const [manageError, setManageError] = useState<string | null>(null);

  const hasEntryLock = Boolean(profile.diaryPasswordHash);
  const paperTheme = profile.diaryPaperTheme === 'film' ? 'film' : 'night';
  const isLightPaper = paperTheme === 'film';
  const todayFormatted = formatFullDate(new Date(), lang);
  const savedAuthorName = (profile.diaryAuthorName || '').trim();

  const lockedCount = useMemo(
    () => entries.filter((e) => Boolean(e.passwordHash)).length,
    [entries]
  );

  const openProtectedCount = useMemo(
    () => entries.filter((e) => Boolean(e.passwordHash) && unlockedSheetIds.has(e.id)).length,
    [entries, unlockedSheetIds]
  );

  const monthFinaleIds = useMemo(() => {
    const latestByMonth = new Map<string, PrivateDiaryEntry>();
    for (const entry of entries) {
      const monthKey = (entry.dateKey || entry.createdAt.slice(0, 10)).slice(0, 7);
      const existing = latestByMonth.get(monthKey);
      if (
        !existing ||
        entry.dateKey > existing.dateKey ||
        (entry.dateKey === existing.dateKey && entry.createdAt > existing.createdAt)
      ) {
        latestByMonth.set(monthKey, entry);
      }
    }
    return new Set(Array.from(latestByMonth.values()).map((e) => e.id));
  }, [entries]);

  const displayedEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filterMode === 'important' && !entry.isImportant) return false;
      if (filterMode === 'locked' && !entry.passwordHash) return false;
      if (!q) return true;
      const isSealed = Boolean(entry.passwordHash) && !unlockedSheetIds.has(entry.id);
      const haystack = [
        entry.title,
        entry.authorName || savedAuthorName,
        isSealed ? '' : entry.content,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, filterMode, searchQuery, unlockedSheetIds, savedAuthorName]);

  const handleEntryUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = entryPwdInput.trim();
    if (!cleaned) return;
    setUnlockingEntry(true);
    try {
      const ok = await onUnlockDiaryEntry(cleaned);
      if (ok) {
        setEntryPwdInput('');
        setEntryPwdError(null);
      } else {
        setEntryPwdError(t(lang, 'wrongPinError'));
      }
    } finally {
      setUnlockingEntry(false);
    }
  };

  // Optional entry gate: ONLY shown if user explicitly set a diary entry password
  if (hasEntryLock && !diaryEntryUnlocked) {
    return (
      <div className="mx-auto w-full max-w-md pt-6">
        <div className="noir-panel rounded-2xl p-6 text-center shadow-2xl">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E8E6E1]/18 bg-[#050507]">
            <AppleEmoji emoji="🪶" size={24} white />
          </div>
          <h1 className="text-lg font-semibold text-[#E8E6E1]">
            {t(lang, 'diaryEntryUnlockTitle')}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#9C9EA8]">
            {t(lang, 'diaryEntryUnlockSubtitle')}
          </p>

          <form onSubmit={handleEntryUnlockSubmit} className="mt-5 space-y-3">
            <div className="relative flex items-center">
              <input
                type={showEntryPwd ? 'text' : 'password'}
                autoFocus
                value={entryPwdInput}
                onChange={(e) => {
                  setEntryPwdInput(e.target.value);
                  if (entryPwdError) setEntryPwdError(null);
                }}
                placeholder="••••"
                dir="auto"
                className="h-11 w-full rounded-xl border border-[#E8E6E1]/22 bg-[#020203] px-4 pe-11 text-center text-sm text-[#FFFFFF] placeholder-[#5C5F69] focus:border-[#93A8BC] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowEntryPwd((s) => !s)}
                aria-label={showEntryPwd ? t(lang, 'vaultHidePin') : t(lang, 'vaultShowPin')}
                className="absolute end-3 cursor-pointer text-[#848791] hover:text-white"
              >
                {showEntryPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {entryPwdError && (
              <p className="text-xs font-medium text-[#D89B9B]" role="alert">
                {entryPwdError}
              </p>
            )}

            <button
              type="submit"
              disabled={unlockingEntry || !entryPwdInput.trim()}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E8E6E1] px-4 text-sm font-semibold text-[#020203] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Unlock className="h-4 w-4" />
              <span>{t(lang, 'unlockVaultBtn')}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const handleRequestSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!drafts.diaryDraftTitle.trim()) {
      setError(t(lang, 'errTitleRequired'));
      return;
    }
    const err = validateUserContent(drafts.diaryDraftContent);
    if (err === 'empty') {
      setError(t(lang, 'errEmpty'));
      return;
    }
    if (err === 'link') {
      setError(t(lang, 'errLink'));
      return;
    }
    if (err === 'phone') {
      setError(t(lang, 'errPhone'));
      return;
    }
    setError(null);
    setSavePwd('');
    setSavePwdError(null);
    setShowSavePwd(false);
    setSaveModalOpen(true);
  };

  const handleConfirmSave = async (withPassword: boolean) => {
    const cleaned = savePwd.trim();
    if (withPassword && cleaned.length < MIN_PWD_LENGTH) {
      setSavePwdError(t(lang, 'errInvalidPin'));
      return;
    }
    setSaving(true);
    try {
      await onSaveEntry(
        drafts.diaryDraftTitle.trim(),
        drafts.diaryDraftContent.trim(),
        drafts.diaryDraftImportant,
        withPassword ? cleaned : undefined,
        []
      );
      setSaveModalOpen(false);
      setSavePwd('');
      setSavePwdError(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEntryLockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newEntryLockPwd.trim();
    if (cleaned.length < MIN_PWD_LENGTH) {
      setEntryLockError(t(lang, 'errInvalidPin'));
      return;
    }
    await onSaveDiaryEntryLock(cleaned);
    setEntryLockModalOpen(false);
    setNewEntryLockPwd('');
    setEntryLockError(null);
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockTarget) return;
    const cleaned = unlockInput.trim();
    if (!cleaned) return;
    setUnlocking(true);
    try {
      const ok = await onUnlockSheet(unlockTarget.id, cleaned);
      if (ok) {
        setUnlockTarget(null);
        setUnlockInput('');
        setUnlockError(null);
      } else {
        setUnlockError(t(lang, 'wrongPinError'));
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleManageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageTarget) return;
    const cleaned = managePwd.trim();
    if (cleaned.length < MIN_PWD_LENGTH) {
      setManageError(t(lang, 'errInvalidPin'));
      return;
    }
    await onSetSheetPassword(manageTarget.id, cleaned);
    setManageTarget(null);
    setManagePwd('');
    setManageError(null);
  };

  const handleJumpToEntry = (id: string) => {
    setFilterMode('all');
    setSearchQuery('');
    setHighlightedId(id);
    window.setTimeout(() => {
      document.getElementById(`diary-card-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
    window.setTimeout(() => setHighlightedId((p) => (p === id ? null : p)), 1800);
  };

  const hasDraft = Boolean(
    drafts.diaryDraftTitle.trim() || drafts.diaryDraftContent.trim()
  );

  return (
    <div className="relative mx-auto w-full max-w-5xl space-y-4">
      {/* Atmospheric Private Diary Header with Cosmic Dust video + Pure-White Apple Feather */}
      <div className="isolate relative overflow-hidden rounded-2xl border border-[#E8E6E1]/14 bg-[#020203] px-5 py-6">
        <AmbientVideo
          src={MEDIA.cosmicDustVideo}
          poster={MEDIA.cosmicPoster}
          preload="auto"
          className="absolute inset-0 h-full w-full object-cover opacity-52"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#020203]/90 via-[#020203]/62 to-[#020203]/88" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#E8E6E1]/18 bg-[#07070A]/90">
              <AppleEmoji emoji="🪶" size={26} white />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-[#E8E6E1] sm:text-2xl">
                {t(lang, 'diaryTitle')}
              </h1>
              <p className="mt-0.5 text-xs text-[#C4C6CE]">{t(lang, 'diarySubtitle')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setNewEntryLockPwd('');
                setEntryLockError(null);
                setShowNewEntryLockPwd(false);
                setEntryLockModalOpen(true);
              }}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#93A8BC]/40 bg-[#050507] px-3 text-[11px] font-medium text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/70"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#93A8BC]" />
              <span>
                {hasEntryLock ? t(lang, 'changeDiaryLockBtn') : t(lang, 'enableDiaryLockBtn')}
              </span>
            </button>

            {hasEntryLock && (
              <button
                type="button"
                onClick={onLockDiaryEntryNow}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/18 bg-[#050507] px-3 text-[11px] font-medium text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/50"
              >
                <Lock className="h-3.5 w-3.5 text-[#93A8BC]" />
                <span>{t(lang, 'lockVaultBtn')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onTogglePaperTheme(isLightPaper ? 'night' : 'film')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/18 bg-[#050507] px-3 text-[11px] font-medium text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/50"
            >
              <ScrollText className="h-3.5 w-3.5 text-[#93A8BC]" />
              <span>{isLightPaper ? t(lang, 'nightPaperMode') : t(lang, 'filmPaperMode')}</span>
            </button>

            {openProtectedCount > 0 && (
              <button
                type="button"
                onClick={onRelockAllSheets}
                className="inline-flex h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg bg-[#E8E6E1] px-3 text-[11px] font-semibold text-[#020203] transition-colors hover:bg-white"
              >
                <Lock className="h-3 w-3" />
                <span>
                  {t(lang, 'sheetRelockAllBtn')} ({openProtectedCount})
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Private restore banner */}
      {profile.streaks.privateRestore && (
        <RestoreBanner
          lang={lang}
          kind="private"
          restore={profile.streaks.privateRestore}
          creditsLeft={profile.streaks.restoresRemaining}
          onRestore={onRestorePrivateStreak}
          onExpired={onPrivateRestoreExpired}
        />
      )}

      {/* Compact Date Index + Quick Privacy Search */}
      <section className="noir-panel space-y-2.5 rounded-xl p-3">
        <div className="grid grid-cols-1 items-center gap-2.5 md:grid-cols-[auto_1fr_auto]">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#E8E6E1]">
            <Calendar className="h-3.5 w-3.5 text-[#93A8BC]" />
            <span>{t(lang, 'dateIndexTitle')}</span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6E78]" />
            <AppleEmojiInput
              wrapperClassName="w-full rounded-lg border border-[#E8E6E1]/12 bg-[#020203] focus-within:border-[#93A8BC]"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              dir="auto"
              placeholder={t(lang, 'sheetSearchPlaceholder')}
              placeholderClassName="text-[#52555E]"
              caretClassName="caret-[#E8E6E1]"
              mirrorClassName="ps-8 pe-3 text-xs text-[#E8E6E1]"
              className="h-8 ps-8 pe-3 text-xs focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(['all', 'important', 'locked'] as DiaryFilter[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded px-2.5 text-[11px] font-medium ${
                  filterMode === mode
                    ? 'bg-[#E8E6E1] text-[#020203]'
                    : 'text-[#848791] hover:text-[#E8E6E1]'
                }`}
              >
                {mode === 'important' && (
                  <Star className="h-2.5 w-2.5" fill={filterMode === mode ? '#020203' : 'none'} />
                )}
                {mode === 'locked' && <Lock className="h-2.5 w-2.5" />}
                <span>
                  {mode === 'all'
                    ? t(lang, 'allDatesLabel')
                    : mode === 'important'
                    ? t(lang, 'importantOnlyFilter')
                    : `${t(lang, 'lockedOnlyFilter')} (${lockedCount})`}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {entries.length === 0 ? (
            <span className="text-[11px] text-[#6B6E78]">{t(lang, 'noDiaryYet')}</span>
          ) : (
            entries.map((entry) => {
              const isFinale = monthFinaleIds.has(entry.id);
              const isLocked = Boolean(entry.passwordHash);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => handleJumpToEntry(entry.id)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[10.5px] transition-colors ${
                    isFinale
                      ? 'border-[#E8E6E1]/45 bg-[#111216] text-[#E8E6E1]'
                      : isLocked
                      ? 'border-[#93A8BC]/40 bg-[#050507] text-[#E8E6E1]'
                      : 'border-[#1D1F26] bg-[#050507] text-[#848791] hover:text-[#E8E6E1]'
                  }`}
                >
                  {isLocked && <Lock className="h-2.5 w-2.5 text-[#93A8BC]" />}
                  {entry.isImportant && <Star className="h-2.5 w-2.5 text-[#93A8BC]" fill="#93A8BC" />}
                  {isFinale && <Crown className="h-2.5 w-2.5 text-[#E8E6E1]" />}
                  <span className="font-mono tabular-nums">{formatShortDate(entry.dateKey, lang)}</span>
                  <span className="max-w-[90px] truncate">
                    · <AppleText text={entry.title} emojiSize={12} />
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* UNLIMITED FILM-PAPER COMPOSER */}
      <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-[1fr_200px] lg:grid-cols-[1fr_228px]">
        <form
          onSubmit={handleRequestSave}
          className={`relative flex flex-col overflow-hidden rounded-xl p-5 sm:p-6 ${
            isLightPaper ? 'film-paper-light' : 'film-paper-dark'
          }`}
        >
          <div
            aria-hidden="true"
            className="film-paper-corner pointer-events-none absolute top-0 end-0 h-8 w-8"
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 start-8 w-px ${
              isLightPaper ? 'bg-[#161513]/18' : 'bg-[#E8E6E1]/10'
            }`}
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pb-3">
            <span
              className={`text-xs ${
                isLightPaper ? 'text-[#3D3A34]' : 'text-[#848791]'
              }`}
            >
              {todayFormatted}
            </span>

            <button
              type="button"
              onClick={() => onDraftChange({ diaryDraftImportant: !drafts.diaryDraftImportant })}
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                drafts.diaryDraftImportant
                  ? isLightPaper
                    ? 'border-[#161513] bg-[#161513] text-[#BDB8AE]'
                    : 'border-[#93A8BC] bg-[#93A8BC]/20 text-[#E8E6E1]'
                  : isLightPaper
                  ? 'border-[#161513]/30 text-[#3D3A34] hover:border-[#161513]'
                  : 'border-[#E8E6E1]/16 text-[#848791] hover:text-[#E8E6E1]'
              }`}
            >
              <Star
                className="h-3 w-3"
                fill={drafts.diaryDraftImportant ? 'currentColor' : 'none'}
              />
              <span>{t(lang, 'markImportant')}</span>
            </button>
          </div>

          {/* Owner customizable name printed on every sheet */}
          <div
            className={`relative z-10 mb-3 flex items-center gap-2 rounded-lg border px-3 py-1.5 ${
              isLightPaper
                ? 'border-[#161513]/20 bg-[#161513]/[0.04]'
                : 'border-[#E8E6E1]/12 bg-[#020203]/45'
            }`}
          >
            <PenLine
              className={`h-3.5 w-3.5 shrink-0 ${
                isLightPaper ? 'text-[#3D3A34]' : 'text-[#93A8BC]'
              }`}
            />
            <span
              className={`shrink-0 text-[11px] ${
                isLightPaper ? 'text-[#3D3A34]' : 'text-[#848791]'
              }`}
            >
              {t(lang, 'diaryAuthorLabel')}:
            </span>
            <AppleEmojiInput
              wrapperClassName="min-w-0 flex-1"
              value={profile.diaryAuthorName || ''}
              onChange={(e) => onUpdateAuthorName(e.target.value)}
              dir="auto"
              placeholder={t(lang, 'diaryAuthorPlaceholder')}
              placeholderClassName={isLightPaper ? 'text-[#4B4740]/70' : 'text-[#52555E]'}
              caretClassName={isLightPaper ? 'caret-[#161513]' : 'caret-[#E8E6E1]'}
              mirrorClassName={`text-sm ${isLightPaper ? 'text-[#161513]' : 'text-[#E8E6E1]'}`}
              className="text-sm focus:outline-none"
            />
          </div>

          <AppleEmojiInput
            wrapperClassName={`relative z-10 mb-2 w-full border-b pb-2 ${
              isLightPaper ? 'border-[#161513]/25' : 'border-[#E8E6E1]/14'
            }`}
            value={drafts.diaryDraftTitle}
            onChange={(e) => {
              onDraftChange({ diaryDraftTitle: e.target.value });
              if (error) setError(null);
            }}
            dir="auto"
            placeholder={t(lang, 'diaryTitlePlaceholder')}
            placeholderClassName={isLightPaper ? 'text-[#4B4740]' : 'text-[#4F525C]'}
            caretClassName={isLightPaper ? 'caret-[#161513]' : 'caret-[#E8E6E1]'}
            mirrorClassName={`text-lg font-semibold ${
              isLightPaper ? 'text-[#161513]' : 'text-[#E8E6E1]'
            }`}
            className="text-lg font-semibold focus:outline-none"
          />

          <AppleEmojiTextarea
            wrapperClassName="relative z-10 w-full flex-1"
            value={drafts.diaryDraftContent}
            onChange={(e) => {
              onDraftChange({ diaryDraftContent: e.target.value });
              if (error) setError(null);
            }}
            rows={7}
            dir="auto"
            placeholder={t(lang, 'diaryPlaceholder')}
            placeholderClassName={isLightPaper ? 'text-[#4B4740]' : 'text-[#4F525C]'}
            caretClassName={isLightPaper ? 'caret-[#161513]' : 'caret-[#E8E6E1]'}
            mirrorClassName={`text-[15.5px] leading-[31px] ${
              isLightPaper ? 'text-[#161513]' : 'text-[#E8E6E1]'
            }`}
            className="resize-y text-[15.5px] leading-[31px] focus:outline-none"
          />

          {error && (
            <p className="relative z-10 mt-2 text-xs font-medium text-[#D89B9B]" role="alert">
              {error}
            </p>
          )}

          <div
            className={`relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 ${
              isLightPaper ? 'border-[#161513]/20' : 'border-[#E8E6E1]/10'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`font-mono text-[10.5px] tabular-nums ${
                  isLightPaper ? 'text-[#3D3A34]' : 'text-[#7C7F89]'
                }`}
              >
                {countWords(drafts.diaryDraftContent)} {t(lang, 'wordsLabel')} ·{' '}
                {drafts.diaryDraftContent.length} {t(lang, 'charsLabel')}
                {hasDraft ? ` · ${t(lang, 'draftAutoSaved')}` : ''}
              </span>
            </div>

            <button
              type="submit"
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-xs font-semibold transition-opacity hover:opacity-90 ${
                isLightPaper ? 'bg-[#161513] text-[#BDB8AE]' : 'bg-[#E8E6E1] text-[#020203]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{t(lang, 'saveEntry')}</span>
            </button>
          </div>
        </form>

        {/* White Apple Feather Trace Status Card */}
        <aside className="noir-panel relative flex flex-col items-center justify-center gap-2.5 overflow-hidden rounded-xl p-4 text-center">
          <img
            src={MEDIA.flameWalker}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.14] grayscale contrast-125"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020203]/92 via-[#020203]/50 to-[#020203]/72" />

          <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E8E6E1]/22 bg-[#020203]/85">
            <AppleEmoji emoji="🪶" size={26} white />
          </div>
          <div className="relative z-10">
            <div className="flex items-center justify-center gap-1.5 font-mono text-2xl font-bold tabular-nums text-[#E8E6E1]">
              <span>{profile.streaks.privateStreak}</span>
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-[#C5C7CE]">
              {t(lang, 'featherTitle')}
            </div>
            <div className="mt-1 text-[10.5px] text-[#7C7F89] tabular-nums">
              {entries.length} {lang === 'ar' ? 'ورقة' : 'sheets'} · {lockedCount}{' '}
              {lang === 'ar' ? 'مقفلة' : 'locked'}
            </div>
            {savedAuthorName && (
              <div className="mt-2 truncate border-t border-[#E8E6E1]/12 pt-2 text-xs text-[#93A8BC]">
                {t(lang, 'diaryByPrefix')}: <AppleText text={savedAuthorName} emojiSize={13} />
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Luminous Glowing Thread Connecting Every Private Diary Paper Sheet */}
      <section className="space-y-3 pt-2">
        <h2 className="text-base font-semibold text-[#E8E6E1]">{t(lang, 'diaryArchiveTitle')}</h2>

        {displayedEntries.length === 0 ? (
          <div className="noir-panel rounded-xl p-8 text-center text-sm text-[#848791]">
            {searchQuery.trim()
              ? lang === 'ar'
                ? 'لا توجد أوراق تطابق بحثك.'
                : 'No sheets match your search.'
              : t(lang, 'noDiaryYet')}
          </div>
        ) : (
          <div className="relative space-y-0">
            <div
              aria-hidden="true"
              className="diary-glow-line pointer-events-none absolute inset-y-6 left-1/2 hidden w-[2px] -translate-x-1/2 rounded-full md:block"
            />
            <div
              aria-hidden="true"
              className="diary-glow-line pointer-events-none absolute inset-y-6 start-3 w-[2px] rounded-full md:hidden"
            />

            {displayedEntries.map((entry, idx) => {
              const isFinale = monthFinaleIds.has(entry.id);
              const isConfirming = confirmDeleteId === entry.id;
              const isLeft = idx % 2 === 0;
              const isLast = idx === displayedEntries.length - 1;
              const isHighlighted = highlightedId === entry.id;
              const numericDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.dateKey)
                ? entry.dateKey
                : entry.createdAt.slice(0, 10);
              const sheetAuthor = (entry.authorName || savedAuthorName).trim();
              const isProtected = Boolean(entry.passwordHash);
              const isSealed = isProtected && !unlockedSheetIds.has(entry.id);
              const imageIds = Array.isArray(entry.imageIds) ? entry.imageIds : [];

              return (
                <div key={entry.id} className={`relative ${!isLast ? 'pb-7' : ''}`}>
                  <span
                    aria-hidden="true"
                    className="diary-glow-node pointer-events-none absolute top-7 start-[9px] h-2.5 w-2.5 rounded-full md:hidden"
                  />

                  <div
                    className={`flex flex-col ps-8 md:flex-row md:ps-0 ${
                      isLeft ? 'md:justify-start' : 'md:justify-end'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="diary-glow-node pointer-events-none absolute top-7 left-1/2 hidden h-3 w-3 -translate-x-1/2 rounded-full md:block"
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-[33px] hidden h-[2px] w-6 bg-gradient-to-r md:block lg:w-7 ${
                        isLeft
                          ? 'right-1/2 from-[#93A8BC]/90 to-[#E8E6E1]/25 shadow-[0_0_8px_rgba(147,168,188,0.6)]'
                          : 'left-1/2 from-[#E8E6E1]/25 to-[#93A8BC]/90 shadow-[0_0_8px_rgba(147,168,188,0.6)]'
                      }`}
                    />

                    <article
                      id={`diary-card-${entry.id}`}
                      className={`card-smooth relative w-full overflow-hidden rounded-xl p-4 transition-colors duration-200 sm:p-5 md:w-[calc(50%-24px)] lg:w-[calc(50%-28px)] ${
                        isLightPaper ? 'film-paper-light' : 'film-paper-dark'
                      } ${isFinale ? 'card-month-finale' : ''} ${
                        isHighlighted ? 'ring-1 ring-[#93A8BC] ring-offset-2 ring-offset-[#020203]' : ''
                      }`}
                    >
                      <div
                        aria-hidden="true"
                        className="film-paper-corner pointer-events-none absolute top-0 end-0 h-6 w-6"
                      />

                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3
                              className={`text-base font-semibold leading-snug ${
                                isLightPaper ? 'text-[#161513]' : 'text-[#E8E6E1]'
                              }`}
                            >
                              <AppleText text={entry.title} emojiSize={17} />
                            </h3>
                            {isProtected && (
                              <span
                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9.5px] font-medium ${
                                  isSealed
                                    ? isLightPaper
                                      ? 'border-[#161513]/40 bg-[#161513]/10 text-[#161513]'
                                      : 'border-[#93A8BC]/45 bg-[#93A8BC]/12 text-[#93A8BC]'
                                    : isLightPaper
                                    ? 'border-[#161513]/30 text-[#3D3A34]'
                                    : 'border-[#E8E6E1]/20 text-[#9C9EA8]'
                                }`}
                              >
                                {isSealed ? (
                                  <Lock className="h-2.5 w-2.5" />
                                ) : (
                                  <Unlock className="h-2.5 w-2.5" />
                                )}
                                <span>
                                  {isSealed
                                    ? t(lang, 'sheetLockedBadge')
                                    : lang === 'ar'
                                    ? 'مفتوحة مؤقتاً'
                                    : 'Unlocked'}
                                </span>
                              </span>
                            )}
                          </div>
                          <time
                            dateTime={entry.createdAt}
                            dir="ltr"
                            className={`font-mono mt-0.5 block w-fit text-xs tabular-nums ${
                              isLightPaper ? 'text-[#3D3A34]' : 'text-[#848791]'
                            }`}
                          >
                            {numericDate}
                          </time>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {isProtected && !isSealed && (
                            <button
                              type="button"
                              onClick={() => onRelockSheet(entry.id)}
                              title={t(lang, 'sheetRelockBtn')}
                              aria-label={t(lang, 'sheetRelockBtn')}
                              className={`cursor-pointer rounded p-1.5 transition-colors ${
                                isLightPaper
                                  ? 'text-[#161513] hover:bg-[#161513]/10'
                                  : 'text-[#93A8BC] hover:text-white'
                              }`}
                            >
                              <Lock className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {!isSealed && (
                            <button
                              type="button"
                              onClick={() => {
                                setManageTarget(entry);
                                setManagePwd('');
                                setManageError(null);
                                setShowManagePwd(false);
                              }}
                              title={
                                isProtected
                                  ? t(lang, 'sheetEditPasswordBtn')
                                  : t(lang, 'sheetSetPasswordBtn')
                              }
                              aria-label={t(lang, 'sheetSetPasswordBtn')}
                              className={`cursor-pointer rounded p-1.5 transition-colors ${
                                isLightPaper
                                  ? 'text-[#3D3A34] hover:text-[#161513]'
                                  : 'text-[#6B6E78] hover:text-[#E8E6E1]'
                              }`}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onToggleImportant(entry.id)}
                            title={t(lang, 'markImportant')}
                            className={`cursor-pointer rounded p-1.5 transition-opacity hover:opacity-100 ${
                              isLightPaper ? 'text-[#161513]' : 'text-[#93A8BC]'
                            }`}
                          >
                            <Star
                              className="h-3.5 w-3.5"
                              fill={entry.isImportant ? 'currentColor' : 'none'}
                            />
                          </button>

                          {isConfirming ? (
                            <div className="flex items-center gap-1.5 text-[10.5px]">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteEntry(entry.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="cursor-pointer font-semibold text-[#D89B9B] hover:underline"
                              >
                                {t(lang, 'confirmDelete')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className={`cursor-pointer ${
                                  isLightPaper ? 'text-[#3D3A34]' : 'text-[#848791]'
                                }`}
                              >
                                {t(lang, 'cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              aria-label={t(lang, 'deleteEntry')}
                              className={`cursor-pointer rounded p-1.5 transition-colors hover:text-[#D89B9B] ${
                                isLightPaper ? 'text-[#4B4740]' : 'text-[#50535D]'
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Sealed content AND attached photos are NEVER rendered/loaded until unlocked */}
                      {isSealed ? (
                        <div
                          className={`relative z-10 mt-3 flex flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed px-4 py-6 text-center ${
                            isLightPaper
                              ? 'border-[#161513]/30 bg-[#161513]/[0.06]'
                              : 'border-[#93A8BC]/30 bg-[#020203]/65'
                          }`}
                        >
                          <div
                            className={`flex h-9 w-9 items-center justify-center rounded-full border ${
                              isLightPaper
                                ? 'border-[#161513]/30 text-[#161513]'
                                : 'border-[#93A8BC]/40 text-[#93A8BC]'
                            }`}
                          >
                            <Lock className="h-4 w-4" />
                          </div>
                          <p
                            className={`text-xs ${
                              isLightPaper ? 'text-[#3D3A34]' : 'text-[#848791]'
                            }`}
                          >
                            {lang === 'ar'
                              ? 'هذه الورقة محمية بكلمة سر خاصة بها.'
                              : 'This sheet is sealed with its own password.'}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setUnlockTarget(entry);
                              setUnlockInput('');
                              setUnlockError(null);
                              setShowUnlockInput(false);
                            }}
                            className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition-colors ${
                              isLightPaper
                                ? 'bg-[#161513] text-[#BDB8AE] hover:opacity-90'
                                : 'bg-[#E8E6E1] text-[#020203] hover:bg-white'
                            }`}
                          >
                            <Unlock className="h-3.5 w-3.5" />
                            <span>{t(lang, 'sheetUnlockBtn')}</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          <p
                            dir="auto"
                            className={`relative z-10 mt-3 whitespace-pre-wrap border-t pt-3 text-[15px] leading-[1.9] ${
                              isLightPaper
                                ? 'border-[#161513]/18 text-[#161513]'
                                : 'border-[#E8E6E1]/10 text-[#DCDBD5]'
                            }`}
                          >
                            <AppleText text={entry.content} emojiSize={19} />
                          </p>

                          {imageIds.length > 0 && (
                            <SheetPhotoGallery imageIds={imageIds} onZoom={setLightboxUrl} />
                          )}
                        </>
                      )}

                      {/* Owner Signature printed at bottom of EVERY paper sheet */}
                      <div
                        className={`relative z-10 mt-3 flex items-center justify-between border-t pt-2 ${
                          isLightPaper ? 'border-[#161513]/15' : 'border-[#E8E6E1]/10'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <PenLine
                            className={`h-3 w-3 ${
                              isLightPaper ? 'text-[#3D3A34]' : 'text-[#93A8BC]'
                            }`}
                          />
                          <span
                            className={`font-medium ${
                              isLightPaper ? 'text-[#161513]' : 'text-[#E8E6E1]'
                            }`}
                          >
                            {sheetAuthor ? (
                              <>
                                {t(lang, 'diaryByPrefix')}: <AppleText text={sheetAuthor} emojiSize={12} />
                              </>
                            ) : lang === 'ar' ? (
                              'أضف اسمك من الأعلى'
                            ) : (
                              'Add your name above'
                            )}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-[10px] ${
                            isLightPaper ? 'text-[#4B4740]' : 'text-[#5C5F69]'
                          }`}
                        >
                          #{String(displayedEntries.length - idx).padStart(2, '0')}
                        </span>
                      </div>
                    </article>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Fullscreen Lightbox for zooming attached diary photos */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-4"
          onClick={() => setLightboxUrl(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label={t(lang, 'close')}
            className="absolute top-4 end-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#E8E6E1]/25 bg-[#050507] text-white"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}

      {/* Modal: Enable / Change / Remove optional master Diary Entry Lock */}
      {entryLockModalOpen && (
        <SheetModal
          onClose={() => setEntryLockModalOpen(false)}
          closeLabel={t(lang, 'close')}
          title={t(lang, 'diaryEntryLockTitle')}
          subtitle={t(lang, 'diaryEntryLockHint')}
        >
          <form onSubmit={handleSaveEntryLockSubmit} className="space-y-3">
            <div className="relative flex items-center">
              <input
                type={showNewEntryLockPwd ? 'text' : 'password'}
                autoFocus
                value={newEntryLockPwd}
                onChange={(e) => {
                  setNewEntryLockPwd(e.target.value);
                  if (entryLockError) setEntryLockError(null);
                }}
                placeholder={t(lang, 'vaultSetupPlaceholder')}
                dir="auto"
                className="h-11 w-full rounded-xl border border-[#E8E6E1]/22 bg-[#020203] px-4 pe-10 text-center text-sm text-[#FFFFFF] placeholder-[#5C5F69] focus:border-[#93A8BC] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewEntryLockPwd((s) => !s)}
                aria-label={showNewEntryLockPwd ? t(lang, 'vaultHidePin') : t(lang, 'vaultShowPin')}
                className="absolute end-3 cursor-pointer text-[#848791] hover:text-white"
              >
                {showNewEntryLockPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {entryLockError && (
              <p className="text-xs text-[#D89B9B]" role="alert">
                {entryLockError}
              </p>
            )}

            <button
              type="submit"
              disabled={newEntryLockPwd.trim().length < MIN_PWD_LENGTH}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#E8E6E1] px-4 text-xs font-semibold text-[#020203] hover:bg-white disabled:opacity-35"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{t(lang, 'vaultSetupBtn')}</span>
            </button>

            {hasEntryLock && (
              <button
                type="button"
                onClick={() => {
                  onRemoveDiaryEntryLock();
                  setEntryLockModalOpen(false);
                  setNewEntryLockPwd('');
                }}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#3B2626] bg-[#140B0B] px-4 text-xs font-medium text-[#D89B9B] hover:bg-[#1E1010]"
              >
                <Unlock className="h-3.5 w-3.5" />
                <span>{t(lang, 'disableDiaryLockBtn')}</span>
              </button>
            )}
          </form>
        </SheetModal>
      )}

      {/* Modal: Choose a password right after finishing writing a sheet */}
      {saveModalOpen && (
        <SheetModal
          onClose={() => setSaveModalOpen(false)}
          closeLabel={t(lang, 'close')}
          title={t(lang, 'sheetLockTitle')}
          subtitle={t(lang, 'sheetLockSubtitle')}
        >
          <div className="space-y-3">
            <div className="relative flex items-center">
              <input
                type={showSavePwd ? 'text' : 'password'}
                autoFocus
                value={savePwd}
                onChange={(e) => {
                  setSavePwd(e.target.value);
                  if (savePwdError) setSavePwdError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && savePwd.trim().length >= MIN_PWD_LENGTH) {
                    e.preventDefault();
                    void handleConfirmSave(true);
                  }
                }}
                placeholder={t(lang, 'sheetLockInputPlaceholder')}
                dir="auto"
                className="h-11 w-full rounded-xl border border-[#E8E6E1]/22 bg-[#020203] px-4 pe-10 text-center text-sm text-[#FFFFFF] placeholder-[#5C5F69] focus:border-[#93A8BC] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSavePwd((s) => !s)}
                aria-label={showSavePwd ? t(lang, 'vaultHidePin') : t(lang, 'vaultShowPin')}
                className="absolute end-3 cursor-pointer text-[#848791] hover:text-white"
              >
                {showSavePwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {savePwdError && (
              <p className="text-xs text-[#D89B9B]" role="alert">
                {savePwdError}
              </p>
            )}

            <button
              type="button"
              disabled={saving || savePwd.trim().length < MIN_PWD_LENGTH}
              onClick={() => void handleConfirmSave(true)}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#E8E6E1] px-4 text-xs font-semibold text-[#020203] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{t(lang, 'sheetSaveLockedBtn')}</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleConfirmSave(false)}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E8E6E1]/18 bg-[#050507] px-4 text-xs font-medium text-[#D2D4DC] transition-colors hover:border-[#E8E6E1]/50 hover:text-white"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{t(lang, 'sheetSaveOpenBtn')}</span>
            </button>

            <p className="flex items-start justify-center gap-1.5 pt-1 text-[10.5px] leading-relaxed text-[#7C7F89]">
              <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#93A8BC]" />
              <span>{t(lang, 'sheetLockHint')}</span>
            </p>
          </div>
        </SheetModal>
      )}

      {/* Modal: Unlock a sealed sheet */}
      {unlockTarget && (
        <SheetModal
          onClose={() => {
            setUnlockTarget(null);
            setUnlockInput('');
            setUnlockError(null);
          }}
          closeLabel={t(lang, 'close')}
          title={t(lang, 'sheetUnlockTitle')}
          subtitle={`«${unlockTarget.title}» — ${t(lang, 'sheetUnlockSubtitle')}`}
        >
          <form onSubmit={handleUnlockSubmit} className="space-y-3">
            <div className="relative flex items-center">
              <input
                type={showUnlockInput ? 'text' : 'password'}
                autoFocus
                value={unlockInput}
                onChange={(e) => {
                  setUnlockInput(e.target.value);
                  if (unlockError) setUnlockError(null);
                }}
                placeholder="••••"
                dir="auto"
                className="h-11 w-full rounded-xl border border-[#E8E6E1]/22 bg-[#020203] px-4 pe-10 text-center text-sm text-[#FFFFFF] placeholder-[#5C5F69] focus:border-[#93A8BC] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowUnlockInput((s) => !s)}
                aria-label={showUnlockInput ? t(lang, 'vaultHidePin') : t(lang, 'vaultShowPin')}
                className="absolute end-3 cursor-pointer text-[#848791] hover:text-white"
              >
                {showUnlockInput ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {unlockError && (
              <p className="text-xs font-medium text-[#D89B9B]" role="alert">
                {unlockError}
              </p>
            )}

            <button
              type="submit"
              disabled={unlocking || !unlockInput.trim()}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#E8E6E1] px-4 text-xs font-semibold text-[#020203] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>{t(lang, 'sheetUnlockBtn')}</span>
            </button>
          </form>
        </SheetModal>
      )}

      {/* Modal: Add / Change / Remove password on an existing sheet */}
      {manageTarget && (
        <SheetModal
          onClose={() => {
            setManageTarget(null);
            setManagePwd('');
            setManageError(null);
          }}
          closeLabel={t(lang, 'close')}
          title={
            manageTarget.passwordHash
              ? t(lang, 'sheetEditPasswordBtn')
              : t(lang, 'sheetSetPasswordBtn')
          }
          subtitle={`«${manageTarget.title}»`}
        >
          <form onSubmit={handleManageSubmit} className="space-y-3">
            <div className="relative flex items-center">
              <input
                type={showManagePwd ? 'text' : 'password'}
                autoFocus
                value={managePwd}
                onChange={(e) => {
                  setManagePwd(e.target.value);
                  if (manageError) setManageError(null);
                }}
                placeholder={t(lang, 'newPinPlaceholder')}
                dir="auto"
                className="h-11 w-full rounded-xl border border-[#E8E6E1]/22 bg-[#020203] px-4 pe-10 text-center text-sm text-[#FFFFFF] placeholder-[#5C5F69] focus:border-[#93A8BC] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowManagePwd((s) => !s)}
                aria-label={showManagePwd ? t(lang, 'vaultHidePin') : t(lang, 'vaultShowPin')}
                className="absolute end-3 cursor-pointer text-[#848791] hover:text-white"
              >
                {showManagePwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {manageError && (
              <p className="text-xs text-[#D89B9B]" role="alert">
                {manageError}
              </p>
            )}

            <button
              type="submit"
              disabled={managePwd.trim().length < MIN_PWD_LENGTH}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#E8E6E1] px-4 text-xs font-semibold text-[#020203] hover:bg-white disabled:opacity-35"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{t(lang, 'savePinBtn')}</span>
            </button>

            {manageTarget.passwordHash && (
              <button
                type="button"
                onClick={() => {
                  onRemoveSheetPassword(manageTarget.id);
                  setManageTarget(null);
                  setManagePwd('');
                }}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#3B2626] bg-[#140B0B] px-4 text-xs font-medium text-[#D89B9B] hover:bg-[#1E1010]"
              >
                <Unlock className="h-3.5 w-3.5" />
                <span>{t(lang, 'sheetRemovePasswordBtn')}</span>
              </button>
            )}
          </form>
        </SheetModal>
      )}
    </div>
  );
};
