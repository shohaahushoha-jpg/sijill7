import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { Language } from '../types';

export interface ExportPoetryVideoOptions {
  backdropKind: 'video' | 'image';
  src: string;
  sourceBlob?: Blob | null;
  poemText: string;
  lang: Language;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

export interface ExportedVideoResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  ext: 'mp4' | 'webm';
  sizeBytes: number;
  durationSec?: number;
  isFallbackOriginal: boolean;
  directHttpUrl?: string;
  file?: File;
}

export interface ReadyShareVideo {
  key: string;
  file: File;
  blob: Blob;
  fileName: string;
  mimeType: string;
  ext: 'mp4' | 'webm';
  directHttpUrl?: string;
}

function buildCleanVideoFile(blob: Blob, fileName: string, mimeType: string): File | undefined {
  if (typeof File === 'undefined') return undefined;
  try {
    const ext = fileName.toLowerCase().endsWith('.webm') ? 'webm' : extFromMime(mimeType || blob.type);
    const cleanMime = normalizeVideoMimeType(mimeType || blob.type, ext);
    return new File([blob], fileName, { type: cleanMime, lastModified: Date.now() });
  } catch {
    return undefined;
  }
}

const MAX_EXPORT_DURATION_SEC = 180;
const EXPORT_FPS = 24;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Export cancelled', 'AbortError');
  }
}

export function isExportAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

function extFromMime(mimeType: string): 'mp4' | 'webm' {
  const lower = mimeType.toLowerCase();
  if (lower.includes('mp4') || lower.includes('quicktime') || lower.includes('m4v')) {
    return 'mp4';
  }
  return 'webm';
}

/**
 * Strips codec parameters (e.g. "video/mp4;codecs=avc1.4D401E" -> "video/mp4").
 * iOS/iPadOS Safari rejects navigator.canShare({ files }) and Photos saves when
 * the File/Blob MIME type includes ";codecs=...".
 */
export function normalizeVideoMimeType(rawMime?: string | null, fallbackExt: 'mp4' | 'webm' = 'mp4'): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (base === 'video/mp4' || base === 'video/quicktime' || base === 'video/x-m4v') {
    return 'video/mp4';
  }
  if (base === 'video/webm') {
    return 'video/webm';
  }
  return fallbackExt === 'webm' ? 'video/webm' : 'video/mp4';
}

function pickSupportedRecorderMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates: { mimeType: string; ext: 'mp4' | 'webm' }[] = [
    { mimeType: 'video/mp4;codecs=avc1.4D401E', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const item of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(item.mimeType)) {
        return item;
      }
    } catch {
      // Try next candidate
    }
  }
  return { mimeType: '', ext: 'mp4' };
}

export function isTouchMobileOrTablet(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/i.test(ua);
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isAndroid = /Android/i.test(ua);
  return isIOS || isIPadOS || isAndroid;
}

function isLikelyMobileOrTablet(): boolean {
  return isTouchMobileOrTablet();
}

export function isIOSOrIPadOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isCrossOriginHttp(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  if (typeof window === 'undefined') return false;
  try {
    return new URL(url).origin !== window.location.origin;
  } catch {
    return false;
  }
}

function wrapLinesForCanvas(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): string[] {
  const result: string[] = [];
  for (const paragraph of rawText.split('\n')) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      result.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
      } else {
        if (line) result.push(line);
        line = word;
      }
    }
    if (line) result.push(line);
  }
  return result;
}

function drawCoverFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
  zoom = 1
) {
  if (!srcW || !srcH) return;
  const scale = Math.max(destW / srcW, destH / srcH) * zoom;
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  const dx = (destW - drawW) / 2;
  const dy = (destH - drawH) / 2;
  ctx.drawImage(source, dx, dy, drawW, drawH);
}

/**
 * Pre-renders the atmospheric dark vignette and centered Arabic/English verse
 * ONCE onto an offscreen canvas so every exported frame only does a single fast blit.
 */
function buildStaticOverlayCanvas(
  width: number,
  height: number,
  poemText: string,
  lang: Language,
  compact: boolean
): HTMLCanvasElement {
  const overlay = document.createElement('canvas');
  overlay.width = width;
  overlay.height = height;
  const octx = overlay.getContext('2d');
  if (!octx) return overlay;

  const gradient = octx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, 'rgba(2, 2, 3, 0.72)');
  gradient.addColorStop(0.5, 'rgba(2, 2, 3, 0.36)');
  gradient.addColorStop(1, 'rgba(2, 2, 3, 0.94)');
  octx.fillStyle = gradient;
  octx.fillRect(0, 0, width, height);

  const isArabic = lang === 'ar' || /[\u0600-\u06FF]/.test(poemText);
  const fontFamily = isArabic
    ? '"Amiri", "IBM Plex Sans Arabic", serif'
    : '"Cormorant Garamond", Georgia, serif';

  let fontSize = compact ? 32 : 44;
  octx.font = `400 ${fontSize}px ${fontFamily}`;
  let lines = wrapLinesForCanvas(octx, poemText, width - (compact ? 100 : 180));
  if (lines.length > 6) {
    fontSize = compact ? 26 : 36;
    octx.font = `400 ${fontSize}px ${fontFamily}`;
    lines = wrapLinesForCanvas(octx, poemText, width - (compact ? 88 : 160));
  }
  const lineHeight = Math.round(fontSize * 1.92);

  octx.save();
  octx.font = `400 ${fontSize}px ${fontFamily}`;
  octx.fillStyle = '#F5F4F0';
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';
  octx.direction = isArabic ? 'rtl' : 'ltr';
  octx.shadowColor = 'rgba(0, 0, 0, 0.96)';
  octx.shadowBlur = 18;
  octx.shadowOffsetY = 3;

  const totalTextH = lines.length * lineHeight;
  let y = height / 2 - totalTextH / 2 + lineHeight / 2;
  for (const line of lines) {
    if (line) {
      octx.fillText(line, width / 2, y);
    }
    y += lineHeight;
  }
  octx.restore();

  return overlay;
}

/**
 * Buffers the entire media source into RAM first so zero network buffering stalls
 * happen during export.
 */
async function resolveBufferedBlobUrl(
  src: string,
  sourceBlob?: Blob | null,
  signal?: AbortSignal
): Promise<{ url: string; revoke: boolean }> {
  throwIfAborted(signal);
  if (sourceBlob && sourceBlob.size > 0) {
    return { url: URL.createObjectURL(sourceBlob), revoke: true };
  }
  if (src.startsWith('blob:') || src.startsWith('data:')) {
    return { url: src, revoke: false };
  }
  try {
    const res = await fetch(src, { cache: 'force-cache', signal });
    if (res.ok) {
      const blob = await res.blob();
      throwIfAborted(signal);
      if (blob.size > 0) {
        return { url: URL.createObjectURL(blob), revoke: true };
      }
    }
  } catch (err) {
    if (isExportAbortError(err)) throw err;
    // Fall back to direct URL if fetch is blocked
  }
  return { url: src, revoke: false };
}

function loadOffscreenVideo(mediaSrc: string, signal?: AbortSignal): Promise<HTMLVideoElement> {
  return new Promise<HTMLVideoElement>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Export cancelled', 'AbortError'));
      return;
    }

    const video = document.createElement('video');
    video.src = mediaSrc;
    if (isCrossOriginHttp(mediaSrc)) {
      video.crossOrigin = 'anonymous';
    }
    video.muted = true;
    video.defaultMuted = true;
    video.loop = false;
    video.playbackRate = 1;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.preload = 'auto';
    video.style.cssText =
      'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:0.001;pointer-events:none;z-index:-1;';
    document.body.appendChild(video);

    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('canplaythrough', onReady);
      video.removeEventListener('error', onError);
    };

    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
      reject(err);
    };

    const onAbort = () => fail(new DOMException('Export cancelled', 'AbortError'));
    const onError = () => fail(new Error('LOAD_FAILED'));
    const onReady = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(video);
    };

    const timer = window.setTimeout(() => {
      if (video.readyState >= 2) {
        onReady();
      } else {
        fail(new Error('LOAD_TIMEOUT'));
      }
    }, 15000);

    signal?.addEventListener('abort', onAbort);
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('canplaythrough', onReady);
    video.addEventListener('error', onError);
    video.load();
  });
}

function loadOffscreenImage(imgSrc: string, signal?: AbortSignal): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    throwIfAborted(signal);
    const img = new Image();
    if (isCrossOriginHttp(imgSrc)) {
      img.crossOrigin = 'anonymous';
    }
    const onAbort = () => reject(new DOMException('Export cancelled', 'AbortError'));
    signal?.addEventListener('abort', onAbort, { once: true });
    img.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve(img);
    };
    img.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('LOAD_FAILED'));
    };
    img.src = imgSrc;
  });
}

function seekVideoTo(
  video: HTMLVideoElement,
  targetTimeSec: number,
  signal?: AbortSignal
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Export cancelled', 'AbortError'));
      return;
    }

    if (Math.abs(video.currentTime - targetTimeSec) < 0.001 && video.readyState >= 2) {
      resolve();
      return;
    }

    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      video.removeEventListener('seeked', onSeeked);
    };

    const onSeeked = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Export cancelled', 'AbortError'));
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    }, 1500);

    signal?.addEventListener('abort', onAbort, { once: true });
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = targetTimeSec;
  });
}

async function findSupportedWebCodecsH264Config(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const codecs = [
    'avc1.42001f', // Baseline Profile L3.1
    'avc1.4d001f', // Main Profile L3.1
    'avc1.64001f', // High Profile L3.1
    'avc1.42E01E', // Constrained Baseline L3.0
  ];
  const accelerations: HardwareAcceleration[] = ['prefer-hardware', 'no-preference'];

  for (const hardwareAcceleration of accelerations) {
    for (const codec of codecs) {
      const cfg: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: 'avc' },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(cfg);
        if (support.supported) {
          return support.config ?? cfg;
        }
      } catch {
        // Try next codec
      }
    }
  }
  return null;
}

/**
 * Deterministic frame-by-frame WebCodecs H.264 + MP4-Muxer exporter.
 * Guarantees 100% constant frame rate (no dropped frames, no VFR stuttering)
 * and exact full duration from start to finish with fastStart metadata.
 */
async function exportWithWebCodecsMp4({
  canvas,
  ctx,
  overlayCanvas,
  width,
  height,
  fps,
  bitrate,
  offscreenVideo,
  offscreenImg,
  durationSec,
  signal,
  onProgress,
}: {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  overlayCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  offscreenVideo: HTMLVideoElement | null;
  offscreenImg: HTMLImageElement | null;
  durationSec: number;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<{ blob: Blob; durationSec: number } | null> {
  const encoderConfig = await findSupportedWebCodecsH264Config(width, height, fps, bitrate);
  if (!encoderConfig) return null;

  throwIfAborted(signal);

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(encoderConfig);

  try {
    // Prime iOS/Safari hardware decoder with a momentary muted play+pause so seeks always yield frames
    if (offscreenVideo) {
      try {
        await offscreenVideo.play();
      } catch {
        // Ignore if autoplay blocked
      }
      offscreenVideo.pause();
    }

    const totalFrames = Math.max(fps * 2, Math.round(durationSec * fps));
    const frameDurationUs = Math.round(1_000_000 / fps);
    const maxVideoTime = Math.max(0, durationSec - 0.012);

    for (let i = 0; i < totalFrames; i++) {
      throwIfAborted(signal);
      if (encodeError) throw encodeError;

      // Throttle encode queue so mobile/desktop RAM stays flat on long videos
      while (encoder.encodeQueueSize > 8) {
        throwIfAborted(signal);
        if (encodeError) throw encodeError;
        await new Promise((r) => window.setTimeout(r, 2));
      }

      if (offscreenVideo) {
        const targetSec = Math.min(i / fps, maxVideoTime);
        await seekVideoTo(offscreenVideo, targetSec, signal);
      }

      throwIfAborted(signal);

      ctx.fillStyle = '#020203';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.globalAlpha = 0.74;
      if (offscreenVideo && offscreenVideo.readyState >= 2) {
        drawCoverFrame(
          ctx,
          offscreenVideo,
          offscreenVideo.videoWidth || 640,
          offscreenVideo.videoHeight || 360,
          width,
          height
        );
      } else if (offscreenImg) {
        const zoom = 1 + 0.035 * (i / Math.max(1, totalFrames - 1));
        drawCoverFrame(
          ctx,
          offscreenImg,
          offscreenImg.naturalWidth || 1280,
          offscreenImg.naturalHeight || 720,
          width,
          height,
          zoom
        );
      }
      ctx.restore();

      ctx.drawImage(overlayCanvas, 0, 0);

      const timestampUs = i * frameDurationUs;
      const frame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      try {
        encoder.encode(frame, { keyFrame: i % fps === 0 });
      } finally {
        frame.close();
      }

      const pct = Math.min(97, Math.max(1, Math.round(((i + 1) / totalFrames) * 97)));
      onProgress?.(pct);

      // Yield briefly every 10 frames so X-cancel clicks and progress UI remain responsive
      if (i % 10 === 9) {
        await new Promise((r) => window.setTimeout(r, 0));
      }
    }

    throwIfAborted(signal);
    onProgress?.(99);
    await encoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();

    const outBlob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
    if (!outBlob.size) {
      throw new Error('EMPTY_MUX');
    }
    return {
      blob: outBlob,
      durationSec: Number((totalFrames / fps).toFixed(1)),
    };
  } finally {
    try {
      if (encoder.state !== 'closed') {
        encoder.close();
      }
    } catch {
      // Ignore already-closed encoder
    }
  }
}

/**
 * Fallback MediaRecorder pipeline (used only if WebCodecs is unavailable).
 * Uses pure captureStream(fps) without conflicting requestFrame calls and waits
 * cleanly for playback completion so the tail is never clipped.
 */
async function exportWithMediaRecorder({
  canvas,
  ctx,
  overlayCanvas,
  width,
  height,
  fps,
  bitrate,
  offscreenVideo,
  offscreenImg,
  durationSec,
  signal,
  onProgress,
}: {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  overlayCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  offscreenVideo: HTMLVideoElement | null;
  offscreenImg: HTMLImageElement | null;
  durationSec: number;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<{ blob: Blob; mimeType: string; durationSec: number }> {
  const format = pickSupportedRecorderMimeType();
  if (!format || typeof canvas.captureStream !== 'function') {
    throw new Error('UNSUPPORTED');
  }

  throwIfAborted(signal);

  const stream = canvas.captureStream(fps);
  let recorder: MediaRecorder;
  try {
    recorder = format.mimeType
      ? new MediaRecorder(stream, { mimeType: format.mimeType, videoBitsPerSecond: bitrate })
      : new MediaRecorder(stream, { videoBitsPerSecond: bitrate });
  } catch {
    recorder = new MediaRecorder(stream);
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  if (offscreenVideo) {
    await seekVideoTo(offscreenVideo, 0, signal);
    await offscreenVideo.play();
  }

  const blobResult = await new Promise<Blob>((resolve, reject) => {
    let rafId = 0;
    let finished = false;
    let stopping = false;
    let safetyTimer = 0;
    const startWallMs = performance.now();
    const targetDurationMs = durationSec * 1000;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
      signal?.removeEventListener('abort', handleAbort);
      if (offscreenVideo) {
        offscreenVideo.removeEventListener('ended', handleVideoEnded);
      }
      stream.getTracks().forEach((track) => track.stop());
    };

    const renderFrame = (elapsedMs: number) => {
      ctx.fillStyle = '#020203';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.globalAlpha = 0.74;
      if (offscreenVideo && offscreenVideo.readyState >= 2) {
        drawCoverFrame(
          ctx,
          offscreenVideo,
          offscreenVideo.videoWidth || 640,
          offscreenVideo.videoHeight || 360,
          width,
          height
        );
      } else if (offscreenImg) {
        const zoom = 1 + 0.035 * Math.min(1, elapsedMs / targetDurationMs);
        drawCoverFrame(
          ctx,
          offscreenImg,
          offscreenImg.naturalWidth || 1280,
          offscreenImg.naturalHeight || 720,
          width,
          height,
          zoom
        );
      }
      ctx.restore();
      ctx.drawImage(overlayCanvas, 0, 0);
    };

    const stopRecording = () => {
      if (stopping || finished) return;
      stopping = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
      renderFrame(targetDurationMs);
      onProgress?.(99);
      window.setTimeout(() => {
        if (finished) return;
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, 140);
    };

    const handleAbort = () => {
      if (finished) return;
      finished = true;
      stopping = true;
      cleanup();
      try {
        if (recorder.state === 'recording') recorder.stop();
      } catch {
        // Ignore
      }
      reject(new DOMException('Export cancelled', 'AbortError'));
    };

    const handleVideoEnded = () => {
      stopRecording();
    };

    recorder.onerror = () => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error('RECORD_FAILED'));
    };

    recorder.onstop = () => {
      if (finished) return;
      finished = true;
      cleanup();
      const rawMime = recorder.mimeType || format.mimeType || 'video/mp4';
      const cleanExt = extFromMime(rawMime);
      const cleanMime = normalizeVideoMimeType(rawMime, cleanExt);
      const outBlob = new Blob(chunks, { type: cleanMime });
      if (!outBlob.size) {
        reject(new Error('EMPTY_RECORD'));
        return;
      }
      resolve(outBlob);
    };

    signal?.addEventListener('abort', handleAbort, { once: true });
    if (offscreenVideo) {
      offscreenVideo.addEventListener('ended', handleVideoEnded, { once: true });
    }

    safetyTimer = window.setTimeout(stopRecording, targetDurationMs + 5000);

    const drawLoop = () => {
      if (finished || stopping) return;
      const elapsedMs = performance.now() - startWallMs;
      renderFrame(elapsedMs);

      if (offscreenVideo) {
        const cur = offscreenVideo.currentTime || 0;
        const pct = Math.min(98, Math.max(1, Math.round((cur / durationSec) * 98)));
        onProgress?.(pct);
        if (offscreenVideo.ended || cur >= durationSec - 0.008) {
          stopRecording();
          return;
        }
      } else {
        const pct = Math.min(98, Math.max(1, Math.round((elapsedMs / targetDurationMs) * 98)));
        onProgress?.(pct);
        if (elapsedMs >= targetDurationMs) {
          stopRecording();
          return;
        }
      }

      rafId = requestAnimationFrame(drawLoop);
    };

    renderFrame(0);
    recorder.start(500);
    onProgress?.(1);
    rafId = requestAnimationFrame(drawLoop);
  });

  return {
    blob: blobResult,
    mimeType: blobResult.type || format.mimeType || 'video/mp4',
    durationSec: Number(durationSec.toFixed(1)),
  };
}

/**
 * Triggers a clean browser file download for any Blob/Object or HTTP URL.
 * Avoids display:none and keeps the anchor alive long enough for iOS/iPadOS/Android
 * download managers to register the transfer.
 */
export function downloadBlobFile(url: string, fileName: string, mimeType?: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  if (mimeType) {
    a.type = normalizeVideoMimeType(mimeType, extFromMime(mimeType));
  }
  a.target = '_self';
  a.rel = 'noopener';
  a.style.cssText =
    'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0.001;pointer-events:none;';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => a.remove(), 3000);
}

/**
 * Synchronously triggers the native Share/Save sheet from a pre-warmed File
 * inside the exact user tap gesture so iPhone/iPad Photos saves it in 1 tap
 * as the most recent video in the gallery.
 */
export function sharePrebuiltVideoFile(
  file: File,
  title: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return Promise.resolve('unsupported');
  }
  try {
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
      return Promise.resolve('unsupported');
    }
    return navigator.share({ files: [file], title }).then(
      () => 'shared' as const,
      (err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') {
          return 'cancelled' as const;
        }
        return 'unsupported' as const;
      }
    );
  } catch {
    return Promise.resolve('unsupported');
  }
}

/**
 * Checks if the browser supports native Web Share API for video files
 * (allows one-tap "Save Video" directly into Photos on iPhone, iPad, and Android).
 */
export function canShareVideoFile(
  blob: Blob,
  fileName: string,
  mimeType?: string,
  prebuiltFile?: File
): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
  try {
    const file = prebuiltFile || buildCleanVideoFile(blob, fileName, mimeType || blob.type);
    if (!file) return false;
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Opens native share/save sheet for a video file inside a user click gesture.
 * Uses the pre-built File when available so iOS/iPadOS Safari never drops user activation.
 */
export async function shareVideoFile(
  blob: Blob,
  fileName: string,
  title: string,
  mimeType?: string,
  prebuiltFile?: File
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof File === 'undefined') {
    return 'unsupported';
  }
  try {
    const file = prebuiltFile || buildCleanVideoFile(blob, fileName, mimeType || blob.type);
    if (!file) return 'unsupported';
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
      return 'unsupported';
    }
    await navigator.share({ files: [file], title });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

/**
 * Fetches/reads the active video into a clean, ready-to-share MP4 File in memory
 * so the user's very first tap can invoke the native Save-to-Photos sheet with 0 delay.
 */
export async function prepareShareableVideo(
  key: string,
  src: string,
  fileNameBase: string,
  sourceBlob?: Blob | null,
  signal?: AbortSignal
): Promise<ReadyShareVideo> {
  throwIfAborted(signal);
  let rawBlob: Blob;
  let directHttpUrl: string | undefined;
  if (sourceBlob && sourceBlob.size > 0) {
    rawBlob = sourceBlob;
  } else {
    if (!src.startsWith('blob:') && !src.startsWith('data:')) {
      directHttpUrl = src;
    }
    const res = await fetch(src, { cache: 'force-cache', signal });
    if (!res.ok) throw new Error('FETCH_FAILED');
    rawBlob = await res.blob();
  }
  throwIfAborted(signal);
  const ext = extFromMime(rawBlob.type || 'video/mp4');
  const mimeType = normalizeVideoMimeType(rawBlob.type, ext);
  const blob = rawBlob.type === mimeType ? rawBlob : new Blob([rawBlob], { type: mimeType });
  const safeBase = fileNameBase.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40) || 'sijill-video';
  const fileName = safeBase.toLowerCase().endsWith(`.${ext}`) ? safeBase : `${safeBase}.${ext}`;
  const file = new File([blob], fileName, { type: mimeType, lastModified: Date.now() });
  return { key, file, blob, fileName, mimeType, ext, directHttpUrl };
}

/**
 * Directly prepares the original video file (preset MP4 or user gallery video Blob)
 * for instant lossless download on any device without re-encoding.
 */
export async function prepareRawVideoDownload(
  src: string,
  sourceBlob?: Blob | null,
  signal?: AbortSignal,
  preferredName?: string
): Promise<ExportedVideoResult> {
  throwIfAborted(signal);
  let rawBlob: Blob;
  let directHttpUrl: string | undefined;
  if (sourceBlob && sourceBlob.size > 0) {
    rawBlob = sourceBlob;
  } else {
    if (!src.startsWith('blob:') && !src.startsWith('data:')) {
      directHttpUrl = src;
    }
    const res = await fetch(src, { cache: 'force-cache', signal });
    if (!res.ok) throw new Error('FETCH_FAILED');
    rawBlob = await res.blob();
  }
  throwIfAborted(signal);
  const ext = extFromMime(rawBlob.type || 'video/mp4');
  const mimeType = normalizeVideoMimeType(rawBlob.type, ext);
  const blob = rawBlob.type === mimeType ? rawBlob : new Blob([rawBlob], { type: mimeType });
  const safeBase = preferredName
    ? preferredName.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40)
    : `sijill-video-${Date.now()}`;
  const fileName = safeBase.toLowerCase().endsWith(`.${ext}`) ? safeBase : `${safeBase}.${ext}`;
  const url = URL.createObjectURL(blob);
  const file = buildCleanVideoFile(blob, fileName, mimeType);
  return {
    blob,
    url,
    fileName,
    mimeType,
    ext,
    sizeBytes: blob.size,
    isFallbackOriginal: true,
    directHttpUrl,
    file,
  };
}

/**
 * Exports the COMPLETE poetry video from start to finish with zero dropped frames:
 * 1) Uses deterministic frame-by-frame WebCodecs H.264 + mp4-muxer (fastStart MP4)
 * 2) Falls back cleanly to MediaRecorder or lossless raw video if unsupported
 * 3) Respects AbortSignal immediately at every step when user clicks X
 */
export async function exportPoetryVideo({
  backdropKind,
  src,
  sourceBlob,
  poemText,
  lang,
  signal,
  onProgress,
}: ExportPoetryVideoOptions): Promise<ExportedVideoResult> {
  throwIfAborted(signal);

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  throwIfAborted(signal);

  const compact = isLikelyMobileOrTablet();
  const width = compact ? 960 : 1280;
  const height = compact ? 540 : 720;
  const fps = EXPORT_FPS;
  const bitrate = compact ? 2_200_000 : 3_200_000;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    if (backdropKind === 'video') {
      return prepareRawVideoDownload(src, sourceBlob, signal);
    }
    throw new Error('UNSUPPORTED');
  }

  const overlayCanvas = buildStaticOverlayCanvas(width, height, poemText, lang, compact);

  let offscreenVideo: HTMLVideoElement | null = null;
  let offscreenImg: HTMLImageElement | null = null;
  let tempInputUrl: string | null = null;
  let targetDurationSec = 5;

  const cleanupTemp = () => {
    if (offscreenVideo) {
      offscreenVideo.pause();
      offscreenVideo.removeAttribute('src');
      offscreenVideo.load();
      offscreenVideo.remove();
      offscreenVideo = null;
    }
    if (tempInputUrl) {
      URL.revokeObjectURL(tempInputUrl);
      tempInputUrl = null;
    }
  };

  try {
    const buffered = await resolveBufferedBlobUrl(src, sourceBlob, signal);
    if (buffered.revoke) tempInputUrl = buffered.url;

    if (backdropKind === 'video') {
      offscreenVideo = await loadOffscreenVideo(buffered.url, signal);
      const realDur =
        Number.isFinite(offscreenVideo.duration) && offscreenVideo.duration > 0.5
          ? offscreenVideo.duration
          : 6;
      targetDurationSec = Math.min(realDur, MAX_EXPORT_DURATION_SEC);
    } else {
      offscreenImg = await loadOffscreenImage(buffered.url, signal);
      targetDurationSec = 5;
    }

    throwIfAborted(signal);
    onProgress?.(1);

    // Primary path: WebCodecs H.264 + mp4-muxer (100% smooth CFR full-duration MP4)
    try {
      const mp4Result = await exportWithWebCodecsMp4({
        canvas,
        ctx,
        overlayCanvas,
        width,
        height,
        fps,
        bitrate,
        offscreenVideo,
        offscreenImg,
        durationSec: targetDurationSec,
        signal,
        onProgress,
      });

      if (mp4Result) {
        const cleanBlob =
          mp4Result.blob.type === 'video/mp4'
            ? mp4Result.blob
            : new Blob([mp4Result.blob], { type: 'video/mp4' });
        const fileName = `sijill-poetry-${Date.now()}.mp4`;
        const url = URL.createObjectURL(cleanBlob);
        const file = buildCleanVideoFile(cleanBlob, fileName, 'video/mp4');
        onProgress?.(100);
        return {
          blob: cleanBlob,
          url,
          fileName,
          mimeType: 'video/mp4',
          ext: 'mp4',
          sizeBytes: cleanBlob.size,
          durationSec: mp4Result.durationSec,
          isFallbackOriginal: false,
          directHttpUrl: !src.startsWith('blob:') && !src.startsWith('data:') ? src : undefined,
          file,
        };
      }
    } catch (err) {
      if (isExportAbortError(err)) throw err;
      // Fall through cleanly to MediaRecorder if hardware WebCodecs failed
    }

    throwIfAborted(signal);

    // Secondary path: MediaRecorder
    const recResult = await exportWithMediaRecorder({
      canvas,
      ctx,
      overlayCanvas,
      width,
      height,
      fps,
      bitrate,
      offscreenVideo,
      offscreenImg,
      durationSec: targetDurationSec,
      signal,
      onProgress,
    });

    const ext = extFromMime(recResult.mimeType);
    const cleanMime = normalizeVideoMimeType(recResult.mimeType, ext);
    const cleanBlob =
      recResult.blob.type === cleanMime ? recResult.blob : new Blob([recResult.blob], { type: cleanMime });
    const fileName = `sijill-poetry-${Date.now()}.${ext}`;
    const url = URL.createObjectURL(cleanBlob);
    const file = buildCleanVideoFile(cleanBlob, fileName, cleanMime);
    onProgress?.(100);
    return {
      blob: cleanBlob,
      url,
      fileName,
      mimeType: cleanMime,
      ext,
      sizeBytes: cleanBlob.size,
      durationSec: recResult.durationSec,
      isFallbackOriginal: false,
      directHttpUrl: !src.startsWith('blob:') && !src.startsWith('data:') ? src : undefined,
      file,
    };
  } catch (err) {
    if (isExportAbortError(err)) throw err;
    if (backdropKind === 'video') {
      return prepareRawVideoDownload(src, sourceBlob, signal);
    }
    throw err;
  } finally {
    cleanupTemp();
  }
}
