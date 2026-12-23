/**
 * Client-side salted SHA-256 hashing for per-sheet private diary passwords.
 * Passwords are NEVER stored in plain text in localStorage or exported backups.
 */

function fallbackHash(input: string): string {
  // Deterministic lightweight fallback only when Web Crypto is unavailable (e.g. insecure LAN HTTP)
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function generateEntrySalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
}

export async function hashEntryPassword(password: string, salt: string): Promise<string> {
  const normalized = password.trim();
  const payload = `sijill::${salt}::${normalized}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(digest));
    return `sha256_${bytes.map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return fallbackHash(payload);
}

export async function verifyEntryPassword(
  password: string,
  salt: string | null | undefined,
  expectedHash: string | null | undefined
): Promise<boolean> {
  if (!expectedHash || !salt) return false;
  const computed = await hashEntryPassword(password, salt);
  return computed === expectedHash;
}
