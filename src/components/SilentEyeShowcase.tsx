import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PenLine,
  RotateCcw,
  Check,
  X,
  Film,
  ImagePlus,
  BookMarked,
  Trash2,
  Loader2,
  Download,
  Share2,
} from 'lucide-react';
import { Language } from '../types';
import { MEDIA } from '../lib/media';
import { t } from '../lib/i18n';
import {
  deleteCustomMediaBlob,
  getCustomMediaBlob,
  saveCustomMediaBlob,
} from '../lib/mediaDb';
import {
  canShareVideoFile,
  downloadBlobFile,
  exportPoetryVideo,
  isExportAbortError,
  prepareRawVideoDownload,
  shareVideoFile,
  type ExportedVideoResult,
} from '../lib/videoExport';
import { AmbientVideo, warmupAmbientVideo } from './AmbientVideo';
import { AppleEmojiTextarea, AppleText } from './AppleEmoji';

export const DEFAULT_POEM_AR = `أَكتُبُ لِنَفسي أَحرُفاً مَخفِيَّة
وَأَرى سَناها كَالشُّموسِ مُضِيَّة
لا عَينَ تَقرَأُها سِوايَ نَقِيَّة
تُخفي وَراءَ النّورِ روحاً شَقِيَّة`;

export const DEFAULT_POEM_EN = `I write in secret, words meant for my eyes,
Their quiet fire outshining morning skies;
No soul shall read them, pure, save mine alone,
Veiling a restless spirit behind the light unknown.`;

export type PoetryVideoKey =
  | 'eye'
  | 'owl'
  | 'stormRider'
  | 'crowHands'
  | 'mistBlade'
  | 'duelSteel'
  | 'horseFire'
  | 'chessNoir'
  | 'katanaField'
  | 'burningChair'
  | 'quietLibrary'
  | 'stormShip'
  | 'deepSinking'
  | 'fireHandshake'
  | 'blackHole'
  | 'cosmicDust'
  | 'eclipse'
  | 'blossoms'
  | 'customGallery';

export const POETRY_VIDEOS: {
  key: Exclude<PoetryVideoKey, 'customGallery'>;
  labelAr: string;
  labelEn: string;
  src: string;
  poster?: string;
}[] = [
  { key: 'eye', labelAr: 'العين الصامتة', labelEn: 'Silent Eye', src: MEDIA.eyeVideo, poster: MEDIA.eyePoster },
  { key: 'owl', labelAr: 'بومة الضباب', labelEn: 'Misty Owl', src: MEDIA.owlVideo, poster: MEDIA.owlPoster },
  { key: 'stormRider', labelAr: 'فارس العاصفة', labelEn: 'Storm Rider', src: MEDIA.stormRiderVideo, poster: MEDIA.stormRiderPoster },
  { key: 'crowHands', labelAr: 'غراب الظلال', labelEn: 'Shadow Crow', src: MEDIA.crowHandsVideo, poster: MEDIA.crowHandsPoster },
  { key: 'mistBlade', labelAr: 'محارب الضباب', labelEn: 'Mist Warrior', src: MEDIA.mistBladeVideo, poster: MEDIA.mistBladePoster },
  { key: 'duelSteel', labelAr: 'نزال الفولاذ', labelEn: 'Steel Duel', src: MEDIA.duelSteelVideo, poster: MEDIA.duelSteelPoster },
  { key: 'horseFire', labelAr: 'حصان اللهيب', labelEn: 'Ashen Steed', src: MEDIA.horseFireVideo, poster: MEDIA.horseFirePoster },
  { key: 'chessNoir', labelAr: 'رقعة الشطرنج', labelEn: 'Fallen Chess', src: MEDIA.chessNoirVideo, poster: MEDIA.chessNoirPoster },
  { key: 'katanaField', labelAr: 'سيف الزنابق', labelEn: 'Lily Blade', src: MEDIA.katanaFieldVideo, poster: MEDIA.katanaFieldPoster },
  { key: 'burningChair', labelAr: 'شاشة الرماد', labelEn: 'Burning Screen', src: MEDIA.burningChairVideo, poster: MEDIA.burningChairPoster },
  { key: 'quietLibrary', labelAr: 'هدوء المكتبة', labelEn: 'Quiet Library', src: MEDIA.quietLibraryVideo, poster: MEDIA.quietLibraryPoster },
  { key: 'stormShip', labelAr: 'سفينة العاصفة', labelEn: 'Storm Ship', src: MEDIA.stormShipVideo, poster: MEDIA.stormShipPoster },
  { key: 'deepSinking', labelAr: 'أعماق الصمت', labelEn: 'Deep Silence', src: MEDIA.deepSinkingVideo, poster: MEDIA.deepSinkingPoster },
  { key: 'fireHandshake', labelAr: 'مصافحة اللهيب', labelEn: 'Ashen Pact', src: MEDIA.fireHandshakeVideo, poster: MEDIA.fireHandshakePoster },
  { key: 'blackHole', labelAr: 'أفق الثقب الأسود', labelEn: 'Black Hole', src: MEDIA.blackHoleVideo, poster: MEDIA.blackHolePoster },
  { key: 'cosmicDust', labelAr: 'الغبار الكوني', labelEn: 'Cosmic Dust', src: MEDIA.cosmicDustVideo, poster: MEDIA.cosmicPoster },
  { key: 'eclipse', labelAr: 'مواجهة الكسوف', labelEn: 'Eclipse Horizon', src: MEDIA.eclipseDuelVideo, poster: MEDIA.eclipsePoster },
  { key: 'blossoms', labelAr: 'بتلات الرماد', labelEn: 'Ash Blossoms', src: MEDIA.blossomVideo, poster: MEDIA.blossomPoster },
];

export interface SavedPoem {
  id: string;
  text: string;
  createdAt: string;
  backdropKey: PoetryVideoKey;
  backdropLabelAr: string;
  backdropLabelEn: string;
  customBlobKey?: string;
  customKind?: 'image' | 'video';
  customName?: string;
}

const STORAGE_KEY_POEM = 'sijill_custom_eye_poem';
const STORAGE_KEY_VIDEO = 'sijill_poetry_backdrop_video';
const STORAGE_KEY_GALLERY_META = 'sijill_poetry_gallery_meta';
const STORAGE_KEY_POEMS_LIST = 'sijill_personal_poems_notebook';
const CUSTOM_BACKDROP_BLOB_KEY = 'poetry_custom_gallery_backdrop';

interface GalleryBackdropMeta {
  kind: 'image' | 'video';
  name: string;
}

interface SilentEyeShowcaseProps {
  lang: Language;
  onToast?: (msg: string) => void;
}

function loadSavedPoems(): SavedPoem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_POEMS_LIST);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedPoem =>
          Boolean(item && typeof item.id === 'string' && typeof item.text === 'string')
      )
      .map((item) => ({
        ...item,
        backdropKey: item.backdropKey || 'eye',
        backdropLabelAr: item.backdropLabelAr || 'العين الصامتة',
        backdropLabelEn: item.backdropLabelEn || 'Silent Eye',
      }));
  } catch {
    return [];
  }
}

function savePoemsList(list: SavedPoem[]) {
  try {
    localStorage.setItem(STORAGE_KEY_POEMS_LIST, JSON.stringify(list));
  } catch {
    // Storage quota resilience
  }
}

/**
 * Pure cinema stage for poetic verses with ZERO overlay buttons on top of the video,
 * and a clean action bar directly below the video (above pagination).
 */
export const SilentEyeShowcase: React.FC<SilentEyeShowcaseProps> = ({ lang, onToast }) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const customObjectUrlRef = useRef<string | null>(null);

  const [selectedVideoKey, setSelectedVideoKey] = useState<PoetryVideoKey>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VIDEO) as PoetryVideoKey;
      if (saved === 'customGallery') return 'customGallery';
      return POETRY_VIDEOS.some((v) => v.key === saved) ? saved : 'eye';
    } catch {
      return 'eye';
    }
  });

  const [galleryMeta, setGalleryMeta] = useState<GalleryBackdropMeta | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_GALLERY_META);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as GalleryBackdropMeta;
      if (parsed && (parsed.kind === 'image' || parsed.kind === 'video')) return parsed;
      return null;
    } catch {
      return null;
    }
  });
  const [galleryUrl, setGalleryUrl] = useState<string | null>(null);
  const [uploadingBackdrop, setUploadingBackdrop] = useState(false);

  const [customPoem, setCustomPoem] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_POEM) || '';
    } catch {
      return '';
    }
  });
  const [savedPoems, setSavedPoems] = useState<SavedPoem[]>(() => loadSavedPoems());

  const [isEditingPoem, setIsEditingPoem] = useState(false);
  const [isNotebookOpen, setIsNotebookOpen] = useState(false);
  const [keepPromptPoem, setKeepPromptPoem] = useState<string | null>(null);
  const [draftPoem, setDraftPoem] = useState('');
  const [isVideoPickerOpen, setIsVideoPickerOpen] = useState(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [exportedVideo, setExportedVideo] = useState<ExportedVideoResult | null>(null);
  const [rawDownloading, setRawDownloading] = useState(false);
  const exportAbortRef = useRef<AbortController | null>(null);

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
    setExportProgress(null);
    setRawDownloading(false);
  };

  const closeExportModal = () => {
    handleCancelExport();
    setExportedVideo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  useEffect(() => {
    return () => {
      exportAbortRef.current?.abort();
      if (exportedVideo?.url) {
        URL.revokeObjectURL(exportedVideo.url);
      }
    };
  }, [exportedVideo?.url]);

  useEffect(() => {
    let active = true;
    getCustomMediaBlob(CUSTOM_BACKDROP_BLOB_KEY).then((blob) => {
      if (!active || !blob) return;
      const url = URL.createObjectURL(blob);
      if (customObjectUrlRef.current) URL.revokeObjectURL(customObjectUrlRef.current);
      customObjectUrlRef.current = url;
      setGalleryUrl(url);
    });
    return () => {
      active = false;
      if (customObjectUrlRef.current) {
        URL.revokeObjectURL(customObjectUrlRef.current);
        customObjectUrlRef.current = null;
      }
    };
  }, []);

  const currentPresetVideo = useMemo(() => {
    if (selectedVideoKey === 'customGallery') return POETRY_VIDEOS[0];
    return POETRY_VIDEOS.find((v) => v.key === selectedVideoKey) || POETRY_VIDEOS[0];
  }, [selectedVideoKey]);

  const usingGalleryBackdrop =
    selectedVideoKey === 'customGallery' && Boolean(galleryUrl) && Boolean(galleryMeta);

  const activePoem = customPoem.trim()
    ? customPoem
    : lang === 'ar'
    ? DEFAULT_POEM_AR
    : DEFAULT_POEM_EN;

  const activeBackdropInfo = useMemo(() => {
    if (usingGalleryBackdrop && galleryMeta) {
      return {
        key: 'customGallery' as PoetryVideoKey,
        labelAr: `من المعرض · ${galleryMeta.name}`,
        labelEn: `Gallery · ${galleryMeta.name}`,
      };
    }
    return {
      key: currentPresetVideo.key as PoetryVideoKey,
      labelAr: currentPresetVideo.labelAr,
      labelEn: currentPresetVideo.labelEn,
    };
  }, [usingGalleryBackdrop, galleryMeta, currentPresetVideo]);

  const handleOpenEdit = () => {
    setDraftPoem(customPoem.trim() ? customPoem : '');
    setIsEditingPoem(true);
  };

  const handleApplyEditedPoem = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = draftPoem.trim();
    if (!trimmed) {
      handleRestoreDefault();
      return;
    }

    setCustomPoem(trimmed);
    try {
      localStorage.setItem(STORAGE_KEY_POEM, trimmed);
    } catch {
      // Storage quota resilience
    }
    setIsEditingPoem(false);

    const isDefault = trimmed === DEFAULT_POEM_AR.trim() || trimmed === DEFAULT_POEM_EN.trim();
    const alreadyKept = savedPoems.some(
      (p) => p.text.trim() === trimmed && p.backdropKey === activeBackdropInfo.key
    );

    if (!isDefault && !alreadyKept) {
      // Ask whether the user wants to keep this verse in their personal poetry along with its current video
      setKeepPromptPoem(trimmed);
    } else {
      onToast?.(t(lang, 'toastPoemSaved'));
    }
  };

  const handleConfirmKeepPoem = async () => {
    if (!keepPromptPoem) return;
    const id = `poem-${Date.now()}`;
    let customBlobKey: string | undefined;
    let customKind: 'image' | 'video' | undefined;
    let customName: string | undefined;

    if (activeBackdropInfo.key === 'customGallery' && galleryMeta) {
      const currentBlob = await getCustomMediaBlob(CUSTOM_BACKDROP_BLOB_KEY);
      if (currentBlob) {
        customBlobKey = `poem_backdrop_${id}`;
        customKind = galleryMeta.kind;
        customName = galleryMeta.name;
        await saveCustomMediaBlob(customBlobKey, currentBlob);
      }
    }

    const newItem: SavedPoem = {
      id,
      text: keepPromptPoem,
      createdAt: new Date().toISOString(),
      backdropKey: activeBackdropInfo.key,
      backdropLabelAr: activeBackdropInfo.labelAr,
      backdropLabelEn: activeBackdropInfo.labelEn,
      customBlobKey,
      customKind,
      customName,
    };

    const next = [newItem, ...savedPoems];
    setSavedPoems(next);
    savePoemsList(next);
    setKeepPromptPoem(null);
    onToast?.(t(lang, 'toastPoemAddedToNotebook'));
  };

  const handleSkipKeepPoem = () => {
    setKeepPromptPoem(null);
    onToast?.(t(lang, 'toastPoemSaved'));
  };

  const handleUseSavedPoem = async (poem: SavedPoem) => {
    setCustomPoem(poem.text);
    try {
      localStorage.setItem(STORAGE_KEY_POEM, poem.text);
    } catch {
      // Ignore
    }

    if (poem.backdropKey === 'customGallery' && poem.customBlobKey && poem.customKind) {
      const savedBlob = await getCustomMediaBlob(poem.customBlobKey);
      if (savedBlob) {
        await saveCustomMediaBlob(CUSTOM_BACKDROP_BLOB_KEY, savedBlob);
        const url = URL.createObjectURL(savedBlob);
        if (customObjectUrlRef.current) URL.revokeObjectURL(customObjectUrlRef.current);
        customObjectUrlRef.current = url;
        const meta: GalleryBackdropMeta = {
          kind: poem.customKind,
          name: poem.customName || poem.backdropLabelEn,
        };
        setGalleryUrl(url);
        setGalleryMeta(meta);
        setSelectedVideoKey('customGallery');
        try {
          localStorage.setItem(STORAGE_KEY_GALLERY_META, JSON.stringify(meta));
          localStorage.setItem(STORAGE_KEY_VIDEO, 'customGallery');
        } catch {
          // Ignore
        }
      }
    } else {
      const preset = POETRY_VIDEOS.some((v) => v.key === poem.backdropKey)
        ? poem.backdropKey
        : 'eye';
      setSelectedVideoKey(preset);
      try {
        localStorage.setItem(STORAGE_KEY_VIDEO, preset);
      } catch {
        // Ignore
      }
    }

    setIsNotebookOpen(false);
    onToast?.(t(lang, 'toastPoemSaved'));
  };

  const handleDeleteSavedPoem = (poem: SavedPoem) => {
    const next = savedPoems.filter((p) => p.id !== poem.id);
    setSavedPoems(next);
    savePoemsList(next);
    if (poem.customBlobKey) {
      void deleteCustomMediaBlob(poem.customBlobKey);
    }
  };

  const handleRestoreDefault = () => {
    setCustomPoem('');
    try {
      localStorage.removeItem(STORAGE_KEY_POEM);
    } catch {
      // Storage quota resilience
    }
    setDraftPoem('');
    setIsEditingPoem(false);
    onToast?.(t(lang, 'toastPoemRestored'));
  };

  const handleSelectVideo = (key: PoetryVideoKey) => {
    setSelectedVideoKey(key);
    try {
      localStorage.setItem(STORAGE_KEY_VIDEO, key);
    } catch {
      // Storage quota resilience
    }
    setIsVideoPickerOpen(false);
    onToast?.(t(lang, 'toastVideoChanged'));
  };

  const handlePickFromGallery = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = (file.name || '').toLowerCase();
    const isImg =
      file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(lowerName);
    const isVid =
      file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm|ogg|ogv|3gp|mkv)$/i.test(lowerName);
    if (!isImg && !isVid) {
      onToast?.(t(lang, 'toastGalleryMediaError'));
      return;
    }

    setUploadingBackdrop(true);
    try {
      const kind: 'image' | 'video' = isVid ? 'video' : 'image';
      const meta: GalleryBackdropMeta = { kind, name: file.name };
      await saveCustomMediaBlob(CUSTOM_BACKDROP_BLOB_KEY, file);

      const url = URL.createObjectURL(file);
      if (customObjectUrlRef.current) URL.revokeObjectURL(customObjectUrlRef.current);
      customObjectUrlRef.current = url;

      setGalleryUrl(url);
      setGalleryMeta(meta);
      setSelectedVideoKey('customGallery');

      try {
        localStorage.setItem(STORAGE_KEY_GALLERY_META, JSON.stringify(meta));
        localStorage.setItem(STORAGE_KEY_VIDEO, 'customGallery');
      } catch {
        // Ignore quota limits
      }

      setIsVideoPickerOpen(false);
      onToast?.(t(lang, 'toastGalleryBackdropSet'));
    } catch {
      onToast?.(t(lang, 'toastGalleryMediaError'));
    } finally {
      setUploadingBackdrop(false);
    }
  };

  const handleRemoveGalleryBackdrop = async () => {
    await deleteCustomMediaBlob(CUSTOM_BACKDROP_BLOB_KEY);
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current);
      customObjectUrlRef.current = null;
    }
    setGalleryUrl(null);
    setGalleryMeta(null);
    try {
      localStorage.removeItem(STORAGE_KEY_GALLERY_META);
      if (selectedVideoKey === 'customGallery') {
        localStorage.setItem(STORAGE_KEY_VIDEO, 'eye');
      }
    } catch {
      // Ignore
    }
    if (selectedVideoKey === 'customGallery') {
      setSelectedVideoKey('eye');
    }
  };

  const handleDownloadWithPoem = async () => {
    if (exportProgress !== null || rawDownloading) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setExportProgress(0);
    try {
      const isGallery = selectedVideoKey === 'customGallery' && Boolean(galleryMeta);
      const isGalleryImage = isGallery && galleryMeta?.kind === 'image';
      const sourceBlob = isGallery ? await getCustomMediaBlob(CUSTOM_BACKDROP_BLOB_KEY) : null;
      if (controller.signal.aborted) return;

      const src =
        isGallery && galleryUrl
          ? galleryUrl
          : currentPresetVideo.src;

      const result = await exportPoetryVideo({
        backdropKind: isGalleryImage ? 'image' : 'video',
        src,
        sourceBlob,
        poemText: activePoem,
        lang,
        signal: controller.signal,
        onProgress: (pct) => {
          if (!controller.signal.aborted) {
            setExportProgress(pct);
          }
        },
      });

      if (controller.signal.aborted) {
        URL.revokeObjectURL(result.url);
        return;
      }

      setExportedVideo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return result;
      });

      // On laptops/desktops trigger immediate file download too; modal stays open for one-tap mobile/iPad save
      const isTouchMobile =
        typeof navigator !== 'undefined' &&
        (/iPad|iPhone|iPod|Android/i.test(navigator.userAgent || '') ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
      if (!isTouchMobile) {
        downloadBlobFile(result.url, result.fileName);
        onToast?.(t(lang, 'toastVideoDownloaded'));
      }
    } catch (err) {
      if (!isExportAbortError(err) && !controller.signal.aborted) {
        onToast?.(t(lang, 'toastVideoDownloadUnsupported'));
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
        setExportProgress(null);
      }
    }
  };

  const handleDownloadRawVideo = async () => {
    if (rawDownloading || exportProgress !== null) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setRawDownloading(true);
    try {
      const isGalleryVideo = selectedVideoKey === 'customGallery' && galleryMeta?.kind === 'video';
      const sourceBlob = isGalleryVideo ? await getCustomMediaBlob(CUSTOM_BACKDROP_BLOB_KEY) : null;
      if (controller.signal.aborted) return;

      const src = isGalleryVideo && galleryUrl ? galleryUrl : currentPresetVideo.src;
      const result = await prepareRawVideoDownload(src, sourceBlob, controller.signal);
      if (controller.signal.aborted) {
        URL.revokeObjectURL(result.url);
        return;
      }

      setExportedVideo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return result;
      });
      const isTouchMobile =
        typeof navigator !== 'undefined' &&
        (/iPad|iPhone|iPod|Android/i.test(navigator.userAgent || '') ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
      if (!isTouchMobile) {
        downloadBlobFile(result.url, result.fileName);
        onToast?.(t(lang, 'toastVideoDownloaded'));
      }
    } catch (err) {
      if (!isExportAbortError(err) && !controller.signal.aborted) {
        onToast?.(t(lang, 'toastVideoDownloadUnsupported'));
      }
    } finally {
      if (exportAbortRef.current === controller) {
        exportAbortRef.current = null;
        setRawDownloading(false);
      }
    }
  };

  const handleShareOrSaveExport = async () => {
    if (!exportedVideo) return;
    const status = await shareVideoFile(
      exportedVideo.blob,
      exportedVideo.fileName,
      lang === 'ar' ? 'سِجلّ — فيديو بيت الشعر' : 'Sijill Poetry Video'
    );
    if (status === 'shared') {
      onToast?.(t(lang, 'toastVideoDownloaded'));
      return;
    }
    if (status === 'unsupported') {
      downloadBlobFile(exportedVideo.url, exportedVideo.fileName);
      onToast?.(t(lang, 'toastVideoDownloaded'));
    }
  };

  return (
    <div className="space-y-2.5">
      {/* 100% Pure Video & Poetry Stage (Zero buttons overlaid inside the video) */}
      <section
        aria-label={lang === 'ar' ? 'مشهد بيت الشعر والسينما' : 'Poetry Stage'}
        className="gpu-layer isolate relative overflow-hidden rounded-2xl border border-[#E8E6E1]/12 bg-[#020203]"
      >
        <div className="relative min-h-[220px] w-full sm:min-h-[250px] lg:min-h-[280px]">
          {usingGalleryBackdrop && galleryMeta?.kind === 'image' && galleryUrl ? (
            <img
              src={galleryUrl}
              alt=""
              aria-hidden="true"
              className="gpu-layer pointer-events-none absolute inset-0 h-full w-full object-cover opacity-65 contrast-[1.14] brightness-[0.82]"
            />
          ) : usingGalleryBackdrop && galleryMeta?.kind === 'video' && galleryUrl ? (
            <AmbientVideo
              src={galleryUrl}
              preload="auto"
              className="absolute inset-0 h-full w-full object-cover opacity-65"
            />
          ) : (
            <AmbientVideo
              src={currentPresetVideo.src}
              poster={currentPresetVideo.poster}
              preload="auto"
              className="absolute inset-0 h-full w-full object-cover opacity-65"
            />
          )}

          {/* Cinematic dark gradients top & bottom for pure text contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020203] via-[#020203]/38 to-[#020203]/76"
          />

          {/* Pure center stage — poem only */}
          <div className="relative z-10 flex min-h-[220px] flex-col items-center justify-center px-5 py-7 text-center sm:min-h-[250px] sm:px-8 lg:min-h-[280px]">
            <div
              dir="auto"
              className="font-poetry max-w-2xl select-text text-lg font-normal leading-[2.2] tracking-wide text-[#F5F4F0] drop-shadow-[0_2px_18px_rgba(0,0,0,1)] sm:text-xl sm:leading-[2.35] md:text-2xl md:leading-[2.45]"
            >
              {activePoem.split('\n').map((line, idx) => (
                <p key={idx} className="my-1 sm:my-1.5">
                  <AppleText text={line} emojiSize={22} />
                </p>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Hidden gallery picker input */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*,.mp4,.mov,.m4v,.webm"
        onChange={handlePickFromGallery}
        className="hidden"
      />

      {/* Symmetrical 2-column Studio Controls Grid for Phone, iPad & Laptop */}
      <div className="font-ui grid grid-cols-2 gap-2 rounded-xl border border-[#E8E6E1]/10 bg-[#060609] p-2.5">
        <button
          type="button"
          onClick={() => galleryInputRef.current?.click()}
          disabled={uploadingBackdrop}
          className="inline-flex h-8.5 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/18 bg-[#0B0C10] px-2.5 text-[11px] font-medium text-[#E8E6E1] transition-colors hover:border-[#93A8BC] hover:bg-[#111218] disabled:opacity-50"
        >
          {uploadingBackdrop ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#93A8BC]" />
          ) : (
            <ImagePlus className="h-3.5 w-3.5 shrink-0 text-[#93A8BC]" />
          )}
          <span className="truncate">{t(lang, 'addFromGallery')}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsVideoPickerOpen(true)}
          className="inline-flex h-8.5 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/16 bg-[#0B0C10] px-2.5 text-[11px] font-medium text-[#C8CAD2] transition-colors hover:border-[#E8E6E1]/45 hover:text-[#FFFFFF]"
        >
          <Film className="h-3.5 w-3.5 shrink-0 text-[#93A8BC]" />
          <span className="truncate">{t(lang, 'changeVideoBtn')}</span>
        </button>

        <button
          type="button"
          onClick={handleOpenEdit}
          className="inline-flex h-8.5 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/16 bg-[#0B0C10] px-2.5 text-[11px] font-medium text-[#C8CAD2] transition-colors hover:border-[#E8E6E1]/45 hover:text-[#FFFFFF]"
        >
          <PenLine className="h-3.5 w-3.5 shrink-0 text-[#93A8BC]" />
          <span className="truncate">{t(lang, 'editPoemBtn')}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsNotebookOpen(true)}
          className="inline-flex h-8.5 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/16 bg-[#0B0C10] px-2.5 text-[11px] font-medium text-[#C8CAD2] transition-colors hover:border-[#E8E6E1]/45 hover:text-[#FFFFFF]"
        >
          <BookMarked className="h-3.5 w-3.5 shrink-0 text-[#93A8BC]" />
          <span className="truncate">{t(lang, 'myPoemsBtn')}</span>
          {savedPoems.length > 0 && (
            <span className="font-mono tabular-nums text-[10px] text-[#93A8BC]">
              ({savedPoems.length})
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => void handleDownloadWithPoem()}
          disabled={exportProgress !== null}
          className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#E8E6E1] px-3 text-[11px] font-semibold text-[#020203] transition-colors hover:bg-white disabled:cursor-wait disabled:opacity-75 ${
            customPoem.trim() ? 'col-span-1' : 'col-span-2'
          }`}
        >
          {exportProgress !== null ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="truncate">
            {exportProgress !== null
              ? t(lang, 'downloadingVideoProgress', { pct: exportProgress })
              : t(lang, 'downloadPoetryVideoBtn')}
          </span>
        </button>

        {customPoem.trim() && (
          <button
            type="button"
            onClick={handleRestoreDefault}
            title={t(lang, 'resetPoemBtn')}
            aria-label={t(lang, 'resetPoemBtn')}
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8E6E1]/14 bg-[#0B0C10] px-2.5 text-[11px] text-[#9C9EA8] transition-colors hover:border-[#E8E6E1]/40 hover:text-[#FFFFFF]"
          >
            <RotateCcw className="h-3 w-3 shrink-0 text-[#93A8BC]" />
            <span className="truncate">{t(lang, 'resetPoemBtn')}</span>
          </button>
        )}
      </div>

      {/* Compact Zero-Scroll Video & Gallery Backdrop Chooser Modal */}
      {isVideoPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'chooseVideoTitle')}
          className="animate-fade-soft fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-3"
        >
          <div className="noir-panel w-full max-w-2xl rounded-2xl p-3.5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E8E6E1]/10 pb-2">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 text-[#93A8BC]" />
                <h3 className="font-display text-sm font-semibold text-[#E8E6E1]">
                  {t(lang, 'chooseVideoTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsVideoPickerOpen(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/14 text-[#848791] hover:text-[#E8E6E1]"
                aria-label={t(lang, 'close')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {POETRY_VIDEOS.map((item) => {
                const active = item.key === selectedVideoKey;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onPointerEnter={() => warmupAmbientVideo(item.src)}
                    onTouchStart={() => warmupAmbientVideo(item.src)}
                    onClick={() => handleSelectVideo(item.key)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border p-1 text-start transition-colors ${
                      active
                        ? 'border-[#E8E6E1] bg-[#14151B] text-[#FFFFFF]'
                        : 'border-[#E8E6E1]/12 bg-[#060609] text-[#B8BAC2] hover:border-[#E8E6E1]/40 hover:text-[#FFFFFF]'
                    }`}
                  >
                    {item.poster && (
                      <img
                        src={item.poster}
                        alt=""
                        loading="lazy"
                        className="h-7 w-10 shrink-0 rounded object-cover opacity-90"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-ui truncate text-[11px] font-medium">
                        {lang === 'ar' ? item.labelAr : item.labelEn}
                      </div>
                    </div>
                    {active && <Check className="h-3 w-3 shrink-0 text-[#E8E6E1]" />}
                  </button>
                );
              })}

              {galleryUrl && galleryMeta && (
                <div
                  className={`flex items-center justify-between gap-1.5 rounded-lg border p-1.5 text-start transition-colors ${
                    selectedVideoKey === 'customGallery'
                      ? 'border-[#E8E6E1] bg-[#14151B] text-[#FFFFFF]'
                      : 'border-[#E8E6E1]/12 bg-[#060609] text-[#B8BAC2] hover:border-[#E8E6E1]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectVideo('customGallery')}
                    className="min-w-0 flex-1 cursor-pointer text-start"
                  >
                    <div className="font-ui truncate text-[11px] font-medium">
                      {t(lang, 'galleryBackdropActive')}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveGalleryBackdrop}
                    title={t(lang, 'removeGalleryBackdrop')}
                    aria-label={t(lang, 'removeGalleryBackdrop')}
                    className="cursor-pointer rounded p-1 text-[#848791] hover:text-[#D89B9B]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3 border-t border-[#E8E6E1]/10 pt-2.5">
              <button
                type="button"
                disabled={uploadingBackdrop}
                onClick={() => galleryInputRef.current?.click()}
                className="font-ui flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#93A8BC]/45 bg-[#E8E6E1] px-4 py-2 text-xs font-semibold text-[#020203] transition-colors hover:bg-white disabled:opacity-50"
              >
                {uploadingBackdrop ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                <span>{t(lang, 'addFromGallery')}</span>
                <span className="hidden text-[10px] font-normal text-[#3A3D45] sm:inline">
                  ({t(lang, 'galleryBackdropDesc')})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Verse Editor Modal */}
      {isEditingPoem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'poemCustomLabel')}
          className="animate-fade-soft fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4"
        >
          <div className="noir-panel w-full max-w-lg rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E8E6E1]/10 pb-3">
              <div className="flex items-center gap-2">
                <PenLine className="h-4 w-4 text-[#93A8BC]" />
                <h3 className="font-display text-sm font-semibold text-[#E8E6E1]">
                  {t(lang, 'poemCustomLabel')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingPoem(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/14 text-[#848791] hover:text-[#E8E6E1]"
                aria-label={t(lang, 'cancelPoemBtn')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="font-ui mt-2.5 text-xs text-[#848791]">{t(lang, 'poemCustomDesc')}</p>

            <form onSubmit={handleApplyEditedPoem} className="mt-3 space-y-3">
              <AppleEmojiTextarea
                wrapperClassName="w-full rounded-xl border border-[#E8E6E1]/18 bg-[#040406] focus-within:border-[#93A8BC]"
                dir="auto"
                value={draftPoem}
                onChange={(e) => setDraftPoem(e.target.value)}
                rows={5}
                placeholder={t(lang, 'poemPlaceholder')}
                placeholderClassName="text-[#4A4D56]"
                caretClassName="caret-[#E8E6E1]"
                mirrorClassName="font-poetry p-3.5 text-base leading-relaxed text-[#E8E6E1]"
                className="font-poetry p-3.5 text-base leading-relaxed focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleRestoreDefault}
                  className="font-ui inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8E6E1]/14 bg-[#0A0B0E] px-3 py-1.5 text-xs text-[#9C9EA8] hover:border-[#E8E6E1]/40 hover:text-[#E8E6E1]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t(lang, 'resetPoemBtn')}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingPoem(false)}
                    className="font-ui cursor-pointer rounded-lg border border-[#E8E6E1]/14 px-3 py-1.5 text-xs text-[#848791] hover:text-[#E8E6E1]"
                  >
                    {t(lang, 'cancelPoemBtn')}
                  </button>
                  <button
                    type="submit"
                    className="font-ui inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#E8E6E1] px-4 py-1.5 text-xs font-semibold text-[#020203] hover:bg-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{t(lang, 'savePoemBtn')}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Prompt: Keep this non-default verse in "أبيات الشعر خاصتك" paired with its current video? */}
      {keepPromptPoem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'keepPoemPromptTitle')}
          className="animate-fade-soft fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4"
        >
          <div className="noir-panel w-full max-w-md rounded-2xl p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-[#E8E6E1]/10 pb-3">
              <div className="flex items-center gap-2">
                <BookMarked className="h-4 w-4 shrink-0 text-[#93A8BC]" />
                <h3 className="font-display text-sm font-semibold text-[#E8E6E1]">
                  {t(lang, 'keepPoemPromptTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleSkipKeepPoem}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/14 text-[#848791] hover:text-[#E8E6E1]"
                aria-label={t(lang, 'close')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="font-ui mt-3 text-xs leading-relaxed text-[#9C9EA8]">
              {t(lang, 'keepPoemPromptDesc')}
            </p>

            <div className="mt-3 rounded-xl border border-[#E8E6E1]/12 bg-[#040406] p-3">
              <p
                dir="auto"
                className="font-poetry whitespace-pre-wrap text-sm leading-relaxed text-[#E8E6E1]"
              >
                <AppleText text={keepPromptPoem} emojiSize={16} />
              </p>
              <div className="font-ui mt-2 flex items-center gap-1.5 border-t border-[#E8E6E1]/8 pt-2 text-[11px] text-[#93A8BC]">
                <Film className="h-3 w-3 shrink-0" />
                <span>{t(lang, 'pairedVideoLabel')}</span>
                <span className="truncate font-medium text-[#E8E6E1]">
                  {lang === 'ar' ? activeBackdropInfo.labelAr : activeBackdropInfo.labelEn}
                </span>
              </div>
            </div>

            <div className="font-ui mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleSkipKeepPoem}
                className="cursor-pointer rounded-lg border border-[#E8E6E1]/16 px-3.5 py-2 text-xs text-[#9C9EA8] hover:text-[#E8E6E1]"
              >
                {t(lang, 'keepPoemSkipBtn')}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmKeepPoem()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#E8E6E1] px-4 py-2 text-xs font-semibold text-[#020203] hover:bg-white"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{t(lang, 'keepPoemConfirmBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Personal Saved Poetry Modal ("أبيات الشعر خاصتك") showing each verse paired with its video */}
      {isNotebookOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'myPoemsTitle')}
          className="animate-fade-soft fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4"
        >
          <div className="noir-panel w-full max-w-lg rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E8E6E1]/10 pb-3">
              <div className="flex items-center gap-2">
                <BookMarked className="h-4 w-4 text-[#93A8BC]" />
                <h3 className="font-display text-sm font-semibold text-[#E8E6E1]">
                  {t(lang, 'myPoemsTitle')} ({savedPoems.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNotebookOpen(false)}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/14 text-[#848791] hover:text-[#E8E6E1]"
                aria-label={t(lang, 'close')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="font-ui mt-2.5 text-xs text-[#848791]">{t(lang, 'myPoemsSubtitle')}</p>

            <div className="mt-3 space-y-2.5">
              {savedPoems.length === 0 ? (
                <div className="font-ui rounded-xl border border-dashed border-[#E8E6E1]/14 bg-[#040406] p-6 text-center text-xs text-[#6E717B]">
                  {t(lang, 'noSavedPoemsYet')}
                </div>
              ) : (
                <div className="max-h-80 space-y-2.5 overflow-y-auto pe-1">
                  {savedPoems.map((poem) => (
                    <article
                      key={poem.id}
                      className="rounded-xl border border-[#E8E6E1]/14 bg-[#050508] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p
                          dir="auto"
                          className="font-poetry flex-1 whitespace-pre-wrap text-sm leading-relaxed text-[#E8E6E1]"
                        >
                          <AppleText text={poem.text} emojiSize={16} />
                        </p>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedPoem(poem)}
                          aria-label={t(lang, 'deleteEntry')}
                          className="shrink-0 cursor-pointer p-1 text-[#646872] hover:text-[#D89B9B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="font-ui mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E6E1]/8 pt-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] text-[#93A8BC]">
                          <Film className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {lang === 'ar' ? poem.backdropLabelAr : poem.backdropLabelEn}
                          </span>
                        </span>

                        <button
                          type="button"
                          onClick={() => void handleUseSavedPoem(poem)}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#E8E6E1] px-2.5 py-1 text-[11px] font-semibold text-[#020203] hover:bg-white"
                        >
                          <Check className="h-3 w-3" />
                          <span>{t(lang, 'useOnStage')}</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Download / Preparing Modal with prominent X cancel/exit button */}
      {(exportProgress !== null || rawDownloading) && !exportedVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'جاري تجهيز الفيديو' : 'Preparing Video'}
          className="animate-fade-soft fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <div className="noir-panel w-full max-w-sm rounded-2xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E8E6E1]/10 pb-3">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-[#93A8BC]" />
                <h3 className="font-display text-sm font-semibold text-[#E8E6E1]">
                  {lang === 'ar' ? 'جاري تجهيز الفيديو بالكامل...' : 'Preparing Full Video...'}
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCancelExport}
                aria-label={lang === 'ar' ? 'إغلاق وإلغاء التحميل' : 'Cancel & close'}
                title={lang === 'ar' ? 'إغلاق وإلغاء التحميل' : 'Cancel & close'}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/18 bg-[#050507] text-[#C8CAD2] transition-colors hover:border-[#E8E6E1]/50 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[#BFC2CB]">
                <span className="font-ui">
                  {lang === 'ar'
                    ? 'معالجة الإطارات بسلاسة دون تقطيع'
                    : 'Encoding every frame smoothly'}
                </span>
                <span className="font-mono font-semibold tabular-nums text-[#E8E6E1]">
                  {exportProgress ?? 50}%
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#15171D]">
                <div
                  className="h-full rounded-full bg-[#E8E6E1] transition-[width] duration-150"
                  style={{ width: `${Math.max(4, exportProgress ?? 50)}%` }}
                />
              </div>

              <p className="font-ui pt-1 text-[11px] leading-relaxed text-[#848791]">
                {lang === 'ar'
                  ? 'يتم حفظ الفيديو كاملاً من البداية حتى النهاية. يمكنك الضغط على ✕ للخروج في أي وقت.'
                  : 'Exporting full duration start-to-finish. Tap ✕ anytime to cancel and exit.'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCancelExport}
              className="font-ui mt-4 flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#E8E6E1]/16 bg-[#050507] px-3 text-xs font-medium text-[#C8CAD2] transition-colors hover:border-[#E8E6E1]/45 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'إلغاء والخروج' : 'Cancel & Exit'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Cross-Device Export Ready & Save Modal (Laptop, iPhone, Android & iPad) */}
      {exportedVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'حفظ الفيديو' : 'Save Video'}
          className="animate-fade-soft fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <div className="noir-panel w-full max-w-md rounded-2xl p-4 shadow-2xl sm:p-5">
            <div className="flex items-center justify-between border-b border-[#E8E6E1]/10 pb-2.5">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 text-[#93A8BC]" />
                <h3 className="font-display text-sm font-semibold text-[#E8E6E1]">
                  {lang === 'ar' ? 'الفيديو جاهز للتنزيل' : 'Video Ready to Save'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeExportModal}
                aria-label={t(lang, 'close')}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#E8E6E1]/14 text-[#848791] hover:text-[#E8E6E1]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 overflow-hidden rounded-xl border border-[#E8E6E1]/12 bg-[#020203]">
              <video
                src={exportedVideo.url}
                controls
                playsInline
                preload="auto"
                autoPlay
                loop
                muted
                onCanPlay={(e) => {
                  const vid = e.currentTarget;
                  vid.muted = true;
                  vid.defaultMuted = true;
                  vid.playsInline = true;
                  vid.setAttribute('webkit-playsinline', '');
                  vid.play().catch(() => {});
                }}
                className="aspect-video w-full object-contain"
              />
            </div>

            <div className="font-ui mt-2 flex items-center justify-between text-[11px] text-[#848791]">
              <span className="font-mono uppercase">
                {exportedVideo.ext}
                {typeof exportedVideo.durationSec === 'number'
                  ? ` • ${exportedVideo.durationSec.toFixed(1)}s`
                  : ''}
              </span>
              <span className="font-mono tabular-nums">
                {(exportedVideo.sizeBytes / (1024 * 1024)).toFixed(2)} MB
              </span>
            </div>

            {exportedVideo.isFallbackOriginal && (
              <p className="font-ui mt-2 text-[11px] text-[#93A8BC]">
                {lang === 'ar'
                  ? 'تم تجهيز ملف الفيديو الأصلي للتنزيل المباشر بسلاسة على جهازك.'
                  : 'Prepared the original video file for smooth direct download on your device.'}
              </p>
            )}

            <div className="font-ui mt-3.5 flex flex-col gap-2">
              {canShareVideoFile(exportedVideo.blob, exportedVideo.fileName) ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleShareOrSaveExport()}
                    className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E8E6E1] px-4 text-xs font-semibold text-[#020203] transition-colors hover:bg-white"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>
                      {lang === 'ar' ? 'حفظ الفيديو في الهاتف / المشاركة' : 'Save to Photos / Share'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadBlobFile(exportedVideo.url, exportedVideo.fileName);
                      onToast?.(t(lang, 'toastVideoDownloaded'));
                    }}
                    className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E8E6E1]/18 bg-[#0B0C10] px-4 text-xs font-medium text-[#E8E6E1] hover:border-[#E8E6E1]/45"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{lang === 'ar' ? 'تنزيل كملف فيديو' : 'Download Video File'}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    downloadBlobFile(exportedVideo.url, exportedVideo.fileName);
                    onToast?.(t(lang, 'toastVideoDownloaded'));
                  }}
                  className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E8E6E1] px-4 text-xs font-semibold text-[#020203] transition-colors hover:bg-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'ar'
                      ? `تنزيل الفيديو (.${exportedVideo.ext.toUpperCase()})`
                      : `Download Video (.${exportedVideo.ext.toUpperCase()})`}
                  </span>
                </button>
              )}

              {!exportedVideo.isFallbackOriginal &&
                !(selectedVideoKey === 'customGallery' && galleryMeta?.kind === 'image') && (
                  <button
                    type="button"
                    disabled={rawDownloading}
                    onClick={() => void handleDownloadRawVideo()}
                    className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[11px] text-[#9C9EA8] transition-colors hover:text-[#E8E6E1] disabled:opacity-50"
                  >
                    <Download className="h-3 w-3" />
                    <span>
                      {lang === 'ar'
                        ? 'تنزيل فيديو الخلفية الأصلي فقط'
                        : 'Download original backdrop video only'}
                    </span>
                  </button>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
