import { createClient, type Session, type User } from '@supabase/supabase-js';

export interface SijillAuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  emailVerified: boolean;
}

const DEFAULT_SUPABASE_URL = 'https://eohshrlunjlzdixywvwo.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_s1s0ANHC7xafoKZ3HY9BSQ_CrpMyP-G';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_URL;

const supabasePublishableKey =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'sijill-supabase-auth',
  },
});

let latestUser: SijillAuthUser | null = null;

function mapSupabaseUser(user: User): SijillAuthUser {
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const fullName =
    typeof meta.full_name === 'string'
      ? meta.full_name
      : typeof meta.name === 'string'
      ? meta.name
      : '';
  const avatarUrl =
    typeof meta.avatar_url === 'string'
      ? meta.avatar_url
      : typeof meta.picture === 'string'
      ? meta.picture
      : null;

  return {
    uid: user.id,
    email: user.email || '',
    displayName: fullName || user.email?.split('@')[0] || 'Google User',
    photoURL: avatarUrl,
    emailVerified: Boolean(user.email_confirmed_at),
  };
}

/** Returns the cached authenticated user ID synchronously when signed in. */
export function getCurrentAuthUid(): string | null {
  return latestUser?.uid ?? null;
}

export function getAuthErrorCode(err: unknown): string {
  if (
    err &&
    typeof err === 'object' &&
    'code' in err &&
    typeof (err as { code: unknown }).code === 'string'
  ) {
    return (err as { code: string }).code;
  }
  if (err instanceof Error) {
    if (err.message.startsWith('auth/')) return err.message;
    const lower = err.message.toLowerCase();
    if (lower.includes('network') || lower.includes('fetch')) {
      return 'auth/network-request-failed';
    }
    if (lower.includes('redirect')) {
      return 'auth/unauthorized-domain';
    }
    if (lower.includes('provider is not enabled')) {
      return 'auth/provider-not-enabled';
    }
    return err.message;
  }
  return '';
}

/** Returns true when the app is running inside a preview or third-party iframe. */
export function isEmbeddedInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function getOAuthRedirectUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_SUPABASE_URL;
  return `${window.location.origin}${window.location.pathname}`;
}

/**
 * Starts Google OAuth sign-in via Supabase Auth.
 * Inside embedded preview iframes, Google blocks OAuth redirects with 403,
 * so we fail cleanly and guide the user to open the standalone tab link.
 */
export async function signInWithGoogle(): Promise<
  { status: 'signed_in'; user: SijillAuthUser } | { status: 'redirecting' }
> {
  if (isEmbeddedInIframe()) {
    throw new Error('auth/redirect-blocked-in-iframe');
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getOAuthRedirectUrl(),
      queryParams: {
        prompt: 'select_account',
      },
    },
  });

  if (error) {
    throw error;
  }

  return { status: 'redirecting' };
}

/** Explicit Google OAuth redirect helper (shared with modal/gate buttons). */
export async function signInWithGoogleRedirect(): Promise<void> {
  await signInWithGoogle();
}

/** Resolves any active session immediately after returning from OAuth redirect. */
export async function consumeGoogleRedirectResult(): Promise<SijillAuthUser | null> {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.user) return null;
    latestUser = mapSupabaseUser(data.session.user);
    return latestUser;
  } catch {
    return null;
  }
}

/** Signs out from Supabase Auth and clears persisted session. */
export async function signOutFromSupabase(): Promise<void> {
  latestUser = null;
  await supabase.auth.signOut();
}

/** Subscribes to persisted Supabase Auth state changes across reloads. */
export function subscribeToSupabaseAuth(
  callback: (user: SijillAuthUser | null) => void
): () => void {
  let active = true;

  const emitSession = (session: Session | null) => {
    if (!active) return;
    latestUser = session?.user ? mapSupabaseUser(session.user) : null;
    callback(latestUser);
  };

  void supabase.auth
    .getSession()
    .then(({ data }) => {
      emitSession(data.session);
    })
    .catch(() => {
      emitSession(null);
    });

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    emitSession(session);
  });

  return () => {
    active = false;
    subscription.unsubscribe();
  };
}
