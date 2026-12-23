import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, User, PenLine, ArrowUp, Globe } from 'lucide-react';
import {
  CountryInfo,
  DraftState,
  Language,
  PostComment,
  PrivateDiaryEntry,
  PublicPost,
  SijillStore,
  TabView,
} from './types';
import { detectCountryFromIP } from './lib/countries';
import { t } from './lib/i18n';
import {
  EMPTY_DRAFTS,
  RESTORE_WINDOW_MS,
  buildSeedStore,
  computeRealStreaksForUser,
  getTodayKey,
  loadStore,
  saveStore,
} from './lib/storage';
import { deleteDiaryImage, exportAllDiaryImages, saveDiaryImage } from './lib/mediaDb';
import { BootLoader, MonogramS, WatermarkS } from './components/MonogramS';
import { FeedView } from './components/FeedView';
import { PrivateDiaryView } from './components/PrivateDiaryView';
import { AccountView } from './components/AccountView';
import { AccountModal } from './components/AccountModal';
import { GoogleGatePage } from './components/GoogleGatePage';
import { InAppBrowserBanner } from './components/InAppBrowserBanner';
import { AdminModal } from './components/AdminModal';
import { AppleEmoji } from './components/AppleEmoji';
import { preloadAmbientVideos } from './components/AmbientVideo';
import { ALL_AMBIENT_VIDEOS, CORE_AMBIENT_VIDEOS } from './lib/media';
import { generateEntrySalt, hashEntryPassword, verifyEntryPassword } from './lib/security';
import {
  consumeGoogleRedirectResult,
  getCurrentAuthUid,
  isSupabaseConfigured,
  signOutFromSupabase,
  subscribeToSupabaseAuth,
  type SijillAuthUser,
} from './lib/supabase';
import {
  addCommentCloud,
  createPrivateEntryCloud,
  createPublicPostCloud,
  deletePrivateEntryCloud,
  deletePublicPostCloud,
  ensureAndLoadCloudProfile,
  loadMyLikedPostIdsCloud,
  loadPublicPostsCloud,
  subscribePrivateEntriesCloud,
  subscribePublicPostsCloud,
  toggleLikeCloud,
  updateCloudProfile,
  updatePrivateEntryCloud,
} from './lib/supabaseSync';

export default function App() {
  const [store, setStore] = useState<SijillStore>(() => loadStore());
  const [activeTab, setActiveTab] = useState<TabView>('feed');
  const [bootLoading, setBootLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [diaryEntryUnlocked, setDiaryEntryUnlocked] = useState(false);
  const [unlockedSheetIds, setUnlockedSheetIds] = useState<Set<string>>(() => new Set());
  const [focusComposerSignal, setFocusComposerSignal] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [authUser, setAuthUser] = useState<SijillAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudProfileReady, setCloudProfileReady] = useState(false);
  const [isPublishingPost, setIsPublishingPost] = useState(false);
  const cloudProfileReadyRef = useRef(false);
  cloudProfileReadyRef.current = cloudProfileReady;

  const logoClicksRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const storeRef = useRef<SijillStore>(store);
  const lastSyncedUidRef = useRef<string | null>(null);
  const authorNameDebounceRef = useRef<number | null>(null);
  const pendingPostIdsRef = useRef<Set<string>>(new Set());
  const checkedLikeKeysRef = useRef<Set<string>>(new Set());
  const likedMapRef = useRef<Map<string, boolean>>(new Map());

  storeRef.current = store;

  const lang: Language = store.language;

  useEffect(() => {
    const timer = window.setTimeout(() => setBootLoading(false), 550);
    preloadAmbientVideos(CORE_AMBIENT_VIDEOS, ALL_AMBIENT_VIDEOS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    saveStore(store);
  }, [store]);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        setShowScrollTop(window.scrollY > 420);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let active = true;
    detectCountryFromIP().then((detected) => {
      if (!active || !detected) return;
      setStore((prev) => {
        if (prev.profile.country.code === detected.code) return prev;
        return { ...prev, profile: { ...prev.profile, country: detected } };
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const applyCloudPostsSnapshot = useCallback((cloudPosts: PublicPost[]) => {
    setStore((prev) => {
      const prevById = new Map(prev.posts.map((p) => [p.id, p]));
      const cloudIds = new Set(cloudPosts.map((p) => p.id));

      const hydrated = cloudPosts.map((cp) => {
        const existing = prevById.get(cp.id);
        const liked = likedMapRef.current.has(cp.id)
          ? Boolean(likedMapRef.current.get(cp.id))
          : Boolean(existing?.likedByMe);
        return {
          ...cp,
          likedByMe: liked,
          comments: existing?.comments?.length ? existing.comments : cp.comments,
          commentsCount: Math.max(cp.commentsCount ?? 0, existing?.comments?.length ?? 0),
        };
      });

      const inflight = prev.posts.filter(
        (p) => !p.isDemo && pendingPostIdsRef.current.has(p.id) && !cloudIds.has(p.id)
      );

      const merged = [...inflight, ...hydrated];
      const activeUid = getCurrentAuthUid() || prev.profile.uid;
      const real = computeRealStreaksForUser(activeUid, merged, prev.privateEntries);

      return {
        ...prev,
        posts: merged,
        profile: {
          ...prev.profile,
          streaks: {
            ...prev.profile.streaks,
            publicStreak: real.publicStreak,
            publicLastPostDate: real.publicLastPostDate,
          },
        },
      };
    });
  }, []);

  const safeCloudRun = useCallback((task: Promise<unknown>) => {
    task.catch(() => {
      // Cloud sync errors are ignored optimistically until next retry/refresh
    });
  }, []);

  // Complete any pending Google redirect sign-in and subscribe to persisted Supabase Auth state
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthReady(true);
      return;
    }

    let active = true;
    consumeGoogleRedirectResult()
      .then((redirectUser) => {
        if (!active || !redirectUser) return;
        showToast(
          storeRef.current.language === 'ar'
            ? 'تم تسجيل الدخول ومزامنة حسابك سحابياً'
            : 'Signed in & cloud sync active'
        );
      })
      .catch(() => {});

    const unsubscribe = subscribeToSupabaseAuth((user) => {
      if (!active) return;
      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        lastSyncedUidRef.current = null;
        setCloudProfileReady(false);
        setStore((prev) => {
          if (!prev.profile.isSignedIn && prev.profile.uid === 'local-user-main') return prev;
          return {
            ...prev,
            profile: {
              ...prev.profile,
              uid: 'local-user-main',
              isSignedIn: false,
              localAccountLabel: null,
            },
          };
        });
        return;
      }

      // Immediately reflect signed-in status privately (name/email never leaves Account view)
      setStore((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          uid: user.uid,
          isSignedIn: true,
          localAccountLabel: user.email || user.displayName || 'Google User',
        },
      }));
    });

    return () => {
      active = false;
      unsubscribe();
      if (authorNameDebounceRef.current) window.clearTimeout(authorNameDebounceRef.current);
    };
  }, [showToast]);

  // Always-on real-time global feed listener for signed-in users worldwide
  useEffect(() => {
    if (!isSupabaseConfigured || !authReady || !authUser?.uid) return;
    return subscribePublicPostsCloud(
      (cloudPosts) => {
        applyCloudPostsSnapshot(cloudPosts);
      },
      () => {
        // Transient network hiccups automatically reconnect inside Supabase Realtime
      }
    );
  }, [authReady, authUser?.uid, applyCloudPostsSnapshot]);

  // Reset per-user cached like states on account switch/sign-out
  useEffect(() => {
    checkedLikeKeysRef.current.clear();
    likedMapRef.current.clear();
  }, [authUser?.uid]);

  // Check likedByMe only for newly visible post IDs when signed in (zero redundant reads)
  const visiblePostIdsKey = useMemo(
    () => store.posts.filter((p) => !p.isDemo).map((p) => p.id).join(','),
    [store.posts]
  );
  useEffect(() => {
    const uid = authUser?.uid;
    if (!isSupabaseConfigured || !uid || !visiblePostIdsKey) return;
    const ids = visiblePostIdsKey.split(',').filter(Boolean);
    const unseen = ids.filter((id) => !checkedLikeKeysRef.current.has(`${uid}:${id}`));
    if (unseen.length === 0) return;
    unseen.forEach((id) => checkedLikeKeysRef.current.add(`${uid}:${id}`));

    let active = true;
    loadMyLikedPostIdsCloud(unseen, uid)
      .then((map) => {
        if (!active) return;
        Object.entries(map).forEach(([postId, liked]) => {
          likedMapRef.current.set(postId, liked);
        });
        setStore((prev) => ({
          ...prev,
          posts: prev.posts.map((p) =>
            p.id in map ? { ...p, likedByMe: Boolean(map[p.id]) } : p
          ),
        }));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [authUser?.uid, visiblePostIdsKey]);

  // Hydrate private signed-in user profile once auth state is ready
  useEffect(() => {
    if (!isSupabaseConfigured || !authReady || !authUser) return;
    let active = true;

    const uid = authUser.uid;
    if (lastSyncedUidRef.current === uid) {
      return () => {
        active = false;
      };
    }
    if (lastSyncedUidRef.current && lastSyncedUidRef.current !== uid) {
      setUnlockedSheetIds(new Set());
      setDiaryEntryUnlocked(false);
    }
    lastSyncedUidRef.current = uid;
    setCloudProfileReady(false);

    ensureAndLoadCloudProfile(uid, storeRef.current.profile, storeRef.current.language)
      .then((hydrated) => {
        if (!active) return;
        const real = computeRealStreaksForUser(
          uid,
          storeRef.current.posts,
          storeRef.current.privateEntries
        );
        const now = Date.now();
        const validPublicRestore =
          hydrated.streaks.publicRestore &&
          hydrated.streaks.publicRestore.expiresAt > now &&
          real.publicMissedYesterdayStreak > 0
            ? {
                savedStreak: real.publicMissedYesterdayStreak,
                expiresAt: hydrated.streaks.publicRestore.expiresAt,
              }
            : null;
        const validPrivateRestore =
          hydrated.streaks.privateRestore &&
          hydrated.streaks.privateRestore.expiresAt > now &&
          real.privateMissedYesterdayStreak > 0
            ? {
                savedStreak: real.privateMissedYesterdayStreak,
                expiresAt: hydrated.streaks.privateRestore.expiresAt,
              }
            : null;
        setStore((prev) => ({
          ...prev,
          language: hydrated.language,
          profile: {
            ...prev.profile,
            uid,
            isSignedIn: true,
            localAccountLabel: authUser.email || authUser.displayName || 'Google User',
            country: hydrated.country,
            avatarCustomDataUrl: hydrated.avatarCustomDataUrl,
            diaryAuthorName: hydrated.diaryAuthorName,
            diaryPaperTheme: hydrated.diaryPaperTheme,
            diaryPasswordHash: hydrated.diaryPasswordHash,
            diaryPasswordSalt: hydrated.diaryPasswordSalt,
            streaks: {
              ...hydrated.streaks,
              publicStreak: real.publicStreak,
              publicLastPostDate: real.publicLastPostDate,
              publicRestore: validPublicRestore,
              privateStreak: real.privateStreak,
              privateLastPostDate: real.privateLastPostDate,
              privateRestore: validPrivateRestore,
            },
          },
        }));
        cloudProfileReadyRef.current = true;
        setCloudProfileReady(true);
      })
      .catch(() => {
        if (active) lastSyncedUidRef.current = null;
      });

    return () => {
      active = false;
    };
  }, [authReady, authUser]);

  // Real-time owner-only Private Diary sync across phones and devices
  useEffect(() => {
    if (!isSupabaseConfigured || !authReady || !cloudProfileReady || !authUser?.uid) return;
    const uid = authUser.uid;
    return subscribePrivateEntriesCloud(uid, (cloudEntries) => {
      const real = computeRealStreaksForUser(uid, storeRef.current.posts, cloudEntries);
      const prevStreaks = storeRef.current.profile.streaks;
      const validRestore =
        prevStreaks.privateRestore &&
        prevStreaks.privateRestore.expiresAt > Date.now() &&
        real.privateMissedYesterdayStreak > 0
          ? {
              savedStreak: real.privateMissedYesterdayStreak,
              expiresAt: prevStreaks.privateRestore.expiresAt,
            }
          : null;
      setStore((prev) => ({
        ...prev,
        privateEntries: cloudEntries,
        profile: {
          ...prev.profile,
          streaks: {
            ...prev.profile.streaks,
            privateStreak: real.privateStreak,
            privateLastPostDate: real.privateLastPostDate,
            privateRestore: validRestore,
          },
        },
      }));
      if (
        prevStreaks.privateStreak !== real.privateStreak ||
        prevStreaks.privateLastPostDate !== real.privateLastPostDate ||
        Boolean(prevStreaks.privateRestore) !== Boolean(validRestore)
      ) {
        safeCloudRun(
          updateCloudProfile(uid, {
            privateStreak: real.privateStreak,
            privateLastPostDate: real.privateLastPostDate,
            privateRestoreSaved: validRestore?.savedStreak ?? null,
            privateRestoreExpiresAt: validRestore?.expiresAt ?? null,
          })
        );
      }
    });
  }, [authReady, cloudProfileReady, authUser?.uid, safeCloudRun]);

  const handleToggleLanguage = () => {
    const nextLang: Language = storeRef.current.language === 'ar' ? 'en' : 'ar';
    setStore((prev) => ({ ...prev, language: nextLang }));
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(updateCloudProfile(authUser.uid, { language: nextLang }));
    }
  };

  const handleLogoClick = () => {
    const now = Date.now();
    const recent = logoClicksRef.current.filter((ts) => now - ts < 2400);
    recent.push(now);
    logoClicksRef.current = recent;
    if (recent.length >= 5) {
      logoClicksRef.current = [];
      setAdminModalOpen(true);
    } else {
      setActiveTab('feed');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Re-lock opened sheets and optional diary entry gate whenever leaving the diary tab
  const handleSelectTab = (tab: TabView) => {
    if (activeTab === 'diary' && tab !== 'diary') {
      if (unlockedSheetIds.size > 0) setUnlockedSheetIds(new Set());
      if (diaryEntryUnlocked) setDiaryEntryUnlocked(false);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickWrite = () => {
    setActiveTab('feed');
    setFocusComposerSignal((n) => n + 1);
  };

  const handlePublicDraftChange = (text: string) => {
    setStore((prev) => ({ ...prev, drafts: { ...prev.drafts, publicDraft: text } }));
  };

  const handleDiaryDraftChange = (patch: Partial<DraftState>) => {
    setStore((prev) => ({ ...prev, drafts: { ...prev.drafts, ...patch } }));
  };

  const handleRefreshGlobalFeed = useCallback(async () => {
    try {
      const cloudPosts = await loadPublicPostsCloud(getCurrentAuthUid() || authUser?.uid || null);
      applyCloudPostsSnapshot(cloudPosts);
    } catch {
      // Live listener will automatically sync when connection recovers
    }
  }, [applyCloudPostsSnapshot, authUser?.uid]);

  const handlePublishPost = async (content: string, imageDataUrl?: string | null) => {
    const uid = getCurrentAuthUid() || authUser?.uid;
    if (!uid) {
      setAccountModalOpen(true);
      showToast(
        lang === 'ar'
          ? 'سجّل الدخول بحساب Google لنشر يوميتك للجميع حول العالم'
          : 'Sign in with Google to publish and share globally'
      );
      return;
    }

    const today = getTodayKey();
    const prev = storeRef.current;
    const safePostImage =
      imageDataUrl && imageDataUrl.length <= 120000 ? imageDataUrl : null;
    const randSuffix = Math.random().toString(36).slice(2, 8);
    const newPost: PublicPost = {
      id: `post-${Date.now()}-${randSuffix}`,
      authorId: uid,
      countryCode: prev.profile.country.code,
      countryNameAr: prev.profile.country.nameAr,
      countryNameEn: prev.profile.country.nameEn,
      countryFlag: prev.profile.country.flag,
      avatarPresetId: prev.profile.avatarPresetId,
      avatarCustomDataUrl: prev.profile.avatarCustomDataUrl,
      imageDataUrl: safePostImage,
      streakCount: 1,
      content,
      createdAt: new Date().toISOString(),
      likes: 0,
      likedByMe: false,
      commentsCount: 0,
      comments: [],
      isDemo: false,
    };

    const nextPosts = [newPost, ...prev.posts];
    const real = computeRealStreaksForUser(uid, nextPosts, prev.privateEntries);
    const nextStreak = real.publicStreak;
    newPost.streakCount = nextStreak;

    pendingPostIdsRef.current.add(newPost.id);
    setIsPublishingPost(true);
    setStore((current) => ({
      ...current,
      profile: {
        ...current.profile,
        streaks: {
          ...current.profile.streaks,
          publicStreak: nextStreak,
          publicLastPostDate: today,
          publicRestore: null,
        },
      },
      posts: [newPost, ...current.posts].map((p) =>
        !p.isDemo && p.authorId === uid ? { ...p, streakCount: nextStreak } : p
      ),
      drafts: { ...current.drafts, publicDraft: '' },
    }));

    try {
      await createPublicPostCloud(uid, newPost);
      pendingPostIdsRef.current.delete(newPost.id);
      if (cloudProfileReadyRef.current) {
        safeCloudRun(
          updateCloudProfile(uid, {
            publicStreak: nextStreak,
            publicLastPostDate: today,
            publicRestoreSaved: null,
            publicRestoreExpiresAt: null,
          })
        );
      }
      showToast(t(lang, 'toastPublished'));
    } catch {
      pendingPostIdsRef.current.delete(newPost.id);
      setStore((current) => {
        const rolledBack = current.posts.filter((p) => p.id !== newPost.id);
        const restored = computeRealStreaksForUser(uid, rolledBack, current.privateEntries);
        return {
          ...current,
          posts: rolledBack,
          drafts: { ...current.drafts, publicDraft: content },
          profile: {
            ...current.profile,
            streaks: {
              ...current.profile.streaks,
              publicStreak: restored.publicStreak,
              publicLastPostDate: restored.publicLastPostDate,
            },
          },
        };
      });
      showToast(
        lang === 'ar'
          ? 'تعذّر نشر اليومية الآن — تأكد من الاتصال وحاول مجدداً'
          : 'Could not publish right now — check your connection and retry'
      );
    } finally {
      setIsPublishingPost(false);
    }
  };

  const handleToggleLike = async (postId: string) => {
    const uid = getCurrentAuthUid() || authUser?.uid;
    if (!uid) {
      setAccountModalOpen(true);
      showToast(
        lang === 'ar'
          ? 'سجّل الدخول بحساب Google للتفاعل مع اليوميات'
          : 'Sign in with Google to like posts'
      );
      return;
    }

    const targetPost = storeRef.current.posts.find((p) => p.id === postId);
    if (!targetPost) return;
    const wasLiked = targetPost.likedByMe;

    likedMapRef.current.set(postId, !wasLiked);
    setStore((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => {
        if (p.id !== postId) return p;
        const likedByMe = !p.likedByMe;
        return { ...p, likedByMe, likes: Math.max(0, p.likes + (likedByMe ? 1 : -1)) };
      }),
    }));

    if (!targetPost.isDemo) {
      try {
        await toggleLikeCloud(postId, uid, wasLiked);
      } catch {
        likedMapRef.current.set(postId, wasLiked);
        setStore((prev) => ({
          ...prev,
          posts: prev.posts.map((p) =>
            p.id === postId
              ? { ...p, likedByMe: wasLiked, likes: Math.max(0, p.likes + (wasLiked ? 1 : -1)) }
              : p
          ),
        }));
        showToast(
          lang === 'ar' ? 'تعذّر تسجيل الإعجاب الآن' : 'Could not update like right now'
        );
      }
    }
  };

  const handleAddComment = async (postId: string, text: string) => {
    const uid = getCurrentAuthUid() || authUser?.uid;
    if (!uid) {
      setAccountModalOpen(true);
      showToast(
        lang === 'ar'
          ? 'سجّل الدخول بحساب Google لإضافة تعليق'
          : 'Sign in with Google to add a comment'
      );
      return;
    }

    const prev = storeRef.current;
    const targetPost = prev.posts.find((p) => p.id === postId);
    if (!targetPost) return;

    const newComment: PostComment = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      authorId: uid,
      countryCode: prev.profile.country.code,
      countryNameAr: prev.profile.country.nameAr,
      countryNameEn: prev.profile.country.nameEn,
      countryFlag: prev.profile.country.flag,
      avatarPresetId: prev.profile.avatarPresetId,
      avatarCustomDataUrl: prev.profile.avatarCustomDataUrl,
      text,
      createdAt: new Date().toISOString(),
    };

    setStore((current) => ({
      ...current,
      posts: current.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [...p.comments, newComment],
              commentsCount: Math.max(p.comments.length + 1, (p.commentsCount ?? 0) + 1),
            }
          : p
      ),
    }));

    if (!targetPost.isDemo) {
      try {
        await addCommentCloud(postId, uid, newComment);
      } catch {
        setStore((current) => ({
          ...current,
          posts: current.posts.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  comments: p.comments.filter((c) => c.id !== newComment.id),
                  commentsCount: Math.max(0, (p.commentsCount ?? 1) - 1),
                }
              : p
          ),
        }));
        showToast(
          lang === 'ar' ? 'تعذّر إرسال التعليق الآن' : 'Could not send comment right now'
        );
      }
    }
  };

  const handleUnlockDiaryEntry = async (password: string): Promise<boolean> => {
    const hash = store.profile.diaryPasswordHash;
    if (!hash) return true;
    const ok = await verifyEntryPassword(password, store.profile.diaryPasswordSalt, hash);
    if (ok) {
      setDiaryEntryUnlocked(true);
      showToast(t(lang, 'toastSheetUnlocked'));
      return true;
    }
    return false;
  };

  const handleSaveDiaryEntryLock = async (password: string) => {
    const salt = generateEntrySalt();
    const hash = await hashEntryPassword(password, salt);
    setStore((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        diaryPasswordHash: hash,
        diaryPasswordSalt: salt,
      },
    }));
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          diaryPasswordHash: hash,
          diaryPasswordSalt: salt,
        })
      );
    }
    setDiaryEntryUnlocked(true);
    showToast(t(lang, 'toastDiaryLockEnabled'));
  };

  const handleRemoveDiaryEntryLock = () => {
    setStore((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        diaryPasswordHash: null,
        diaryPasswordSalt: null,
      },
    }));
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          diaryPasswordHash: null,
          diaryPasswordSalt: null,
        })
      );
    }
    setDiaryEntryUnlocked(false);
    showToast(t(lang, 'toastDiaryLockDisabled'));
  };

  const handleLockDiaryEntryNow = () => {
    setUnlockedSheetIds(new Set());
    setDiaryEntryUnlocked(false);
    showToast(t(lang, 'toastLocked'));
  };

  const handleUpdateDiaryAuthorName = (name: string) => {
    setStore((prev) => ({ ...prev, profile: { ...prev.profile, diaryAuthorName: name } }));
    if (authUser?.uid && cloudProfileReady) {
      const uid = authUser.uid;
      if (authorNameDebounceRef.current) window.clearTimeout(authorNameDebounceRef.current);
      authorNameDebounceRef.current = window.setTimeout(() => {
        safeCloudRun(updateCloudProfile(uid, { diaryAuthorName: name.slice(0, 120) }));
      }, 1000);
    }
  };

  const handleTogglePaperTheme = (theme: 'film' | 'night') => {
    setStore((prev) => ({ ...prev, profile: { ...prev.profile, diaryPaperTheme: theme } }));
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(updateCloudProfile(authUser.uid, { diaryPaperTheme: theme }));
    }
  };

  const handleSavePrivateEntry = async (
    title: string,
    content: string,
    isImportant: boolean,
    password?: string,
    imageIds?: string[]
  ) => {
    const today = getTodayKey();
    const cleanedPwd = password?.trim() || '';
    const salt = cleanedPwd ? generateEntrySalt() : null;
    const hash = cleanedPwd && salt ? await hashEntryPassword(cleanedPwd, salt) : null;
    const prev = storeRef.current;
    const uid = authUser?.uid || prev.profile.uid;
    const safeTitle = title.trim() || (lang === 'ar' ? 'ورقة بلا عنوان' : 'Untitled sheet');

    const entry: PrivateDiaryEntry = {
      id: `priv-${Date.now()}`,
      authorId: uid,
      authorName: prev.profile.diaryAuthorName?.trim() || undefined,
      title: safeTitle,
      content,
      dateKey: today,
      createdAt: new Date().toISOString(),
      isImportant,
      imageIds: Array.isArray(imageIds) && imageIds.length > 0 ? imageIds : [],
      passwordHash: hash,
      passwordSalt: salt,
    };

    const nextEntries = [entry, ...prev.privateEntries];
    const real = computeRealStreaksForUser(uid, prev.posts, nextEntries);
    const nextPrivateStreak = real.privateStreak;

    setStore((current) => ({
      ...current,
      profile: {
        ...current.profile,
        streaks: {
          ...current.profile.streaks,
          privateStreak: nextPrivateStreak,
          privateLastPostDate: today,
          privateRestore: null,
        },
      },
      privateEntries: [entry, ...current.privateEntries],
      drafts: {
        ...current.drafts,
        diaryDraftTitle: '',
        diaryDraftContent: '',
        diaryDraftImportant: false,
      },
    }));

    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(createPrivateEntryCloud(authUser.uid, entry));
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          privateStreak: nextPrivateStreak,
          privateLastPostDate: today,
          privateRestoreSaved: null,
          privateRestoreExpiresAt: null,
        })
      );
    }

    showToast(hash ? t(lang, 'toastSheetLocked') : t(lang, 'toastDiarySaved'));
  };

  const handleUnlockSheet = async (entryId: string, password: string): Promise<boolean> => {
    const target = store.privateEntries.find((e) => e.id === entryId);
    if (!target || !target.passwordHash) return true;
    const ok = await verifyEntryPassword(password, target.passwordSalt, target.passwordHash);
    if (ok) {
      setUnlockedSheetIds((prev) => {
        const next = new Set(prev);
        next.add(entryId);
        return next;
      });
      showToast(t(lang, 'toastSheetUnlocked'));
      return true;
    }
    return false;
  };

  const handleRelockSheet = (entryId: string) => {
    setUnlockedSheetIds((prev) => {
      const next = new Set(prev);
      next.delete(entryId);
      return next;
    });
  };

  const handleRelockAllSheets = () => {
    setUnlockedSheetIds(new Set());
    showToast(t(lang, 'toastAllRelocked'));
  };

  const handleSetSheetPassword = async (entryId: string, password: string) => {
    const salt = generateEntrySalt();
    const hash = await hashEntryPassword(password, salt);
    setStore((prev) => ({
      ...prev,
      privateEntries: prev.privateEntries.map((e) =>
        e.id === entryId ? { ...e, passwordHash: hash, passwordSalt: salt } : e
      ),
    }));
    setUnlockedSheetIds((prev) => {
      const next = new Set(prev);
      next.delete(entryId);
      return next;
    });
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updatePrivateEntryCloud(authUser.uid, entryId, {
          passwordHash: hash,
          passwordSalt: salt,
        })
      );
    }
    showToast(t(lang, 'toastSheetLocked'));
  };

  const handleRemoveSheetPassword = (entryId: string) => {
    setStore((prev) => ({
      ...prev,
      privateEntries: prev.privateEntries.map((e) =>
        e.id === entryId ? { ...e, passwordHash: null, passwordSalt: null } : e
      ),
    }));
    setUnlockedSheetIds((prev) => {
      const next = new Set(prev);
      next.delete(entryId);
      return next;
    });
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updatePrivateEntryCloud(authUser.uid, entryId, {
          passwordHash: null,
          passwordSalt: null,
        })
      );
    }
    showToast(t(lang, 'toastSheetPasswordRemoved'));
  };

  const handleExportBackup = async () => {
    const allImageIds = store.privateEntries.flatMap((e) => e.imageIds || []);
    const diaryImages = allImageIds.length > 0 ? await exportAllDiaryImages(allImageIds) : {};
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Sijill | سِجلّ',
      version: 2,
      country: store.profile.country,
      diaryAuthorName: store.profile.diaryAuthorName || '',
      streaks: store.profile.streaks,
      privateEntries: store.privateEntries,
      diaryImages,
      myPublicPosts: store.posts.filter((p) => p.authorId === store.profile.uid),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sijill-backup-${getTodayKey()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(t(lang, 'toastBackupExported'));
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        diaryAuthorName?: string;
        privateEntries?: PrivateDiaryEntry[];
        diaryImages?: Record<string, string>;
      };
      if (!parsed || !Array.isArray(parsed.privateEntries)) {
        showToast(t(lang, 'toastBackupError'));
        return;
      }
      if (parsed.diaryImages && typeof parsed.diaryImages === 'object') {
        for (const [id, dataUrl] of Object.entries(parsed.diaryImages)) {
          if (typeof id === 'string' && typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
            await saveDiaryImage(id, dataUrl);
          }
        }
      }
      const incoming = parsed.privateEntries.filter(
        (e): e is PrivateDiaryEntry => Boolean(e && typeof e.id === 'string' && typeof e.content === 'string')
      );
      const existingIds = new Set(storeRef.current.privateEntries.map((e) => e.id));
      const newEntries = incoming.filter((e) => !existingIds.has(e.id));
      const nextAuthorName =
        typeof parsed.diaryAuthorName === 'string' && parsed.diaryAuthorName.trim()
          ? parsed.diaryAuthorName
          : storeRef.current.profile.diaryAuthorName;

      setStore((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          diaryAuthorName: nextAuthorName,
        },
        privateEntries: [...newEntries, ...prev.privateEntries],
      }));

      if (authUser?.uid && cloudProfileReady) {
        const uid = authUser.uid;
        if (typeof parsed.diaryAuthorName === 'string' && parsed.diaryAuthorName.trim()) {
          safeCloudRun(updateCloudProfile(uid, { diaryAuthorName: parsed.diaryAuthorName.slice(0, 120) }));
        }
        newEntries.forEach((entry) => {
          const validId = /^[a-zA-Z0-9_-]{1,128}$/.test(entry.id)
            ? entry.id
            : `priv-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
          const validDateKey = /^\d{4}-\d{2}-\d{2}$/.test(entry.dateKey)
            ? entry.dateKey
            : getTodayKey();
          safeCloudRun(
            createPrivateEntryCloud(uid, {
              ...entry,
              id: validId,
              authorId: uid,
              title: entry.title?.trim() || (lang === 'ar' ? 'ورقة بلا عنوان' : 'Untitled sheet'),
              dateKey: validDateKey,
            })
          );
        });
      }

      showToast(t(lang, 'toastBackupImported'));
    } catch {
      showToast(t(lang, 'toastBackupError'));
    }
  };

  const handleToggleImportant = (entryId: string) => {
    const target = storeRef.current.privateEntries.find((e) => e.id === entryId);
    const nextImportant = !target?.isImportant;
    setStore((prev) => ({
      ...prev,
      privateEntries: prev.privateEntries.map((e) =>
        e.id === entryId ? { ...e, isImportant: nextImportant } : e
      ),
    }));
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updatePrivateEntryCloud(authUser.uid, entryId, { isImportant: nextImportant })
      );
    }
  };

  const handleDeletePrivateEntry = (entryId: string) => {
    const prev = storeRef.current;
    const target = prev.privateEntries.find((e) => e.id === entryId);
    if (target?.imageIds?.length) {
      target.imageIds.forEach((imgId) => void deleteDiaryImage(imgId));
    }
    const nextEntries = prev.privateEntries.filter((e) => e.id !== entryId);
    const uid = authUser?.uid || prev.profile.uid;
    const real = computeRealStreaksForUser(uid, prev.posts, nextEntries);
    setStore((current) => ({
      ...current,
      privateEntries: current.privateEntries.filter((e) => e.id !== entryId),
      profile: {
        ...current.profile,
        streaks: {
          ...current.profile.streaks,
          privateStreak: real.privateStreak,
          privateLastPostDate: real.privateLastPostDate,
          privateRestore: null,
        },
      },
    }));
    setUnlockedSheetIds((setPrev) => {
      const next = new Set(setPrev);
      next.delete(entryId);
      return next;
    });
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(deletePrivateEntryCloud(authUser.uid, entryId));
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          privateStreak: real.privateStreak,
          privateLastPostDate: real.privateLastPostDate,
          privateRestoreSaved: null,
          privateRestoreExpiresAt: null,
        })
      );
    }
    showToast(t(lang, 'toastDeleted'));
  };

  const handleDeletePublicPost = async (postId: string) => {
    const prev = storeRef.current;
    const target = prev.posts.find((p) => p.id === postId);
    const nextPosts = prev.posts.filter((p) => p.id !== postId);
    const uid = getCurrentAuthUid() || authUser?.uid || prev.profile.uid;
    const real = computeRealStreaksForUser(uid, nextPosts, prev.privateEntries);
    setStore((current) => ({
      ...current,
      posts: current.posts
        .filter((p) => p.id !== postId)
        .map((p) => (!p.isDemo && p.authorId === uid ? { ...p, streakCount: real.publicStreak } : p)),
      profile: {
        ...current.profile,
        streaks: {
          ...current.profile.streaks,
          publicStreak: real.publicStreak,
          publicLastPostDate: real.publicLastPostDate,
          publicRestore: null,
        },
      },
    }));
    if (target && !target.isDemo && (getCurrentAuthUid() || authUser?.uid)) {
      try {
        await deletePublicPostCloud(postId);
        if (cloudProfileReadyRef.current) {
          safeCloudRun(
            updateCloudProfile(uid, {
              publicStreak: real.publicStreak,
              publicLastPostDate: real.publicLastPostDate,
              publicRestoreSaved: null,
              publicRestoreExpiresAt: null,
            })
          );
        }
      } catch {
        setStore((current) => ({ ...current, posts: [target, ...current.posts] }));
        showToast(lang === 'ar' ? 'تعذّر حذف المنشور الآن' : 'Could not delete post right now');
        return;
      }
    }
    showToast(t(lang, 'toastDeleted'));
  };

  const handleRestorePublicStreak = () => {
    const { streaks } = storeRef.current.profile;
    if (!streaks.publicRestore || streaks.restoresRemaining <= 0) return;
    const restored = streaks.publicRestore.savedStreak;
    const nextDate = getTodayKey(-1);
    const nextRemaining = Math.max(0, streaks.restoresRemaining - 1);

    setStore((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        streaks: {
          ...prev.profile.streaks,
          publicStreak: restored,
          publicLastPostDate: nextDate,
          publicRestore: null,
          restoresRemaining: nextRemaining,
        },
      },
      posts: prev.posts.map((p) =>
        p.authorId === prev.profile.uid ? { ...p, streakCount: restored } : p
      ),
    }));

    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          publicStreak: restored,
          publicLastPostDate: nextDate,
          publicRestoreSaved: null,
          publicRestoreExpiresAt: null,
          restoresRemaining: nextRemaining,
        })
      );
    }

    showToast(t(lang, 'toastRestored'));
  };

  const handlePublicRestoreExpired = useCallback(() => {
    if (!storeRef.current.profile.streaks.publicRestore) return;
    setStore((prev) => {
      if (!prev.profile.streaks.publicRestore) return prev;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          streaks: { ...prev.profile.streaks, publicStreak: 0, publicRestore: null },
        },
      };
    });
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          publicStreak: 0,
          publicRestoreSaved: null,
          publicRestoreExpiresAt: null,
        })
      );
    }
    showToast(t(lang, 'restoreExpiredNotice'));
  }, [lang, showToast, authUser?.uid, cloudProfileReady, safeCloudRun]);

  const handleRestorePrivateStreak = () => {
    const { streaks } = storeRef.current.profile;
    if (!streaks.privateRestore || streaks.restoresRemaining <= 0) return;
    const restored = streaks.privateRestore.savedStreak;
    const nextDate = getTodayKey(-1);
    const nextRemaining = Math.max(0, streaks.restoresRemaining - 1);

    setStore((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        streaks: {
          ...prev.profile.streaks,
          privateStreak: restored,
          privateLastPostDate: nextDate,
          privateRestore: null,
          restoresRemaining: nextRemaining,
        },
      },
    }));

    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          privateStreak: restored,
          privateLastPostDate: nextDate,
          privateRestoreSaved: null,
          privateRestoreExpiresAt: null,
          restoresRemaining: nextRemaining,
        })
      );
    }

    showToast(t(lang, 'toastRestored'));
  };

  const handlePrivateRestoreExpired = useCallback(() => {
    if (!storeRef.current.profile.streaks.privateRestore) return;
    setStore((prev) => {
      if (!prev.profile.streaks.privateRestore) return prev;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          streaks: { ...prev.profile.streaks, privateStreak: 0, privateRestore: null },
        },
      };
    });
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          privateStreak: 0,
          privateRestoreSaved: null,
          privateRestoreExpiresAt: null,
        })
      );
    }
  }, [authUser?.uid, cloudProfileReady, safeCloudRun]);

  const handleSimulateMissedDay = () => {
    setStore((prev) => {
      const saved = prev.profile.streaks.publicStreak;
      if (saved <= 0) return prev;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          streaks: {
            ...prev.profile.streaks,
            publicStreak: saved,
            publicLastPostDate: getTodayKey(-2),
            publicRestore: { savedStreak: saved, expiresAt: Date.now() + RESTORE_WINDOW_MS },
          },
        },
      };
    });
    setActiveTab('feed');
  };

  const handleUpdateAvatarCustom = (dataUrl: string | null) => {
    setStore((prev) => ({
      ...prev,
      profile: { ...prev.profile, avatarCustomDataUrl: dataUrl },
      posts: prev.posts.map((p) =>
        p.authorId === prev.profile.uid ? { ...p, avatarCustomDataUrl: dataUrl } : p
      ),
    }));
    if (authUser?.uid && cloudProfileReady) {
      const cloudSafeUrl = dataUrl && dataUrl.length <= 120000 ? dataUrl : null;
      safeCloudRun(
        updateCloudProfile(authUser.uid, { avatarCustomDataUrl: cloudSafeUrl })
      );
    }
  };

  const handleUpdateCountry = (country: CountryInfo) => {
    setStore((prev) => ({
      ...prev,
      profile: { ...prev.profile, country },
      posts: prev.posts.map((p) =>
        p.authorId === prev.profile.uid
          ? {
              ...p,
              countryCode: country.code,
              countryNameAr: country.nameAr,
              countryNameEn: country.nameEn,
              countryFlag: country.flag,
            }
          : p
      ),
    }));
    if (authUser?.uid && cloudProfileReady) {
      safeCloudRun(
        updateCloudProfile(authUser.uid, {
          countryCode: country.code,
          countryNameAr: country.nameAr.slice(0, 80),
          countryNameEn: country.nameEn.slice(0, 80),
          countryFlag: country.flag.slice(0, 16),
        })
      );
    }
  };

  const handleAutoDetectCountry = async () => {
    const detected = await detectCountryFromIP();
    if (detected) handleUpdateCountry(detected);
  };

  const handleSignedIn = (user: SijillAuthUser) => {
    setAuthUser(user);
    setStore((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        uid: user.uid,
        isSignedIn: true,
        localAccountLabel: user.email || user.displayName || 'Google User',
      },
    }));
    showToast(
      lang === 'ar'
        ? 'تم تسجيل الدخول وتفعيل الحفظ السحابي'
        : 'Signed in — cloud sync enabled'
    );
  };

  const handleSignOut = () => {
    lastSyncedUidRef.current = null;
    setCloudProfileReady(false);
    setUnlockedSheetIds(new Set());
    setDiaryEntryUnlocked(false);
    if (isSupabaseConfigured) {
      void signOutFromSupabase();
    }
    setAuthUser(null);
    setStore((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        uid: 'local-user-main',
        isSignedIn: false,
        localAccountLabel: null,
      },
    }));
  };

  const handleResetDemoData = () => {
    const fresh = buildSeedStore();
    fresh.language = store.language;
    fresh.drafts = { ...EMPTY_DRAFTS };
    setStore(fresh);
    setUnlockedSheetIds(new Set());
    setDiaryEntryUnlocked(false);
    setAdminModalOpen(false);
    showToast(t(lang, 'toastRestored'));
  };

  const myPosts = useMemo(
    () => store.posts.filter((p) => p.authorId === store.profile.uid),
    [store.posts, store.profile.uid]
  );

  const navItems: { id: TabView; label: string; icon: React.ReactNode }[] = [
    { id: 'feed', label: t(lang, 'navFeed'), icon: <BookOpen className="h-4 w-4" /> },
    { id: 'diary', label: t(lang, 'navDiary'), icon: <AppleEmoji emoji="🪶" size={16} white /> },
    { id: 'account', label: t(lang, 'navAccount'), icon: <User className="h-4 w-4" /> },
  ];

  if (!authReady) {
    return (
      <div className="relative min-h-screen bg-[#020203] text-[#E8E6E1]">
        <BootLoader visible />
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="relative min-h-[100dvh] bg-[#020203]">
        <InAppBrowserBanner lang={lang} />
        <GoogleGatePage
          lang={lang}
          onToggleLang={handleToggleLanguage}
          onSignedIn={handleSignedIn}
        />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#020203] text-[#E8E6E1]">
      <BootLoader visible={bootLoading} />
      <WatermarkS />
      <InAppBrowserBanner lang={lang} />

      {/* Ultra-slim Void Obsidian Top Bar (no heavy backdrop blur for 60fps scroll) */}
      <header className="sticky top-0 z-30 border-b border-[#E8E6E1]/10 bg-[#020203]/95">
        <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={handleLogoClick}
            className="flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap focus:outline-none"
            aria-label="Sijill | سِجلّ"
          >
            <MonogramS size={28} className="transition-transform active:scale-95" />
            <span className="font-display text-base tracking-wide text-[#E8E6E1]">
              {t(lang, 'brand')}
            </span>
          </button>

          <nav className="font-ui hidden items-center gap-6 md:flex" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`relative cursor-pointer whitespace-nowrap py-1 text-xs font-medium transition-colors ${
                    active ? 'text-[#E8E6E1]' : 'text-[#7C7F89] hover:text-[#E8E6E1]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[15px] h-[1.5px] bg-[#E8E6E1] shadow-[0_0_8px_rgba(147,168,188,0.6)]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="font-ui flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleToggleLanguage}
              title={
                lang === 'ar'
                  ? 'Switch entire website to English (تحويل الموقع بالكامل للأجانب)'
                  : 'التبديل إلى اللغة العربية'
              }
              aria-label={
                lang === 'ar'
                  ? 'Switch entire website to English'
                  : 'التبديل إلى اللغة العربية'
              }
              className="flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E8E6E1]/20 bg-[#07070A] px-2.5 text-[11px] font-medium text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/60 hover:bg-[#111216]"
            >
              <Globe className="h-3.5 w-3.5 text-[#93A8BC]" />
              <span className="hidden sm:inline">
                {lang === 'ar' ? t(lang, 'switchLangForeignDesktop') : t(lang, 'switchLangArabicDesktop')}
              </span>
              <span className="sm:hidden">
                {lang === 'ar' ? 'English' : 'عربي'}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                store.profile.isSignedIn ? handleSelectTab('account') : setAccountModalOpen(true)
              }
              className="h-8 cursor-pointer whitespace-nowrap rounded-md bg-[#E8E6E1] px-3 text-[11px] font-semibold text-[#020203] hover:bg-white"
            >
              {store.profile.isSignedIn ? t(lang, 'navAccount') : t(lang, 'signIn')}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-6xl px-3.5 pt-4 pb-20 sm:px-6 md:pb-12">
        {activeTab === 'feed' && (
          <FeedView
            lang={lang}
            profile={store.profile}
            posts={store.posts}
            publicDraft={store.drafts.publicDraft}
            onPublicDraftChange={handlePublicDraftChange}
            onPublishPost={handlePublishPost}
            onToggleLike={handleToggleLike}
            onAddComment={handleAddComment}
            onRestorePublicStreak={handleRestorePublicStreak}
            onPublicRestoreExpired={handlePublicRestoreExpired}
            onSimulateMissedDay={handleSimulateMissedDay}
            onCopied={() => showToast(t(lang, 'toastCopied'))}
            onGoDiary={() => handleSelectTab('diary')}
            onRefreshFeed={handleRefreshGlobalFeed}
            onOpenSignIn={() => setAccountModalOpen(true)}
            isSignedIn={Boolean(authUser?.uid)}
            isPublishing={isPublishingPost}
            focusComposerSignal={focusComposerSignal}
          />
        )}

        {activeTab === 'diary' && (
          <PrivateDiaryView
            lang={lang}
            profile={store.profile}
            entries={store.privateEntries}
            drafts={store.drafts}
            diaryEntryUnlocked={diaryEntryUnlocked}
            unlockedSheetIds={unlockedSheetIds}
            onUnlockDiaryEntry={handleUnlockDiaryEntry}
            onSaveDiaryEntryLock={handleSaveDiaryEntryLock}
            onRemoveDiaryEntryLock={handleRemoveDiaryEntryLock}
            onLockDiaryEntryNow={handleLockDiaryEntryNow}
            onTogglePaperTheme={handleTogglePaperTheme}
            onUpdateAuthorName={handleUpdateDiaryAuthorName}
            onDraftChange={handleDiaryDraftChange}
            onSaveEntry={handleSavePrivateEntry}
            onUnlockSheet={handleUnlockSheet}
            onRelockSheet={handleRelockSheet}
            onRelockAllSheets={handleRelockAllSheets}
            onSetSheetPassword={handleSetSheetPassword}
            onRemoveSheetPassword={handleRemoveSheetPassword}
            onToggleImportant={handleToggleImportant}
            onDeleteEntry={handleDeletePrivateEntry}
            onRestorePrivateStreak={handleRestorePrivateStreak}
            onPrivateRestoreExpired={handlePrivateRestoreExpired}
          />
        )}

        {activeTab === 'account' && (
          <AccountView
            lang={lang}
            profile={store.profile}
            myPosts={myPosts}
            privateEntries={store.privateEntries}
            onUpdateAvatarCustom={handleUpdateAvatarCustom}
            onUpdateCountry={handleUpdateCountry}
            onUpdateDiaryAuthorName={handleUpdateDiaryAuthorName}
            onAutoDetectCountry={handleAutoDetectCountry}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onDeletePublicPost={handleDeletePublicPost}
            onDeletePrivateEntry={handleDeletePrivateEntry}
            onSimulateMissedDay={handleSimulateMissedDay}
            onSimulateExpire={handlePublicRestoreExpired}
            onOpenSignIn={() => setAccountModalOpen(true)}
            onSignOut={handleSignOut}
            onJumpToDiary={() => handleSelectTab('diary')}
          />
        )}
      </main>

      {/* Quiet Melancholic Footer */}
      <footer className="relative z-10 hidden border-t border-[#E8E6E1]/8 py-5 md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 text-[11px] text-[#5C5F69]">
          <div className="flex items-center gap-2">
            <MonogramS size={18} />
            <span className="font-display text-xs tracking-wider text-[#9C9EA8]">Sijill | سِجلّ</span>
          </div>
          <span className="font-cinema text-xs">
            {lang === 'ar'
              ? 'خصوصية تامة · بلا إعلانات · بين الظل والورق'
              : 'Anonymous · Ad-free · Shadow & paper'}
          </span>
        </div>
      </footer>

      {/* Floating Utilities (Scroll-to-top + Quick Write) */}
      <div className="fixed end-4 bottom-20 z-30 flex flex-col gap-2 md:bottom-6">
        {showScrollTop && (
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Scroll to top"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E8E6E1]/18 bg-[#07070A]/95 text-[#E8E6E1] transition-colors hover:border-[#E8E6E1]/60"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        )}
        {activeTab !== 'feed' && (
          <button
            type="button"
            onClick={handleQuickWrite}
            title={t(lang, 'quickWrite')}
            aria-label={t(lang, 'quickWrite')}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#E8E6E1] text-[#020203] shadow-[0_8px_28px_rgba(232,230,225,0.18)] transition-transform hover:scale-105"
          >
            <PenLine className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Compact Mobile Bottom Nav with Safe Area */}
      <nav
        className="font-ui safe-pb fixed inset-x-0 bottom-0 z-30 flex min-h-14 items-center justify-around border-t border-[#E8E6E1]/10 bg-[#020203]/97 md:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`flex min-h-[48px] flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#E8E6E1]' : 'text-[#5C5F69]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          className="font-ui animate-fade-soft fixed bottom-20 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-lg border border-[#E8E6E1]/20 bg-[#07070A] px-3.5 py-2 text-[11px] font-medium text-[#E8E6E1] shadow-2xl md:bottom-6"
        >
          {toast}
        </div>
      )}

      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        lang={lang}
        onSignedIn={handleSignedIn}
      />

      <AdminModal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        lang={lang}
        posts={store.posts}
        onDeletePost={handleDeletePublicPost}
        onResetDemoData={handleResetDemoData}
      />
    </div>
  );
}
