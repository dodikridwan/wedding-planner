export const DEFAULT_ALLOWED_EMAILS: readonly string[] = [
  'partner1@example.com',
  'partner2@example.com',
];

export const SHARED_WORKSPACE_ID = 'main';
export const MAX_NOTIFICATION_RECIPIENTS = 20;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

export function isValidRecipientEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  return normalized.length >= 5 && normalized.length <= 160 && EMAIL_PATTERN.test(normalized);
}

export function parseAllowedEmails(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') {
    return [...DEFAULT_ALLOWED_EMAILS];
  }
  const parsed = raw
    .split(/[,;\n]+/)
    .map((entry) => normalizeEmail(entry))
    .filter((entry) => isValidRecipientEmail(entry));
  const unique = Array.from(new Set(parsed));
  return unique.length > 0 ? unique : [...DEFAULT_ALLOWED_EMAILS];
}

export function getConfiguredAllowedEmails(): string[] {
  const envVal =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_ALLOWED_EMAILS === 'string'
      ? import.meta.env.VITE_ALLOWED_EMAILS
      : undefined;
  return parseAllowedEmails(envVal);
}

export function isEmailAllowed(
  email: string | null | undefined,
  emailVerified: boolean | undefined,
  allowedEmails: readonly string[] = getConfiguredAllowedEmails()
): boolean {
  if (emailVerified !== true) return false;
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return allowedEmails.some((allowed) => normalizeEmail(allowed) === normalized);
}

export function getWorkerApiBase(): string {
  const raw =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_WORKER_API_BASE === 'string'
      ? import.meta.env.VITE_WORKER_API_BASE.trim()
      : '';
  return raw.replace(/\/+$/, '');
}

export type DevPreviewAuthOverride = 'allowed' | 'denied' | null;

/**
 * Localhost-only preview helper stripped completely from production builds
 * (import.meta.env.DEV is statically false in Vite production bundles).
 */
export function getDevPreviewAuthOverride(): DevPreviewAuthOverride {
  if (typeof import.meta === 'undefined' || !import.meta.env?.DEV) {
    return null;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    return null;
  }
  const param = new URLSearchParams(window.location.search).get('previewAuth');
  if (param === 'allowed' || param === 'denied') {
    return param;
  }
  return null;
}
