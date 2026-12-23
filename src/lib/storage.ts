import {
  DraftState,
  LeaderboardEntry,
  PrivateDiaryEntry,
  PublicPost,
  SijillStore,
  UserProfile,
} from '../types';
import { DEFAULT_COUNTRY } from './countries';

export const STORAGE_KEY = 'sijill_app_store_v1';
export const SEEN_POSTS_KEY = 'sijill_seen_post_ids_v1';
export const RESTORE_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours

export function loadSeenPostIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_POSTS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

export function saveSeenPostIds(ids: Set<string>): void {
  try {
    const arr = Array.from(ids);
    window.localStorage.setItem(SEEN_POSTS_KEY, JSON.stringify(arr.slice(-500)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getTodayKey(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const EMPTY_DRAFTS: DraftState = {
  publicDraft: '',
  diaryDraftTitle: '',
  diaryDraftContent: '',
  diaryDraftImportant: false,
};

function makeDateKeyFromDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const LEGACY_DEMO_DIARY_IDS = new Set(['priv-1', 'priv-2', 'priv-3', 'priv-4']);

export function getLocalDateKeyFromIso(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return makeDateKeyFromDate(d);
}

/**
 * Computes the exact consecutive daily streak (ending today or yesterday)
 * directly from real YYYY-MM-DD date keys. Never fabricates or inflates counts.
 */
export function computeRealStreak(dateKeys: string[]): {
  streak: number;
  lastDate: string | null;
  missedYesterdayStreak: number;
} {
  const valid = dateKeys.filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k));
  if (valid.length === 0) {
    return { streak: 0, lastDate: null, missedYesterdayStreak: 0 };
  }
  const unique = new Set(valid);
  const sortedDesc = Array.from(unique).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const lastDate = sortedDesc[0];

  const today = getTodayKey(0);
  const yesterday = getTodayKey(-1);
  const twoDaysAgo = getTodayKey(-2);

  const countBackwardFrom = (startKey: string): number => {
    const [y, m, d] = startKey.split('-').map(Number);
    const cursor = new Date(y, (m || 1) - 1, d || 1);
    let count = 0;
    while (unique.has(makeDateKeyFromDate(cursor))) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  };

  if (unique.has(today)) {
    return { streak: countBackwardFrom(today), lastDate: today, missedYesterdayStreak: 0 };
  }
  if (unique.has(yesterday)) {
    return { streak: countBackwardFrom(yesterday), lastDate: yesterday, missedYesterdayStreak: 0 };
  }
  if (unique.has(twoDaysAgo)) {
    return { streak: 0, lastDate, missedYesterdayStreak: countBackwardFrom(twoDaysAgo) };
  }
  return { streak: 0, lastDate, missedYesterdayStreak: 0 };
}

export function computeRealStreaksForUser(
  uid: string,
  posts: PublicPost[],
  privateEntries: PrivateDiaryEntry[]
): {
  publicStreak: number;
  publicLastPostDate: string | null;
  publicMissedYesterdayStreak: number;
  privateStreak: number;
  privateLastPostDate: string | null;
  privateMissedYesterdayStreak: number;
} {
  const publicDateKeys = posts
    .filter((p) => !p.isDemo && p.authorId === uid)
    .map((p) => getLocalDateKeyFromIso(p.createdAt))
    .filter((k): k is string => Boolean(k));

  const privateDateKeys = privateEntries
    .filter((e) => !LEGACY_DEMO_DIARY_IDS.has(e.id))
    .map((e) =>
      e.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(e.dateKey)
        ? e.dateKey
        : getLocalDateKeyFromIso(e.createdAt)
    )
    .filter((k): k is string => Boolean(k));

  const pub = computeRealStreak(publicDateKeys);
  const priv = computeRealStreak(privateDateKeys);

  return {
    publicStreak: pub.streak,
    publicLastPostDate: pub.lastDate,
    publicMissedYesterdayStreak: pub.missedYesterdayStreak,
    privateStreak: priv.streak,
    privateLastPostDate: priv.lastDate,
    privateMissedYesterdayStreak: priv.missedYesterdayStreak,
  };
}

export function buildSeedStore(): SijillStore {
  const currentUserProfile: UserProfile = {
    uid: 'local-user-main',
    isSignedIn: false,
    localAccountLabel: null,
    avatarPresetId: null,
    avatarCustomDataUrl: null,
    country: DEFAULT_COUNTRY,
    diaryPin: null,
    diaryPasswordHash: null,
    diaryPasswordSalt: null,
    diaryPaperTheme: 'night',
    diaryAuthorName: '',
    streaks: {
      publicStreak: 0,
      publicLastPostDate: null,
      publicRestore: null,
      privateStreak: 0,
      privateLastPostDate: null,
      privateRestore: null,
      restoresRemaining: 3,
    },
  };

  const posts: PublicPost[] = [];

  const seedLeaderboard: LeaderboardEntry[] = [];

  const privateEntries: PrivateDiaryEntry[] = [];

  return {
    language: 'ar',
    profile: currentUserProfile,
    posts,
    privateEntries,
    seedLeaderboard,
    drafts: { ...EMPTY_DRAFTS },
    hasInitialized: true,
  };
}

export function loadStore(): SijillStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedStore();
      saveStore(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<SijillStore>;
    if (!parsed || !parsed.profile || !Array.isArray(parsed.posts)) {
      const seed = buildSeedStore();
      saveStore(seed);
      return seed;
    }

    const profile: UserProfile = {
      ...parsed.profile,
      diaryPin:
        typeof parsed.profile.diaryPin === 'string' && parsed.profile.diaryPin.trim().length >= 4
          ? parsed.profile.diaryPin
          : null,
      diaryPasswordHash:
        typeof parsed.profile.diaryPasswordHash === 'string' ? parsed.profile.diaryPasswordHash : null,
      diaryPasswordSalt:
        typeof parsed.profile.diaryPasswordSalt === 'string' ? parsed.profile.diaryPasswordSalt : null,
      diaryPaperTheme: parsed.profile.diaryPaperTheme === 'film' ? 'film' : 'night',
      diaryAuthorName:
        typeof parsed.profile.diaryAuthorName === 'string' ? parsed.profile.diaryAuthorName : '',
    };

    const now = Date.now();
    const cleanedPosts: PublicPost[] = parsed.posts
      .filter((p) => !p.isDemo)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const privateEntries: PrivateDiaryEntry[] = Array.isArray(parsed.privateEntries)
      ? parsed.privateEntries
          .filter(
            (entry) => !(entry.authorId === 'local-user-main' && LEGACY_DEMO_DIARY_IDS.has(entry.id))
          )
          .map((entry, idx) => ({
            ...entry,
            title:
              typeof entry.title === 'string' && entry.title.trim()
                ? entry.title
                : `بطاقة ${entry.dateKey || idx + 1}`,
            isImportant: Boolean(entry.isImportant),
            imageIds: Array.isArray(entry.imageIds)
              ? entry.imageIds.filter((id): id is string => typeof id === 'string')
              : [],
            passwordHash: typeof entry.passwordHash === 'string' ? entry.passwordHash : null,
            passwordSalt: typeof entry.passwordSalt === 'string' ? entry.passwordSalt : null,
          }))
      : [];

    const real = computeRealStreaksForUser(profile.uid, cleanedPosts, privateEntries);
    const validPublicRestore =
      profile.streaks.publicRestore &&
      profile.streaks.publicRestore.expiresAt > now &&
      real.publicMissedYesterdayStreak > 0
        ? {
            savedStreak: real.publicMissedYesterdayStreak,
            expiresAt: profile.streaks.publicRestore.expiresAt,
          }
        : null;
    const validPrivateRestore =
      profile.streaks.privateRestore &&
      profile.streaks.privateRestore.expiresAt > now &&
      real.privateMissedYesterdayStreak > 0
        ? {
            savedStreak: real.privateMissedYesterdayStreak,
            expiresAt: profile.streaks.privateRestore.expiresAt,
          }
        : null;

    profile.streaks = {
      ...profile.streaks,
      publicStreak: real.publicStreak,
      publicLastPostDate: real.publicLastPostDate,
      publicRestore: validPublicRestore,
      privateStreak: real.privateStreak,
      privateLastPostDate: real.privateLastPostDate,
      privateRestore: validPrivateRestore,
    };

    const drafts: DraftState = {
      publicDraft: parsed.drafts?.publicDraft ?? '',
      diaryDraftTitle: parsed.drafts?.diaryDraftTitle ?? '',
      diaryDraftContent: parsed.drafts?.diaryDraftContent ?? '',
      diaryDraftImportant: Boolean(parsed.drafts?.diaryDraftImportant),
    };

    return {
      language: parsed.language === 'en' ? 'en' : 'ar',
      profile,
      posts: cleanedPosts,
      privateEntries,
      seedLeaderboard: [],
      drafts,
      hasInitialized: true,
    };
  } catch {
    return buildSeedStore();
  }
}

export function saveStore(store: SijillStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
