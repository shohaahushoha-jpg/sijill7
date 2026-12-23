export type Language = 'ar' | 'en';

export type TabView = 'feed' | 'diary' | 'account';

export interface CountryInfo {
  code: string;
  nameAr: string;
  nameEn: string;
  flag: string;
}

export interface RestoreWindow {
  savedStreak: number;
  expiresAt: number;
}

export interface StreakState {
  publicStreak: number;
  publicLastPostDate: string | null;
  publicRestore: RestoreWindow | null;
  privateStreak: number;
  privateLastPostDate: string | null;
  privateRestore: RestoreWindow | null;
  restoresRemaining: number; // max 3
}

export interface AvatarPreset {
  id: string;
  labelAr: string;
  labelEn: string;
  bg: string;
  fg: string;
  symbol: string;
  imageUrl?: string;
}

export interface UserProfile {
  uid: string;
  isSignedIn: boolean;
  localAccountLabel: string | null;
  avatarPresetId: string | null;
  avatarCustomDataUrl: string | null;
  country: CountryInfo;
  streaks: StreakState;
  /** Legacy global lock field kept optional for backward compatibility */
  diaryPin?: string | null;
  /** Optional master password hash to lock entry to Private Diary tab (user-controlled) */
  diaryPasswordHash?: string | null;
  diaryPasswordSalt?: string | null;
  diaryPaperTheme?: 'film' | 'night';
  /** Owner signature name printed on every private diary sheet */
  diaryAuthorName?: string;
}

export interface PostComment {
  id: string;
  authorId: string;
  countryCode: string;
  countryNameAr: string;
  countryNameEn: string;
  countryFlag: string;
  avatarPresetId: string | null;
  avatarCustomDataUrl: string | null;
  text: string;
  createdAt: string;
}

export interface PublicPost {
  id: string;
  authorId: string;
  countryCode: string;
  countryNameAr: string;
  countryNameEn: string;
  countryFlag: string;
  avatarPresetId: string | null;
  avatarCustomDataUrl: string | null;
  imageDataUrl?: string | null;
  streakCount: number;
  content: string;
  createdAt: string;
  likes: number;
  likedByMe: boolean;
  commentsCount?: number;
  comments: PostComment[];
  isDemo?: boolean;
}

export interface PrivateDiaryEntry {
  id: string;
  authorId: string;
  title: string;
  content: string;
  dateKey: string; // YYYY-MM-DD
  createdAt: string;
  isImportant?: boolean;
  authorName?: string;
  /** IDs of attached photos stored safely in IndexedDB */
  imageIds?: string[];
  /** Per-sheet SHA-256 salted password hash (if this sheet is locked) */
  passwordHash?: string | null;
  /** Unique salt stored alongside passwordHash */
  passwordSalt?: string | null;
}

export interface LeaderboardEntry {
  id: string;
  isCurrentUser?: boolean;
  countryCode: string;
  countryNameAr: string;
  countryNameEn: string;
  countryFlag: string;
  avatarPresetId: string | null;
  avatarCustomDataUrl: string | null;
  streakCount: number;
}

export interface DraftState {
  publicDraft: string;
  diaryDraftTitle: string;
  diaryDraftContent: string;
  diaryDraftImportant: boolean;
}

export interface SijillStore {
  language: Language;
  profile: UserProfile;
  posts: PublicPost[];
  privateEntries: PrivateDiaryEntry[];
  seedLeaderboard: LeaderboardEntry[];
  drafts: DraftState;
  hasInitialized: boolean;
}
