/**
 * High-capacity IndexedDB photo & custom backdrop media storage for Sijill.
 * Falls back gracefully to in-memory storage if IndexedDB is blocked.
 */

const DB_NAME = 'sijill_media_db_v1';
const DB_VERSION = 2;
const STORE_NAME = 'diary_images';
const CUSTOM_MEDIA_STORE = 'custom_media';

const memoryFallback = new Map<string, string>();
const customMediaFallback = new Map<string, Blob>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        if (!db.objectStoreNames.contains(CUSTOM_MEDIA_STORE)) {
          db.createObjectStore(CUSTOM_MEDIA_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function saveDiaryImage(id: string, dataUrl: string): Promise<void> {
  memoryFallback.set(id, dataUrl);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(dataUrl, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getDiaryImage(id: string): Promise<string | null> {
  if (memoryFallback.has(id)) return memoryFallback.get(id) ?? null;
  const db = await openDb();
  if (!db) return null;
  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const val = typeof req.result === 'string' ? req.result : null;
        if (val) memoryFallback.set(id, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteDiaryImage(id: string): Promise<void> {
  memoryFallback.delete(id);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function exportAllDiaryImages(ids: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of ids) {
    const val = await getDiaryImage(id);
    if (val) out[id] = val;
  }
  return out;
}

export async function saveCustomMediaBlob(key: string, blob: Blob): Promise<void> {
  customMediaFallback.set(key, blob);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_MEDIA_STORE, 'readwrite');
      tx.objectStore(CUSTOM_MEDIA_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCustomMediaBlob(key: string): Promise<Blob | null> {
  if (customMediaFallback.has(key)) return customMediaFallback.get(key) ?? null;
  const db = await openDb();
  if (!db) return null;
  return new Promise<Blob | null>((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_MEDIA_STORE, 'readonly');
      const req = tx.objectStore(CUSTOM_MEDIA_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result instanceof Blob ? req.result : null;
        if (val) customMediaFallback.set(key, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteCustomMediaBlob(key: string): Promise<void> {
  customMediaFallback.delete(key);
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(CUSTOM_MEDIA_STORE, 'readwrite');
      tx.objectStore(CUSTOM_MEDIA_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Compresses an uploaded gallery File cleanly via canvas to keep storage fast & crisp.
 */
export function compressImageFile(file: File, maxDimension = 1080, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Not an image'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read failed'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Empty file'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Image decode failed'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses a gallery image specifically for public posts so it stays safely below
 * Firestore's 120,000-character document validation cap.
 */
export async function compressPublicPostImage(file: File, maxChars = 114000): Promise<string> {
  const attempts: [number, number][] = [
    [820, 0.78],
    [680, 0.7],
    [540, 0.62],
    [420, 0.55],
  ];
  for (const [dim, q] of attempts) {
    const out = await compressImageFile(file, dim, q);
    if (out.length <= maxChars) return out;
  }
  return compressImageFile(file, 360, 0.48);
}

export function makeDiaryImageId(): string {
  return `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
