import type {
  CountryInfo,
  Language,
  PostComment,
  PrivateDiaryEntry,
  PublicPost,
  UserProfile,
} from '../types';
import { supabase } from './supabase';

function safeAvatar(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  return url.length <= 200000 ? url : null;
}

function safeCountryCode(code: string | null | undefined): string {
  const cleaned = (code || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (/^[A-Z]{2,4}$/.test(cleaned)) return cleaned;
  return 'JO';
}

function safeNonEmpty(value: string | null | undefined, fallback: string, maxLen: number): string {
  const trimmed = (value || '').trim();
  return (trimmed.length > 0 ? trimmed : fallback).slice(0, maxLen);
}

function mapPublicPostRow(d: Record<string, unknown>): PublicPost {
  return {
    id: typeof d.id === 'string' ? d.id : '',
    authorId: typeof d.author_id === 'string' ? d.author_id : '',
    countryCode: typeof d.country_code === 'string' ? d.country_code : 'JO',
    countryNameAr: typeof d.country_name_ar === 'string' ? d.country_name_ar : '',
    countryNameEn: typeof d.country_name_en === 'string' ? d.country_name_en : '',
    countryFlag: typeof d.country_flag === 'string' ? d.country_flag : '🏳️',
    avatarPresetId: null,
    avatarCustomDataUrl:
      typeof d.avatar_custom_data_url === 'string' ? d.avatar_custom_data_url : null,
    imageDataUrl: typeof d.image_data_url === 'string' ? d.image_data_url : null,
    streakCount: typeof d.streak_count === 'number' ? d.streak_count : 0,
    content: typeof d.content === 'string' ? d.content : '',
    createdAt: typeof d.created_at === 'string' ? d.created_at : new Date().toISOString(),
    likes: typeof d.likes === 'number' ? d.likes : 0,
    likedByMe: false,
    commentsCount: typeof d.comments_count === 'number' ? d.comments_count : 0,
    comments: [],
    isDemo: false,
  };
}

function mapCommentRow(cd: Record<string, unknown>): PostComment {
  return {
    id: typeof cd.id === 'string' ? cd.id : '',
    authorId: typeof cd.author_id === 'string' ? cd.author_id : '',
    countryCode: typeof cd.country_code === 'string' ? cd.country_code : 'JO',
    countryNameAr: typeof cd.country_name_ar === 'string' ? cd.country_name_ar : '',
    countryNameEn: typeof cd.country_name_en === 'string' ? cd.country_name_en : '',
    countryFlag: typeof cd.country_flag === 'string' ? cd.country_flag : '🏳️',
    avatarPresetId: null,
    avatarCustomDataUrl: null,
    text: typeof cd.text === 'string' ? cd.text : '',
    createdAt: typeof cd.created_at === 'string' ? cd.created_at : new Date().toISOString(),
  };
}

function mapPrivateEntryRow(d: Record<string, unknown>, fallbackUid: string): PrivateDiaryEntry {
  return {
    id: typeof d.id === 'string' ? d.id : '',
    authorId: typeof d.author_id === 'string' ? d.author_id : fallbackUid,
    title: typeof d.title === 'string' ? d.title : '',
    content: typeof d.content === 'string' ? d.content : '',
    dateKey: typeof d.date_key === 'string' ? d.date_key : '',
    createdAt: typeof d.created_at === 'string' ? d.created_at : new Date().toISOString(),
    isImportant: Boolean(d.is_important),
    authorName: typeof d.author_name === 'string' && d.author_name ? d.author_name : undefined,
    imageIds: Array.isArray(d.image_ids)
      ? d.image_ids.filter((x): x is string => typeof x === 'string')
      : [],
    passwordHash: typeof d.password_hash === 'string' ? d.password_hash : null,
    passwordSalt: typeof d.password_salt === 'string' ? d.password_salt : null,
  };
}

export interface HydratedCloudProfile {
  country: CountryInfo;
  avatarCustomDataUrl: string | null;
  diaryAuthorName: string;
  diaryPaperTheme: 'film' | 'night';
  diaryPasswordHash: string | null;
  diaryPasswordSalt: string | null;
  language: Language;
  streaks: UserProfile['streaks'];
}

export interface ProfilePatch {
  language?: Language;
  countryCode?: string;
  countryNameAr?: string;
  countryNameEn?: string;
  countryFlag?: string;
  avatarCustomDataUrl?: string | null;
  diaryAuthorName?: string;
  diaryPaperTheme?: 'film' | 'night';
  diaryPasswordHash?: string | null;
  diaryPasswordSalt?: string | null;
  publicStreak?: number;
  publicLastPostDate?: string | null;
  privateStreak?: number;
  privateLastPostDate?: string | null;
  restoresRemaining?: number;
  publicRestoreSaved?: number | null;
  publicRestoreExpiresAt?: number | null;
  privateRestoreSaved?: number | null;
  privateRestoreExpiresAt?: number | null;
}

const PROFILE_COLUMN_MAP: Record<keyof ProfilePatch, string> = {
  language: 'language',
  countryCode: 'country_code',
  countryNameAr: 'country_name_ar',
  countryNameEn: 'country_name_en',
  countryFlag: 'country_flag',
  avatarCustomDataUrl: 'avatar_custom_data_url',
  diaryAuthorName: 'diary_author_name',
  diaryPaperTheme: 'diary_paper_theme',
  diaryPasswordHash: 'diary_password_hash',
  diaryPasswordSalt: 'diary_password_salt',
  publicStreak: 'public_streak',
  publicLastPostDate: 'public_last_post_date',
  privateStreak: 'private_streak',
  privateLastPostDate: 'private_last_post_date',
  restoresRemaining: 'restores_remaining',
  publicRestoreSaved: 'public_restore_saved',
  publicRestoreExpiresAt: 'public_restore_expires_at',
  privateRestoreSaved: 'private_restore_saved',
  privateRestoreExpiresAt: 'private_restore_expires_at',
};

/**
 * Loads the signed-in user's private `public.profiles` row from Supabase.
 * Creates it on first ever sign-in. Stores ZERO name or email for privacy.
 */
export async function ensureAndLoadCloudProfile(
  uid: string,
  fallback: UserProfile,
  language: Language
): Promise<HydratedCloudProfile> {
  const { data: existing, error: selectError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', uid)
    .maybeSingle();

  if (selectError) {
    throw selectError;
  }

  if (!existing) {
    const initialRow = {
      id: uid,
      country_code: safeCountryCode(fallback.country.code),
      country_name_ar: safeNonEmpty(fallback.country.nameAr, 'الأردن', 80),
      country_name_en: safeNonEmpty(fallback.country.nameEn, 'Jordan', 80),
      country_flag: safeNonEmpty(fallback.country.flag, '🇯🇴', 16),
      avatar_custom_data_url: safeAvatar(fallback.avatarCustomDataUrl),
      diary_author_name: (fallback.diaryAuthorName || '').slice(0, 120),
      diary_paper_theme: fallback.diaryPaperTheme === 'film' ? 'film' : 'night',
      diary_password_hash: fallback.diaryPasswordHash || null,
      diary_password_salt: fallback.diaryPasswordSalt || null,
      public_streak: Math.max(0, Math.min(100000, fallback.streaks.publicStreak || 0)),
      public_last_post_date: fallback.streaks.publicLastPostDate || null,
      private_streak: Math.max(0, Math.min(100000, fallback.streaks.privateStreak || 0)),
      private_last_post_date: fallback.streaks.privateLastPostDate || null,
      restores_remaining: Math.max(0, Math.min(3, fallback.streaks.restoresRemaining ?? 3)),
      public_restore_saved: fallback.streaks.publicRestore?.savedStreak ?? null,
      public_restore_expires_at: fallback.streaks.publicRestore?.expiresAt ?? null,
      private_restore_saved: fallback.streaks.privateRestore?.savedStreak ?? null,
      private_restore_expires_at: fallback.streaks.privateRestore?.expiresAt ?? null,
      language,
    };

    const { error: insertError } = await supabase.from('profiles').upsert(initialRow, {
      onConflict: 'id',
    });
    if (insertError) throw insertError;

    return {
      country: fallback.country,
      avatarCustomDataUrl: safeAvatar(fallback.avatarCustomDataUrl),
      diaryAuthorName: fallback.diaryAuthorName || '',
      diaryPaperTheme: fallback.diaryPaperTheme === 'film' ? 'film' : 'night',
      diaryPasswordHash: fallback.diaryPasswordHash || null,
      diaryPasswordSalt: fallback.diaryPasswordSalt || null,
      language,
      streaks: fallback.streaks,
    };
  }

  const d = existing as Record<string, unknown>;
  return {
    country: {
      code: typeof d.country_code === 'string' ? d.country_code : fallback.country.code,
      nameAr: typeof d.country_name_ar === 'string' ? d.country_name_ar : fallback.country.nameAr,
      nameEn: typeof d.country_name_en === 'string' ? d.country_name_en : fallback.country.nameEn,
      flag: typeof d.country_flag === 'string' ? d.country_flag : fallback.country.flag,
    },
    avatarCustomDataUrl:
      typeof d.avatar_custom_data_url === 'string' ? d.avatar_custom_data_url : null,
    diaryAuthorName: typeof d.diary_author_name === 'string' ? d.diary_author_name : '',
    diaryPaperTheme: d.diary_paper_theme === 'film' ? 'film' : 'night',
    diaryPasswordHash: typeof d.diary_password_hash === 'string' ? d.diary_password_hash : null,
    diaryPasswordSalt: typeof d.diary_password_salt === 'string' ? d.diary_password_salt : null,
    language: d.language === 'en' ? 'en' : 'ar',
    streaks: {
      publicStreak: typeof d.public_streak === 'number' ? d.public_streak : 0,
      publicLastPostDate:
        typeof d.public_last_post_date === 'string' ? d.public_last_post_date : null,
      privateStreak: typeof d.private_streak === 'number' ? d.private_streak : 0,
      privateLastPostDate:
        typeof d.private_last_post_date === 'string' ? d.private_last_post_date : null,
      restoresRemaining: typeof d.restores_remaining === 'number' ? d.restores_remaining : 3,
      publicRestore:
        typeof d.public_restore_saved === 'number' &&
        typeof d.public_restore_expires_at === 'number'
          ? { savedStreak: d.public_restore_saved, expiresAt: d.public_restore_expires_at }
          : null,
      privateRestore:
        typeof d.private_restore_saved === 'number' &&
        typeof d.private_restore_expires_at === 'number'
          ? { savedStreak: d.private_restore_saved, expiresAt: d.private_restore_expires_at }
          : null,
    },
  };
}

export async function updateCloudProfile(uid: string, patch: ProfilePatch): Promise<void> {
  const row: Record<string, unknown> = {};
  (Object.keys(patch) as (keyof ProfilePatch)[]).forEach((key) => {
    const col = PROFILE_COLUMN_MAP[key];
    if (col && key in patch) {
      row[col] = patch[key];
    }
  });
  if (Object.keys(row).length === 0) return;

  const { error } = await supabase.from('profiles').update(row).eq('id', uid);
  if (error) throw error;
}

/**
 * Real-time owner-only listener for Private Diary sheets across phones & devices.
 */
export function subscribePrivateEntriesCloud(
  uid: string,
  onEntries: (entries: PrivateDiaryEntry[]) => void
): () => void {
  let active = true;

  const fetchEntries = async () => {
    const { data, error } = await supabase
      .from('private_entries')
      .select('*')
      .eq('author_id', uid)
      .order('created_at', { ascending: false })
      .limit(100);

    if (!active || error || !data) return;
    onEntries(data.map((row) => mapPrivateEntryRow(row as Record<string, unknown>, uid)));
  };

  void fetchEntries();

  const channel = supabase
    .channel(`private-entries-${uid}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'private_entries',
        filter: `author_id=eq.${uid}`,
      },
      () => {
        void fetchEntries();
      }
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export async function createPrivateEntryCloud(
  uid: string,
  entry: PrivateDiaryEntry
): Promise<void> {
  const { error } = await supabase.from('private_entries').upsert(
    {
      id: entry.id,
      author_id: uid,
      title: entry.title.slice(0, 500),
      content: entry.content.slice(0, 200000),
      date_key: entry.dateKey,
      is_important: Boolean(entry.isImportant),
      author_name: (entry.authorName || '').slice(0, 120),
      password_hash: entry.passwordHash || null,
      password_salt: entry.passwordSalt || null,
      image_ids: (entry.imageIds || []).slice(0, 10),
    },
    { onConflict: 'id' }
  );
  if (error) throw error;
}

export async function updatePrivateEntryCloud(
  uid: string,
  entryId: string,
  patch: {
    isImportant?: boolean;
    passwordHash?: string | null;
    passwordSalt?: string | null;
    title?: string;
    content?: string;
  }
): Promise<void> {
  const row: Record<string, unknown> = {};
  if ('isImportant' in patch) row.is_important = Boolean(patch.isImportant);
  if ('passwordHash' in patch) row.password_hash = patch.passwordHash ?? null;
  if ('passwordSalt' in patch) row.password_salt = patch.passwordSalt ?? null;
  if ('title' in patch && typeof patch.title === 'string') row.title = patch.title.slice(0, 500);
  if ('content' in patch && typeof patch.content === 'string') {
    row.content = patch.content.slice(0, 200000);
  }
  if (Object.keys(row).length === 0) return;

  const { error } = await supabase
    .from('private_entries')
    .update(row)
    .eq('id', entryId)
    .eq('author_id', uid);
  if (error) throw error;
}

export async function deletePrivateEntryCloud(uid: string, entryId: string): Promise<void> {
  const { error } = await supabase
    .from('private_entries')
    .delete()
    .eq('id', entryId)
    .eq('author_id', uid);
  if (error) throw error;
}

/**
 * Real-time listener for the global anonymous public feed (latest 50 posts).
 */
export function subscribePublicPostsCloud(
  onPosts: (posts: PublicPost[]) => void,
  onError?: (err: unknown) => void
): () => void {
  let active = true;

  const fetchPosts = async () => {
    const { data, error } = await supabase
      .from('public_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (!active) return;
    if (error) {
      onError?.(error);
      return;
    }
    if (!data) return;
    onPosts(data.map((row) => mapPublicPostRow(row as Record<string, unknown>)));
  };

  void fetchPosts();

  const channel = supabase
    .channel('public-posts-feed')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'public_posts',
      },
      () => {
        void fetchPosts();
      }
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

/**
 * Batch-checks which of the visible post IDs the signed-in user has liked.
 */
export async function loadMyLikedPostIdsCloud(
  postIds: string[],
  uid: string
): Promise<Record<string, boolean>> {
  const result: Record<string, boolean> = {};
  postIds.forEach((id) => {
    result[id] = false;
  });
  if (postIds.length === 0) return result;

  const { data, error } = await supabase
    .from('post_likes')
    .select('post_id')
    .eq('user_id', uid)
    .in('post_id', postIds);

  if (error || !data) return result;
  data.forEach((row) => {
    const postId = (row as { post_id?: unknown }).post_id;
    if (typeof postId === 'string') {
      result[postId] = true;
    }
  });
  return result;
}

/**
 * Real-time listener for a post's comments while its drawer is open.
 */
export function subscribePostCommentsCloud(
  postId: string,
  onComments: (comments: PostComment[]) => void,
  onError?: (err: unknown) => void
): () => void {
  let active = true;

  const fetchComments = async () => {
    const { data, error } = await supabase
      .from('post_comments')
      .select('*')
      .eq('post_id', postId)
      .order('created_at', { ascending: true })
      .limit(50);

    if (!active) return;
    if (error) {
      onError?.(error);
      return;
    }
    if (!data) return;
    onComments(data.map((row) => mapCommentRow(row as Record<string, unknown>)));
  };

  void fetchComments();

  const channel = supabase
    .channel(`post-comments-${postId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'post_comments',
        filter: `post_id=eq.${postId}`,
      },
      () => {
        void fetchComments();
      }
    )
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

/** Loads latest 50 public posts from Supabase (NO PII ever stored). */
export async function loadPublicPostsCloud(currentUid: string | null): Promise<PublicPost[]> {
  const { data, error } = await supabase
    .from('public_posts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw error;
  const posts = (data || []).map((row) => mapPublicPostRow(row as Record<string, unknown>));

  if (currentUid && posts.length > 0) {
    const likedMap = await loadMyLikedPostIdsCloud(
      posts.map((p) => p.id),
      currentUid
    );
    posts.forEach((p) => {
      p.likedByMe = Boolean(likedMap[p.id]);
    });
  }

  return posts;
}

export async function createPublicPostCloud(uid: string, post: PublicPost): Promise<void> {
  const { error } = await supabase.from('public_posts').insert({
    id: post.id,
    author_id: uid,
    country_code: safeCountryCode(post.countryCode),
    country_name_ar: safeNonEmpty(post.countryNameAr, 'الأردن', 80),
    country_name_en: safeNonEmpty(post.countryNameEn, 'Jordan', 80),
    country_flag: safeNonEmpty(post.countryFlag, '🏳️', 16),
    avatar_custom_data_url: safeAvatar(post.avatarCustomDataUrl),
    image_data_url: safeAvatar(post.imageDataUrl),
    streak_count: Math.max(0, Math.min(100000, Math.floor(post.streakCount || 0))),
    content: post.content.slice(0, 200000),
    likes: 0,
    comments_count: 0,
  });
  if (error) throw error;
}

export async function deletePublicPostCloud(postId: string): Promise<void> {
  const { error } = await supabase.from('public_posts').delete().eq('id', postId);
  if (error) throw error;
}

/**
 * Likes or unlikes a post. A PostgreSQL SECURITY DEFINER trigger automatically
 * keeps `public_posts.likes` strictly accurate without permissive UPDATE rules.
 */
export async function toggleLikeCloud(
  postId: string,
  uid: string,
  currentlyLiked: boolean
): Promise<void> {
  if (currentlyLiked) {
    const { error } = await supabase
      .from('post_likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', uid);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('post_likes').upsert(
      { post_id: postId, user_id: uid },
      { onConflict: 'post_id,user_id' }
    );
    if (error) throw error;
  }
}

/**
 * Adds a comment to a post. A PostgreSQL SECURITY DEFINER trigger automatically
 * keeps `public_posts.comments_count` strictly accurate.
 */
export async function addCommentCloud(
  postId: string,
  uid: string,
  comment: PostComment
): Promise<void> {
  const { error } = await supabase.from('post_comments').insert({
    id: comment.id,
    post_id: postId,
    author_id: uid,
    country_code: safeCountryCode(comment.countryCode),
    country_name_ar: safeNonEmpty(comment.countryNameAr, 'الأردن', 80),
    country_name_en: safeNonEmpty(comment.countryNameEn, 'Jordan', 80),
    country_flag: safeNonEmpty(comment.countryFlag, '🏳️', 16),
    text: comment.text.slice(0, 10000),
  });
  if (error) throw error;
}
