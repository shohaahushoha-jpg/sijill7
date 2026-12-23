import React, { memo, useEffect, useRef, useState } from 'react';

interface AmbientVideoProps {
  src: string;
  poster?: string;
  className?: string;
  paused?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
}

// Shared in-memory Blob cache with ref-counted LRU eviction so looping videos
// play smoothly from RAM without bloating phone memory.
const blobUrlCache = new Map<string, string>();
const blobRefCounts = new Map<string, number>();
const inflightCache = new Map<string, Promise<string>>();

function isMobileOrLowMemory(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (nav.connection?.saveData) return true;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) return true;
  if (nav.connection?.effectiveType && /2g|3g/.test(nav.connection.effectiveType)) return true;
  return window.innerWidth < 768;
}

function getMaxBlobCacheSize(): number {
  return isMobileOrLowMemory() ? 5 : 18;
}

function retainBlobUrl(src: string): void {
  if (!isCacheableUrl(src)) return;
  blobRefCounts.set(src, (blobRefCounts.get(src) || 0) + 1);
  // Touch LRU order
  const existing = blobUrlCache.get(src);
  if (existing) {
    blobUrlCache.delete(src);
    blobUrlCache.set(src, existing);
  }
}

function releaseBlobUrl(src: string): void {
  if (!isCacheableUrl(src)) return;
  const next = Math.max(0, (blobRefCounts.get(src) || 0) - 1);
  blobRefCounts.set(src, next);
  evictUnusedBlobs();
}

function evictUnusedBlobs(): void {
  const max = getMaxBlobCacheSize();
  if (blobUrlCache.size <= max) return;
  for (const [key, objectUrl] of blobUrlCache.entries()) {
    if (blobUrlCache.size <= max) break;
    if ((blobRefCounts.get(key) || 0) > 0) continue;
    blobUrlCache.delete(key);
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // ignore revoke errors
    }
  }
}

// Shared global gesture-unlock registry so the very first tap/scroll/click
// anywhere on mobile Safari/Chrome unlocks every mounted video at once.
const pendingGestureCallbacks = new Set<() => void>();
let globalGestureAttached = false;

function onGlobalUnlockGesture() {
  if (pendingGestureCallbacks.size === 0) {
    detachGlobalUnlockListeners();
    return;
  }
  const callbacks = Array.from(pendingGestureCallbacks);
  callbacks.forEach((fn) => fn());
}

function attachGlobalUnlockListeners() {
  if (globalGestureAttached || typeof window === 'undefined') return;
  globalGestureAttached = true;
  const opts: AddEventListenerOptions = { passive: true, capture: true };
  window.addEventListener('pointerdown', onGlobalUnlockGesture, opts);
  window.addEventListener('touchstart', onGlobalUnlockGesture, opts);
  window.addEventListener('touchend', onGlobalUnlockGesture, opts);
  window.addEventListener('click', onGlobalUnlockGesture, opts);
  window.addEventListener('keydown', onGlobalUnlockGesture, opts);
  window.addEventListener('scroll', onGlobalUnlockGesture, opts);
}

function detachGlobalUnlockListeners() {
  if (!globalGestureAttached || typeof window === 'undefined') return;
  globalGestureAttached = false;
  const opts: EventListenerOptions = { capture: true };
  window.removeEventListener('pointerdown', onGlobalUnlockGesture, opts);
  window.removeEventListener('touchstart', onGlobalUnlockGesture, opts);
  window.removeEventListener('touchend', onGlobalUnlockGesture, opts);
  window.removeEventListener('click', onGlobalUnlockGesture, opts);
  window.removeEventListener('keydown', onGlobalUnlockGesture, opts);
  window.removeEventListener('scroll', onGlobalUnlockGesture, opts);
}

function registerGestureUnlock(fn: () => void) {
  pendingGestureCallbacks.add(fn);
  attachGlobalUnlockListeners();
}

function unregisterGestureUnlock(fn: () => void) {
  pendingGestureCallbacks.delete(fn);
  if (pendingGestureCallbacks.size === 0) {
    detachGlobalUnlockListeners();
  }
}

function isCacheableUrl(src: string): boolean {
  return src.startsWith('/') && !src.startsWith('//');
}

function loadVideoIntoMemory(src: string): Promise<string> {
  if (!src) return Promise.resolve(src);
  const cached = blobUrlCache.get(src);
  if (cached) {
    // Bump LRU recency
    blobUrlCache.delete(src);
    blobUrlCache.set(src, cached);
    return Promise.resolve(cached);
  }

  if (!isCacheableUrl(src)) return Promise.resolve(src);

  const pending = inflightCache.get(src);
  if (pending) return pending;

  const task = fetch(src, { cache: 'force-cache' })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.blob();
    })
    .then((blob) => {
      if (!blob || blob.size === 0) throw new Error('Empty video blob');
      const objectUrl = URL.createObjectURL(blob);
      blobUrlCache.set(src, objectUrl);
      evictUnusedBlobs();
      inflightCache.delete(src);
      return objectUrl;
    })
    .catch(() => {
      inflightCache.delete(src);
      return src;
    });

  inflightCache.set(src, task);
  return task;
}

/**
 * Immediately warms priority videos into RAM. On desktop/tablet it also quietly
 * preloads remaining scenes; on phones/low-RAM devices it keeps memory lean by
 * caching only active core clips and loading other scenes on tap/hover.
 */
export function preloadAmbientVideos(
  priorityUrls: string[],
  backgroundUrls: string[] = []
): void {
  if (typeof window === 'undefined') return;

  const lowMem = isMobileOrLowMemory();
  const priorityTargets = lowMem ? priorityUrls.slice(0, 2) : priorityUrls;

  const uniquePriority = Array.from(
    new Set(priorityTargets.filter((u) => isCacheableUrl(u) && !blobUrlCache.has(u)))
  );

  const priorityTasks = uniquePriority.map((url) => loadVideoIntoMemory(url));

  // Keep phone RAM & mobile bandwidth free for active videos
  if (lowMem || backgroundUrls.length === 0) return;

  const prioritySet = new Set(priorityUrls);
  const queue = Array.from(
    new Set(
      backgroundUrls.filter(
        (u) => !prioritySet.has(u) && isCacheableUrl(u) && !blobUrlCache.has(u)
      )
    )
  );
  if (queue.length === 0) return;

  const startBackgroundPool = () => {
    const workers = Math.min(3, queue.length);
    const runWorker = async () => {
      while (queue.length > 0) {
        const nextUrl = queue.shift();
        if (!nextUrl) break;
        if (!blobUrlCache.has(nextUrl)) {
          await loadVideoIntoMemory(nextUrl);
        }
      }
    };
    for (let i = 0; i < workers; i += 1) {
      void runWorker();
    }
  };

  let started = false;
  const triggerPool = () => {
    if (started) return;
    started = true;
    startBackgroundPool();
  };
  void Promise.allSettled(priorityTasks).then(triggerPool);
  window.setTimeout(triggerPool, 500);
}

/**
 * Warms a single clip into RAM ahead of interaction (e.g. hover/tap in picker).
 */
export function warmupAmbientVideo(url: string): void {
  if (typeof window === 'undefined') return;
  if (isCacheableUrl(url) && !blobUrlCache.has(url)) {
    void loadVideoIntoMemory(url);
  }
}

function enforceSilentInlineAttributes(vid: HTMLVideoElement): void {
  vid.muted = true;
  vid.defaultMuted = true;
  vid.volume = 0;
  vid.playsInline = true;
  vid.loop = true;
  vid.setAttribute('muted', '');
  vid.setAttribute('playsinline', '');
  vid.setAttribute('webkit-playsinline', '');
}

function isVideoVisibleInLayout(vid: HTMLVideoElement): boolean {
  if (typeof document !== 'undefined' && document.hidden) return false;
  return vid.offsetWidth > 0 && vid.offsetHeight > 0;
}

/**
 * Bulletproof, RAM-cached, zero-stutter looping background video.
 * - Starts immediately (never hides the <video> while fetching) and upgrades to
 *   a RAM Blob URL seamlessly without breaking playback
 * - Reuses the same <video> element without cold-tearing down the hardware decoder
 * - Synchronizes `muted` & `playsinline` DOM attributes for iOS/iPadOS/Safari
 * - Detects visibility changes (`display: none` -> `block` on Phone tabs) via ResizeObserver
 * - Recovers from any silent stall, loop-boundary hang, or GPU sleep within ~600ms
 */
export const AmbientVideo: React.FC<AmbientVideoProps> = memo(({
  src,
  poster,
  className = '',
  paused = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const currentSourceRef = useRef(src);
  currentSourceRef.current = src;

  const pendingBlobRef = useRef<string | null>(null);
  const hasFrameRef = useRef(false);

  // Start immediately from RAM cache if ready, otherwise stream directly without delay
  const [resolvedSrc, setResolvedSrc] = useState<string>(
    () => blobUrlCache.get(src) ?? src
  );
  const [hasFrame, setHasFrame] = useState<boolean>(() => Boolean(blobUrlCache.get(src)));

  // Resolve same-origin video into RAM Blob cache while letting playback begin immediately
  useEffect(() => {
    retainBlobUrl(src);
    pendingBlobRef.current = null;
    const cached = blobUrlCache.get(src);
    if (cached) {
      hasFrameRef.current = true;
      setHasFrame(true);
      setResolvedSrc(cached);
      return () => {
        releaseBlobUrl(src);
      };
    }

    hasFrameRef.current = false;
    setHasFrame(false);
    setResolvedSrc(src);

    if (!isCacheableUrl(src)) {
      return () => {
        releaseBlobUrl(src);
      };
    }

    let cancelled = false;
    loadVideoIntoMemory(src).then((blobUrl) => {
      if (cancelled || currentSourceRef.current !== src || blobUrl === src) return;

      const vid = videoRef.current;
      // If not yet playing smoothly, switch to RAM Blob immediately
      if (!vid || vid.readyState < 2 || vid.paused || !hasFrameRef.current) {
        setResolvedSrc(blobUrl);
      } else {
        // Defer swap to loop start (or first stall) so current playback never jumps mid-frame
        pendingBlobRef.current = blobUrl;
      }
    });

    return () => {
      cancelled = true;
      releaseBlobUrl(src);
    };
  }, [src]);

  // Resilient continuous playback, visibility observer & fast self-healing watchdog
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !resolvedSrc) return;

    enforceSilentInlineAttributes(vid);

    let disposed = false;
    let retryTimer: number | null = null;
    let lastTime = -1;
    let stallTicks = 0;
    let errorRetries = 0;

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const promotePendingBlob = (): boolean => {
      const pending = pendingBlobRef.current;
      if (!pending || pending === resolvedSrc) return false;
      pendingBlobRef.current = null;
      setResolvedSrc(pending);
      return true;
    };

    const ensurePlay = () => {
      if (disposed) return;
      enforceSilentInlineAttributes(vid);

      if (pausedRef.current) {
        if (!vid.paused) vid.pause();
        return;
      }
      if (!isVideoVisibleInLayout(vid)) return;
      if (!vid.paused && !vid.ended) return;

      const playPromise = vid.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            unregisterGestureUnlock(handleGesture);
          })
          .catch(() => {
            registerGestureUnlock(handleGesture);
          });
      }
    };

    function handleGesture() {
      if (disposed || pausedRef.current) return;
      enforceSilentInlineAttributes(vid!);
      if (!isVideoVisibleInLayout(vid!)) return;
      vid!
        .play()
        .then(() => {
          unregisterGestureUnlock(handleGesture);
        })
        .catch(() => {});
    }

    const scheduleRecovery = (delay = 70) => {
      if (disposed || pausedRef.current || !isVideoVisibleInLayout(vid)) return;
      clearRetry();
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        ensurePlay();
      }, delay);
    };

    const markReady = () => {
      if (disposed) return;
      if (vid.videoWidth > 0 || vid.readyState >= 2) {
        hasFrameRef.current = true;
        setHasFrame(true);
      }
      ensurePlay();
    };

    const handlePlaying = () => {
      if (disposed) return;
      hasFrameRef.current = true;
      setHasFrame(true);
      stallTicks = 0;
      errorRetries = 0;
      lastTime = vid.currentTime;
      unregisterGestureUnlock(handleGesture);
    };

    const handleTimeUpdate = () => {
      if (disposed) return;
      // If we streamed initially and now have the RAM Blob waiting, upgrade cleanly at loop start
      if (pendingBlobRef.current && vid.currentTime < 0.14) {
        promotePendingBlob();
      }
    };

    const handleEnded = () => {
      if (disposed || pausedRef.current) return;
      if (promotePendingBlob()) return;
      try {
        vid.currentTime = 0;
      } catch {
        // Ignore seek errors while buffer resets
      }
      ensurePlay();
    };

    const handlePause = () => {
      if (disposed || pausedRef.current || !isVideoVisibleInLayout(vid)) return;
      scheduleRecovery(45);
    };

    const handleStallOrWaiting = () => {
      if (disposed || pausedRef.current || !isVideoVisibleInLayout(vid)) return;
      if (promotePendingBlob()) return;
      scheduleRecovery(150);
    };

    const handleError = () => {
      if (disposed || pausedRef.current) return;
      if (promotePendingBlob()) return;
      if (errorRetries < 2) {
        errorRetries += 1;
        window.setTimeout(() => {
          if (disposed || pausedRef.current) return;
          enforceSilentInlineAttributes(vid);
          vid.load();
          ensurePlay();
        }, 250 * errorRetries);
      }
    };

    const handleResumeCheck = () => {
      if (disposed) return;
      if (isVideoVisibleInLayout(vid) && !pausedRef.current) {
        stallTicks = 0;
        ensurePlay();
      }
    };

    // Detect `display: none` -> `block` transitions (e.g. Phone tabs or modal opens)
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        if (!disposed && !pausedRef.current && isVideoVisibleInLayout(vid)) {
          ensurePlay();
        }
      });
      resizeObserver.observe(vid);
    }

    vid.addEventListener('loadeddata', markReady);
    vid.addEventListener('canplay', markReady);
    vid.addEventListener('canplaythrough', markReady);
    vid.addEventListener('playing', handlePlaying);
    vid.addEventListener('timeupdate', handleTimeUpdate);
    vid.addEventListener('ended', handleEnded);
    vid.addEventListener('pause', handlePause);
    vid.addEventListener('stalled', handleStallOrWaiting);
    vid.addEventListener('waiting', handleStallOrWaiting);
    vid.addEventListener('error', handleError);
    document.addEventListener('visibilitychange', handleResumeCheck);
    window.addEventListener('pageshow', handleResumeCheck);
    window.addEventListener('focus', handleResumeCheck);
    window.addEventListener('online', handleResumeCheck);

    // Fast 300ms watchdog catches any silent decoder freeze or missed loop boundary within ~0.6s
    const watchdogId = window.setInterval(() => {
      if (disposed || pausedRef.current || !isVideoVisibleInLayout(vid)) return;

      if (vid.paused || vid.ended) {
        stallTicks = 0;
        if (promotePendingBlob()) return;
        if (vid.ended) {
          try {
            vid.currentTime = 0;
          } catch {
            // noop
          }
        }
        ensurePlay();
        return;
      }

      if (vid.readyState >= 2) {
        const nowTime = vid.currentTime;
        if (Math.abs(nowTime - lastTime) < 0.005) {
          stallTicks += 1;
          if (stallTicks === 2) {
            if (promotePendingBlob()) return;
            try {
              if (vid.duration && nowTime >= vid.duration - 0.16) {
                vid.currentTime = 0;
              } else {
                vid.currentTime = Math.max(0, nowTime + 0.04);
              }
            } catch {
              // noop
            }
            vid.play().catch(() => {});
          } else if (stallTicks >= 4) {
            // Hard decoder self-heal if Chromium/WebKit surface went stale
            stallTicks = 0;
            if (!promotePendingBlob()) {
              try {
                const targetUrl = blobUrlCache.get(currentSourceRef.current) ?? resolvedSrc;
                vid.src = targetUrl;
                enforceSilentInlineAttributes(vid);
                vid.load();
                vid.play().catch(() => {});
              } catch {
                // noop
              }
            }
          }
        } else {
          lastTime = nowTime;
          stallTicks = 0;
        }
      }
    }, 300);

    if (paused) {
      vid.pause();
    } else {
      ensurePlay();
    }

    return () => {
      disposed = true;
      window.clearInterval(watchdogId);
      clearRetry();
      unregisterGestureUnlock(handleGesture);
      resizeObserver?.disconnect();
      vid.removeEventListener('loadeddata', markReady);
      vid.removeEventListener('canplay', markReady);
      vid.removeEventListener('canplaythrough', markReady);
      vid.removeEventListener('playing', handlePlaying);
      vid.removeEventListener('timeupdate', handleTimeUpdate);
      vid.removeEventListener('ended', handleEnded);
      vid.removeEventListener('pause', handlePause);
      vid.removeEventListener('stalled', handleStallOrWaiting);
      vid.removeEventListener('waiting', handleStallOrWaiting);
      vid.removeEventListener('error', handleError);
      document.removeEventListener('visibilitychange', handleResumeCheck);
      window.removeEventListener('pageshow', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
      window.removeEventListener('online', handleResumeCheck);
    };
  }, [resolvedSrc, paused]);

  return (
    <>
      {poster && (
        <img
          src={poster}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className={`gpu-layer pointer-events-none select-none transition-opacity duration-300 ${className} ${
            hasFrame ? '!opacity-0' : ''
          }`}
        />
      )}
      <video
        ref={videoRef}
        src={resolvedSrc}
        poster={poster}
        autoPlay={!paused}
        loop
        muted
        playsInline
        disablePictureInPicture
        disableRemotePlayback
        controls={false}
        draggable={false}
        preload="auto"
        aria-hidden="true"
        className={`gpu-layer pointer-events-none select-none will-change-transform transition-opacity duration-200 ${className} ${
          hasFrame || !poster ? '' : '!opacity-0'
        }`}
      />
    </>
  );
});

AmbientVideo.displayName = 'AmbientVideo';
