export type ContentValidationError = 'empty' | 'link' | 'phone' | 'too_long' | null;

// Only block external links (http/https/www/domains) and phone numbers.
// Intentionally ZERO word censorship or banned-word filters.
const LINK_REGEX = /(?:https?:\/\/|ftp:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|net|org|io|co|me|info|biz|app|dev|xyz|ly|tv|sa|ae|eg|uk|de|fr|jp)(?:\/\S*)?\b/i;

// Matches international/local phone numbers: 7+ digits allowing spaces, dashes, dots, parentheses, optional +
const PHONE_REGEX = /(?:\+?\d[\s\-().]*){7,}\d/;

// Normalize Arabic-Indic digits (٠-٩) and Extended Arabic-Indic digits (۰-۹) for phone check only
function normalizeDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function validateUserContent(text: string, maxLength?: number): ContentValidationError {
  const trimmed = text.trim();
  if (!trimmed) return 'empty';
  if (typeof maxLength === 'number' && maxLength > 0 && trimmed.length > maxLength) return 'too_long';
  if (LINK_REGEX.test(trimmed)) return 'link';
  const normalized = normalizeDigits(trimmed);
  if (PHONE_REGEX.test(normalized)) return 'phone';
  return null;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
