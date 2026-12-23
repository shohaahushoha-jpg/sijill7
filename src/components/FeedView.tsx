import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  Send,
  Globe,
  Languages,
  Loader2,
  RotateCcw,
  Copy,
  X,
  RefreshCw,
} from 'lucide-react';
import { Language, PostComment, PublicPost, UserProfile } from '../types';
import { formatBilingualCountry, getCountryDisplayName } from '../lib/countries';
import { formatRelativeTime, t } from '../lib/i18n';
import { countWords, validateUserContent } from '../lib/validation';
import { TRANSLATE_LANGUAGES, translateText } from '../lib/translate';
import { AvatarBadge } from './AvatarBadge';
import { RestoreBanner } from './RestoreBanner';
import { TraceSeal, getTraceTierLabel } from './TraceSeal';
import { ShareCardModal } from './ShareCardModal';
import { HeroShowcase } from './HeroShowcase';
import { SilentEyeShowcase } from './SilentEyeShowcase';
import { AppleEmojiInput, AppleEmojiTextarea, AppleFlag, AppleText } from './AppleEmoji';
import { MEDIA } from '../lib/media';
import { subscribePostCommentsCloud } from '../lib/supabaseSync';

interface FeedViewProps {
  lang: Language;
  profile: UserProfile;
  posts: PublicPost[];
  publicDraft: string;
  onPublicDraftChange: (text: string) => void;
  onPublishPost: (content: string, imageDataUrl?: string | null) => void;
  onToggleLike: (postId: string) => void;
  onAddComment: (postId: string, text: string) => void;
  onRestorePublicStreak: () => void;
  onPublicRestoreExpired: () => void;
  onSimulateMissedDay: () => void;
  onCopied: () => void;
  onGoDiary: () => void;
  onRefreshFeed?: () => void;
  onOpenSignIn?: () => void;
  isSignedIn?: boolean;
  isPublishing?: boolean;
  focusComposerSignal?: number;
}

const POSTS_PER_PAGE = 5;

function deterministicHash(str: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface TranslationEntry {
  targetCode: string;
  targetLabel: string;
  text: string;
  showingOriginal: boolean;
}

const MIN_ONLINE = 16120;
const MAX_ONLINE = 18940;
function pickInitialOnline(): number {
  return 16480 + Math.floor(Math.random() * 1450);
}

const OnlineCounter: React.FC<{ lang: Language }> = React.memo(({ lang }) => {
  const [onlineCount, setOnlineCount] = useState<number>(() => pickInitialOnline());

  useEffect(() => {
    const id = window.setInterval(() => {
      setOnlineCount((prev) => {
        const delta = Math.floor(Math.random() * 91) - 42;
        const next = prev + delta;
        if (next < MIN_ONLINE) return MIN_ONLINE + Math.floor(Math.random() * 140);
        if (next > MAX_ONLINE) return MAX_ONLINE - Math.floor(Math.random() * 140);
        return next;
      });
    }, 2800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      title={t(lang, 'onlineApproxNote')}
      className="inline-flex items-center gap-2 text-xs font-medium text-emerald-400"
    >
      <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
      <span>{t(lang, 'onlineLabel')}</span>
      <span dir="ltr" className="font-mono font-semibold tabular-nums text-emerald-400">
        {onlineCount.toLocaleString('en-US')}
      </span>
    </div>
  );
});
OnlineCounter.displayName = 'OnlineCounter';

export const FeedView: React.FC<FeedViewProps> = ({
  lang,
  profile,
  posts,
  publicDraft,
  onPublicDraftChange,
  onPublishPost,
  onToggleLike,
  onAddComment,
  onRestorePublicStreak,
  onPublicRestoreExpired,
  onSimulateMissedDay,
  onCopied,
  onGoDiary,
  onRefreshFeed,
  onOpenSignIn,
  isSignedIn = false,
  isPublishing = false,
  focusComposerSignal = 0,
}) => {
  const [draftError, setDraftError] = useState<string | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');
  const [shuffleSeed, setShuffleSeed] = useState<number>(() => Math.floor(Date.now() / 1000) % 99991);
  const [page, setPage] = useState(1);
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [liveCommentsByPost, setLiveCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentErrors, setCommentErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!openCommentsId) return;
    return subscribePostCommentsCloud(
      openCommentsId,
      (comments) => {
        setLiveCommentsByPost((prev) => ({ ...prev, [openCommentsId]: comments }));
      },
      () => {}
    );
  }, [openCommentsId]);

  const [pickerPostId, setPickerPostId] = useState<string | null>(null);
  const [translatingPostId, setTranslatingPostId] = useState<string | null>(null);
  const [translations, setTranslations] = useState<Record<string, TranslationEntry>>({});
  const [translationError, setTranslationError] = useState<Record<string, string>>({});

  const [shareOpen, setShareOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [mobileSection, setMobileSection] = useState<'wall' | 'studio'>('wall');
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (focusComposerSignal > 0) {
      composerRef.current?.focus();
      composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusComposerSignal]);

  const realPosts = useMemo(() => posts.filter((p) => !p.isDemo), [posts]);

  const availableCountries = useMemo(() => {
    const map = new Map<string, { code: string; nameAr: string; nameEn: string; flag: string; count: number }>();
    for (const p of realPosts) {
      const existing = map.get(p.countryCode);
      if (existing) existing.count += 1;
      else {
        map.set(p.countryCode, {
          code: p.countryCode,
          nameAr: p.countryNameAr,
          nameEn: p.countryNameEn,
          flag: p.countryFlag,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [realPosts]);

  const filteredPosts = useMemo(() => {
    const byCountry =
      selectedCountry === 'ALL'
        ? realPosts
        : realPosts.filter((p) => p.countryCode === selectedCountry);
    const now = Date.now();
    const recentWindowMs = 3 * 60 * 1000;
    return [...byCountry].sort((a, b) => {
      const aTime = Date.parse(a.createdAt) || 0;
      const bTime = Date.parse(b.createdAt) || 0;
      const aRecent = now - aTime <= recentWindowMs;
      const bRecent = now - bTime <= recentWindowMs;
      if (aRecent && !bRecent) return -1;
      if (!aRecent && bRecent) return 1;
      if (aRecent && bRecent) return bTime - aTime;
      return deterministicHash(a.id, shuffleSeed) - deterministicHash(b.id, shuffleSeed);
    });
  }, [realPosts, selectedCountry, shuffleSeed]);

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / POSTS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagePosts = filteredPosts.slice((safePage - 1) * POSTS_PER_PAGE, safePage * POSTS_PER_PAGE);

  const handleRefreshFeed = () => {
    setShuffleSeed((s) => (s * 1664525 + 1013904223) % 999983);
    setPage(1);
    onRefreshFeed?.();
  };

  const isRtl = lang === 'ar';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (totalPages <= 1) return;
      if (e.key === 'ArrowRight') {
        setPage((p) => (isRtl ? Math.max(1, p - 1) : Math.min(totalPages, p + 1)));
      } else {
        setPage((p) => (isRtl ? Math.min(totalPages, p + 1) : Math.max(1, p - 1)));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRtl, totalPages]);

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    const rawText = publicDraft.trim();
    const err = validateUserContent(publicDraft);
    if (err) {
      if (err === 'empty') setDraftError(t(lang, 'errEmpty'));
      else if (err === 'link') setDraftError(t(lang, 'errLink'));
      else if (err === 'phone') setDraftError(t(lang, 'errPhone'));
      return;
    }
    setDraftError(null);
    onPublishPost(rawText);
    setSelectedCountry('ALL');
    setPage(1);
  };

  const handleCommentSubmit = (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const value = commentDrafts[postId] ?? '';
    const err = validateUserContent(value);
    if (err) {
      let msg = t(lang, 'errEmpty');
      if (err === 'link') msg = t(lang, 'errLink');
      else if (err === 'phone') msg = t(lang, 'errPhone');
      setCommentErrors((prev) => ({ ...prev, [postId]: msg }));
      return;
    }
    setCommentErrors((prev) => {
      const next = { ...prev };
      delete next[postId];
      return next;
    });
    onAddComment(postId, value.trim());
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
  };

  const handleTranslate = async (post: PublicPost, targetCode: string) => {
    const langObj = TRANSLATE_LANGUAGES.find((l) => l.code === targetCode);
    const targetLabel = langObj ? (lang === 'ar' ? langObj.labelAr : langObj.labelEn) : targetCode;
    setPickerPostId(null);
    setTranslatingPostId(post.id);
    setTranslationError((prev) => {
      const next = { ...prev };
      delete next[post.id];
      return next;
    });
    try {
      const result = await translateText(post.content, targetCode);
      setTranslations((prev) => ({
        ...prev,
        [post.id]: { targetCode, targetLabel, text: result, showingOriginal: false },
      }));
    } catch {
      setTranslationError((prev) => ({ ...prev, [post.id]: t(lang, 'translateError') }));
    } finally {
      setTranslatingPostId(null);
    }
  };

  const handleCopyPost = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onCopied();
    } catch {
      // Ignore
    }
  };

  return (
    <div className="mx-auto grid w-full grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1.16fr)_minmax(290px,0.92fr)] lg:grid-cols-[minmax(0,1.25fr)_minmax(350px,0.9fr)] lg:gap-5">
      {/* Primary Column: Hero + Mobile Switcher + Composer + Toolbar + Real Public Feed */}
      <div className="min-w-0 space-y-3.5 sm:space-y-4">
        {/* First-viewport cinematic showcase blending the looping video + all uploaded images */}
        <HeroShowcase
          lang={lang}
          streakDays={profile.streaks.publicStreak}
          privateStreakDays={profile.streaks.privateStreak}
          onShareClick={() => setShareOpen(true)}
          onGoDiary={onGoDiary}
        />

        {/* Phone-only clean switcher so Feed & Poetry Cinema Studio never stack clumsily */}
        <div className="font-ui grid grid-cols-2 gap-1 rounded-xl border border-[#E8E6E1]/14 bg-[#07070A] p-1 md:hidden">
          <button
            type="button"
            onClick={() => setMobileSection('wall')}
            className={`h-8 cursor-pointer rounded-lg text-xs font-medium transition-colors ${
              mobileSection === 'wall'
                ? 'bg-[#E8E6E1] text-[#020203]'
                : 'text-[#848791] hover:text-[#E8E6E1]'
            }`}
          >
            {lang === 'ar' ? 'الحائط والمنشورات' : 'Public Wall'}
          </button>
          <button
            type="button"
            onClick={() => setMobileSection('studio')}
            className={`h-8 cursor-pointer rounded-lg text-xs font-medium transition-colors ${
              mobileSection === 'studio'
                ? 'bg-[#E8E6E1] text-[#020203]'
                : 'text-[#848791] hover:text-[#E8E6E1]'
            }`}
          >
            {lang === 'ar' ? 'استوديو الشعر والفيديو' : 'Poetry Cinema'}
          </button>
        </div>

        <div className={`space-y-3.5 sm:space-y-4 ${mobileSection === 'wall' ? 'block' : 'hidden md:block'}`}>

        {/* Compact Restore Grace Banner */}
        {profile.streaks.publicRestore ? (
          <RestoreBanner
            lang={lang}
            kind="public"
            restore={profile.streaks.publicRestore}
            creditsLeft={profile.streaks.restoresRemaining}
            onRestore={onRestorePublicStreak}
            onExpired={onPublicRestoreExpired}
          />
        ) : profile.streaks.publicStreak > 0 ? (
          <div className="flex justify-end px-1">
            <button
              type="button"
              onClick={onSimulateMissedDay}
              className="font-ui cursor-pointer text-[11px] text-[#5C5F69] underline-offset-4 hover:text-[#E8E6E1] hover:underline"
            >
              {t(lang, 'simulateRiskBtn')}
            </button>
          </div>
        ) : null}

        {/* Brooding Composer Card with subtle cosmic dust & brush arc */}
        <form
          onSubmit={handlePublish}
          className="noir-panel relative overflow-hidden rounded-xl p-4 transition-colors focus-within:border-[#E8E6E1]/28"
        >
          <img
            src={MEDIA.halftoneStars}
            alt=""
            aria-hidden="true"
            className="blend-screen pointer-events-none absolute -top-4 end-0 h-28 w-44 object-contain opacity-[0.07]"
          />
          <div className="relative z-10 flex items-start gap-2.5">
            <AvatarBadge
              presetId={profile.avatarPresetId}
              customDataUrl={profile.avatarCustomDataUrl}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="font-ui mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#848791]">
                <AppleFlag code={profile.country.code} flag={profile.country.flag} size={15} />
                <span className="text-[#E8E6E1]">{formatBilingualCountry(profile.country)}</span>
                <span aria-hidden="true" className="text-[#3C3F49]">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E8E6E1]">
                  <TraceSeal days={profile.streaks.publicStreak} size="xs" />
                  <span>{profile.streaks.publicStreak}</span>
                </span>
              </div>

              <AppleEmojiTextarea
                textareaRef={composerRef}
                value={publicDraft}
                onChange={(e) => {
                  onPublicDraftChange(e.target.value);
                  if (draftError) setDraftError(null);
                }}
                rows={3}
                dir="auto"
                placeholder={t(lang, 'writePublicPlaceholder')}
                placeholderClassName="text-[#4A4D56]"
                caretClassName="caret-[#E8E6E1]"
                mirrorClassName="text-[15px] leading-relaxed text-[#E8E6E1]"
                className="resize-y text-[15px] leading-relaxed focus:outline-none"
              />

              {draftError && (
                <p className="mt-1 text-[11px] text-[#D89B9B]" role="alert">
                  {draftError}
                </p>
              )}

              {!isSignedIn && onOpenSignIn && (
                <div className="font-ui mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8E6E1]/12 bg-[#060609] px-3 py-1.5 text-[11px] text-[#9C9EA8]">
                  <span>
                    {lang === 'ar'
                      ? 'سجّل الدخول بحساب Google لتظهر يوميتك لجميع المستخدمين حول العالم.'
                      : 'Sign in with Google so your posts appear to everyone worldwide.'}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSignIn}
                    className="shrink-0 cursor-pointer font-semibold text-[#E8E6E1] underline-offset-4 hover:underline"
                  >
                    {lang === 'ar' ? 'تسجيل الدخول' : 'Sign in'}
                  </button>
                </div>
              )}

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E6E1]/10 pt-2.5">
                <div className="flex min-w-0 items-center gap-2 text-[10.5px] text-[#646872]">
                  <span className="truncate">{t(lang, 'unlimitedHint')}</span>
                  {publicDraft.trim().length > 0 && (
                    <span className="shrink-0 text-[#93A8BC]">· {t(lang, 'draftAutoSaved')}</span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono tabular-nums text-[10.5px] text-[#646872]">
                    {countWords(publicDraft)} {t(lang, 'wordsLabel')} · {publicDraft.length}
                  </span>
                  <button
                    type="submit"
                    disabled={!publicDraft.trim() || isPublishing}
                    className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#E8E6E1] px-3.5 text-xs font-semibold text-[#020203] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {isPublishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{t(lang, 'publish')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Unified Feed Control Bar: Green Online Counter + Country Filters + Refresh */}
        <section className="noir-panel space-y-2.5 rounded-xl p-3">
          <div className="font-ui flex flex-wrap items-center justify-between gap-2">
            <OnlineCounter lang={lang} />

            <div className="flex items-center gap-2">
              <span className="font-mono text-[10.5px] tabular-nums text-[#646872]">
                {filteredPosts.length} {lang === 'ar' ? 'منشور' : 'posts'}
              </span>
              <button
                type="button"
                onClick={handleRefreshFeed}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E8E6E1]/16 bg-[#07070A] px-2.5 text-[11px] font-medium text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/40 hover:bg-[#111216]"
              >
                <RefreshCw className="h-3 w-3" />
                <span>{t(lang, 'refreshFeedBtn')}</span>
              </button>
            </div>
          </div>

          {availableCountries.length > 0 && (
            <div className="font-ui flex items-center gap-1.5 overflow-x-auto border-t border-[#E8E6E1]/8 pt-2 pb-0.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCountry('ALL');
                  setPage(1);
                }}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selectedCountry === 'ALL'
                    ? 'bg-[#E8E6E1] text-[#020203]'
                    : 'border border-[#E8E6E1]/12 bg-[#07070A] text-[#848791] hover:text-[#E8E6E1]'
                }`}
              >
                <Globe className="h-3 w-3" />
                <span>{t(lang, 'worldwide')}</span>
              </button>

              {availableCountries.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    setSelectedCountry(c.code);
                    setPage(1);
                  }}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    selectedCountry === c.code
                      ? 'bg-[#E8E6E1] text-[#020203]'
                      : 'border border-[#E8E6E1]/12 bg-[#07070A] text-[#848791] hover:text-[#E8E6E1]'
                  }`}
                >
                  <AppleFlag code={c.code} flag={c.flag} size={14} />
                  <span>{getCountryDisplayName(c, lang)}</span>
                </button>
              ))}
            </div>
          )}
        </section>

      {/* Real Public Diary Cards */}
      <div className="space-y-3">
        {pagePosts.length === 0 ? (
          <div className="noir-panel font-cinema rounded-xl p-8 text-center text-sm text-[#848791]">
            {selectedCountry !== 'ALL' ? t(lang, 'noPostsInCountry') : t(lang, 'emptyRealFeed')}
          </div>
        ) : (
          pagePosts.map((post, idx) => {
            const isCommentsOpen = openCommentsId === post.id;
            const tr = translations[post.id];
            const isTranslating = translatingPostId === post.id;
            const isPickerOpen = pickerPostId === post.id;
            const bilingualCountry = formatBilingualCountry({
              nameAr: post.countryNameAr,
              nameEn: post.countryNameEn,
            });
            const displayedText = tr && !tr.showingOriginal ? tr.text : post.content;

            return (
              <article
                key={post.id}
                className="noir-panel card-smooth relative overflow-hidden rounded-xl p-4 transition-colors hover:border-[#E8E6E1]/22"
              >
                {/* Country flag pinned cleanly in the corner inside every message card */}
                <span
                  title={bilingualCountry}
                  className="pointer-events-none absolute top-3.5 end-3.5 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border border-[#E8E6E1]/14 bg-[#020203]/85"
                >
                  <AppleFlag code={post.countryCode} flag={post.countryFlag} size={18} />
                </span>

                {/* Faint ambient artwork watermark drifting behind each card */}
                <img
                  src={idx % 3 === 0 ? MEDIA.halftoneStars : idx % 3 === 1 ? MEDIA.sigil : MEDIA.infinity}
                  alt=""
                  aria-hidden="true"
                  className="blend-screen pointer-events-none absolute -end-6 -bottom-6 h-24 w-24 object-contain opacity-[0.06]"
                />

                <header className="relative z-10 flex items-center justify-between gap-2 pe-9">
                  <div className="flex min-w-0 items-center gap-2">
                    <AvatarBadge
                      presetId={post.avatarPresetId}
                      customDataUrl={post.avatarCustomDataUrl}
                      size="sm"
                    />
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                      <span className="font-cinema truncate font-medium text-[#E8E6E1]" dir="auto">
                        {bilingualCountry}
                      </span>
                      <span aria-hidden="true" className="text-[#3C3F49]">·</span>
                      <span
                        className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] font-semibold text-[#E8E6E1]"
                        title={`${t(lang, 'flameTitle')} — ${getTraceTierLabel(post.streakCount, lang)}`}
                      >
                        <TraceSeal days={post.streakCount} size="xs" />
                        <span>{post.streakCount}</span>
                      </span>
                      <span aria-hidden="true" className="text-[#3C3F49]">·</span>
                      <time
                        dateTime={post.createdAt}
                        className="font-ui shrink-0 whitespace-nowrap text-[11px] text-[#646872]"
                      >
                        {formatRelativeTime(post.createdAt, lang)}
                      </time>
                    </div>
                  </div>
                </header>

                <p
                  dir="auto"
                  className="font-cinema relative z-10 mt-3 whitespace-pre-wrap text-[15.5px] leading-[1.85] text-[#DCDBD5]"
                >
                  <AppleText text={displayedText} emojiSize={19} />
                </p>

                {post.imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(post.imageDataUrl || null)}
                    className="group relative z-10 mt-3 block w-full cursor-zoom-in overflow-hidden rounded-xl border border-[#E8E6E1]/14 bg-[#020203]"
                  >
                    <img
                      src={post.imageDataUrl}
                      alt=""
                      loading="lazy"
                      className="max-h-80 w-full object-cover transition-transform duration-200 group-hover:scale-[1.01]"
                    />
                  </button>
                )}

                {tr && !tr.showingOriginal && (
                  <p className="font-ui relative z-10 mt-1.5 text-[10.5px] text-[#93A8BC]">
                    {t(lang, 'translatedTo')} {tr.targetLabel}
                  </p>
                )}

                {translationError[post.id] && (
                  <p className="font-ui relative z-10 mt-1.5 text-[11px] text-[#D89B9B]">
                    {translationError[post.id]}
                  </p>
                )}

                <div className="font-ui relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E6E1]/8 pt-2">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => onToggleLike(post.id)}
                      className={`inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium transition-colors ${
                        post.likedByMe ? 'text-[#E8E6E1]' : 'text-[#848791] hover:text-[#E8E6E1]'
                      }`}
                    >
                      <Heart className="h-3.5 w-3.5" fill={post.likedByMe ? '#E8E6E1' : 'none'} />
                      <span className="font-mono tabular-nums">{post.likes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOpenCommentsId(isCommentsOpen ? null : post.id)}
                      className={`inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium transition-colors ${
                        isCommentsOpen ? 'text-[#E8E6E1]' : 'text-[#848791] hover:text-[#E8E6E1]'
                      }`}
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span className="font-mono tabular-nums">
                        {Math.max(
                          (liveCommentsByPost[post.id] ?? post.comments).length,
                          post.commentsCount ?? 0
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyPost(displayedText)}
                      title={t(lang, 'copyPost')}
                      aria-label={t(lang, 'copyPost')}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#646872] transition-colors hover:text-[#E8E6E1]"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {tr && (
                      <button
                        type="button"
                        onClick={() =>
                          setTranslations((prev) => ({
                            ...prev,
                            [post.id]: { ...prev[post.id], showingOriginal: !prev[post.id].showingOriginal },
                          }))
                        }
                        className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] text-[#848791] hover:text-[#E8E6E1]"
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                        <span>{tr.showingOriginal ? tr.targetLabel : t(lang, 'showOriginal')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPickerPostId(isPickerOpen ? null : post.id)}
                      disabled={isTranslating}
                      className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-[#E8E6E1]/14 bg-[#040406] px-2 py-0.5 text-[10.5px] font-medium text-[#B8BAC2] transition-colors hover:border-[#E8E6E1]/40 hover:text-[#E8E6E1] disabled:opacity-50"
                    >
                      {isTranslating ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Languages className="h-3 w-3" />
                      )}
                      <span>{isTranslating ? t(lang, 'translating') : t(lang, 'translateBtn')}</span>
                    </button>
                  </div>
                </div>

                {isPickerOpen && (
                  <div className="animate-fade-soft relative z-10 mt-2.5 rounded-lg border border-[#E8E6E1]/14 bg-[#040406] p-2">
                    <div className="font-ui flex flex-wrap gap-1">
                      {TRANSLATE_LANGUAGES.map((l) => (
                        <button
                          key={l.code}
                          type="button"
                          onClick={() => handleTranslate(post, l.code)}
                          className="cursor-pointer rounded border border-[#E8E6E1]/12 bg-[#0A0B0E] px-2 py-0.5 text-[10.5px] text-[#D2D4DC] transition-colors hover:border-[#93A8BC] hover:text-[#FFFFFF]"
                        >
                          {lang === 'ar' ? l.labelAr : l.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isCommentsOpen && (
                  <div className="relative z-10 mt-3 space-y-2 border-t border-[#E8E6E1]/8 pt-2.5">
                    {(liveCommentsByPost[post.id] ?? post.comments).length === 0 ? (
                      <p className="font-cinema text-xs text-[#646872]">{t(lang, 'noCommentsYet')}</p>
                    ) : (
                      <div className="space-y-2">
                        {(liveCommentsByPost[post.id] ?? post.comments).map((c) => (
                          <div key={c.id} className="flex items-start gap-2">
                            <AvatarBadge
                              presetId={c.avatarPresetId}
                              customDataUrl={c.avatarCustomDataUrl}
                              size="xs"
                            />
                            <div className="min-w-0 flex-1 rounded-lg border border-[#E8E6E1]/10 bg-[#040406]/85 px-3 py-1.5">
                              <div className="font-ui flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#848791]">
                                <AppleFlag code={c.countryCode} flag={c.countryFlag} size={13} />
                                <span className="font-medium text-[#D2D4DC]" dir="auto">
                                  {formatBilingualCountry({ nameAr: c.countryNameAr, nameEn: c.countryNameEn })}
                                </span>
                                <span aria-hidden="true" className="text-[#3C3F49]">·</span>
                                <span className="text-[#5C5F69]">{formatRelativeTime(c.createdAt, lang)}</span>
                              </div>
                              <p className="font-cinema mt-0.5 whitespace-pre-wrap text-[13.5px] text-[#E8E6E1]">
                                <AppleText text={c.text} emojiSize={16} />
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={(e) => handleCommentSubmit(post.id, e)} className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <AppleEmojiInput
                          wrapperClassName="min-w-0 flex-1 rounded-md border border-[#E8E6E1]/14 bg-[#040406] focus-within:border-[#93A8BC]/70"
                          value={commentDrafts[post.id] ?? ''}
                          onChange={(e) => {
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }));
                            if (commentErrors[post.id]) {
                              setCommentErrors((prev) => {
                                const next = { ...prev };
                                delete next[post.id];
                                return next;
                              });
                            }
                          }}
                          dir="auto"
                          placeholder={t(lang, 'writeCommentPlaceholder')}
                          placeholderClassName="text-[#4A4D56]"
                          caretClassName="caret-[#E8E6E1]"
                          mirrorClassName="px-3 text-sm text-[#E8E6E1]"
                          className="h-9 px-3 text-sm focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label={t(lang, 'sendComment')}
                          className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-[#E8E6E1] px-3 text-[11px] font-semibold text-[#020203] hover:bg-white"
                        >
                          <Send className="h-3 w-3" />
                        </button>
                      </div>
                      {commentErrors[post.id] && (
                        <p className="font-ui text-[10.5px] text-[#D89B9B]">{commentErrors[post.id]}</p>
                      )}
                    </form>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

        {/* Compact Pagination */}
        {totalPages > 1 && (
          <div className="font-ui space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-[#E8E6E1]/14 bg-[#07070A] px-3 py-1.5 text-[11px] font-medium text-[#E8E6E1] hover:border-[#E8E6E1]/40 disabled:cursor-not-allowed disabled:opacity-35"
              >
                {isRtl ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
                <span>{t(lang, 'previousPage')}</span>
              </button>
              <span className="font-mono tabular-nums text-[11px] text-[#848791]">
                {t(lang, 'pageOf', { current: safePage, total: totalPages })}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border border-[#E8E6E1]/14 bg-[#07070A] px-3 py-1.5 text-[11px] font-medium text-[#E8E6E1] hover:border-[#E8E6E1]/40 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <span>{t(lang, 'nextPage')}</span>
                {isRtl ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="hidden text-center text-[10px] text-[#50535D] md:block">
              {t(lang, 'keyboardHint')}
            </p>
          </div>
        )}
        </div>
      </div>

      {/* Secondary Sticky Studio Column (iPad & Laptop side-by-side; dedicated tab on Phone) */}
      <aside
        className={`min-w-0 space-y-4 md:sticky md:top-[68px] ${
          mobileSection === 'studio' ? 'block' : 'hidden md:block'
        }`}
      >
        <SilentEyeShowcase lang={lang} onToast={onCopied} />

        <div className="relative flex h-14 items-center justify-between overflow-hidden rounded-xl border border-[#E8E6E1]/10 bg-[#040406] px-4">
          <img
            src={MEDIA.flameWalker}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 start-0 h-full w-44 object-cover opacity-[0.2] grayscale contrast-125"
          />
          <img
            src={MEDIA.vinyl}
            alt=""
            aria-hidden="true"
            className="blend-screen animate-slow-spin pointer-events-none absolute -end-6 top-1/2 h-24 w-24 -translate-y-1/2 object-contain opacity-[0.16]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[#040406]/85 to-[#040406]/70" />
          <span className="font-cinema relative z-10 text-xs italic text-[#8E919B]">
            {lang === 'ar'
              ? '«كل يومٍ يُكتب… يبقى أثراً لا يمحوه النسيان.»'
              : '“Every written day remains a trace oblivion cannot erase.”'}
          </span>
        </div>
      </aside>

      <ShareCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        lang={lang}
        streakCount={profile.streaks.publicStreak}
        country={profile.country}
        onCopied={onCopied}
      />

      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxUrl(null)}
          className="animate-fade-soft fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label={t(lang, 'close')}
            className="absolute top-4 end-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E8E6E1]/20 bg-[#050507] text-[#E8E6E1] hover:bg-[#111216]"
          >
            <X className="h-4 w-4" />
          </button>
          <img
            src={lightboxUrl}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-full rounded-xl border border-[#E8E6E1]/18 object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
