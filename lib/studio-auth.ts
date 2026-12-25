import { supabase } from '@/lib/supabase';
import { rateLimiter } from '@/lib/rate-limiter';

export interface AdminUser {
  id?: string;
  username: string;
  displayName: string;
  role: string;
}
export interface AuthSession { token: string; user: AdminUser; expiresAt: string; rememberMe: boolean }

const STORAGE_KEY_TOKEN = 'lokesh_studio_session_token';
const STORAGE_KEY_USER = 'lokesh_studio_admin_user';
const STORAGE_KEY_EXPIRES = 'lokesh_studio_session_expires';
const STORAGE_KEY_REMEMBER = 'lokesh_studio_remember_me';
const LEGACY_KEYS = ['lokesh_studio_custom_hash','lokesh_studio_custom_username','lokesh_studio_reset_otp','lokesh_studio_reset_otp_exp','lokesh_studio_reset_email'];
const UNAVAILABLE = 'Studio authentication is unavailable. Check the Supabase connection and authentication setup, then try again.';
const RECOVERY_DISABLED = 'Email recovery is not configured. No OTP has been sent. Reset through the authorized Supabase project dashboard.';

function storageValue(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(key) || sessionStorage.getItem(key); } catch { return null; }
}
export function getStoredSessionToken(): string | null { return storageValue(STORAGE_KEY_TOKEN); }
export function getStoredAdminUser(): AdminUser | null {
  try { return JSON.parse(storageValue(STORAGE_KEY_USER) || 'null'); } catch { return null; }
}
function clearLegacyCredentials() {
  if (typeof window === 'undefined') return;
  for (const key of LEGACY_KEYS) {
    try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch {}
  }
}
export function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  for (const key of [STORAGE_KEY_TOKEN, STORAGE_KEY_USER, STORAGE_KEY_EXPIRES, STORAGE_KEY_REMEMBER, 'studio_admin_session']) {
    try { localStorage.removeItem(key); sessionStorage.removeItem(key); } catch {}
  }
  clearLegacyCredentials();
}
function saveSession(token: string, user: AdminUser, expiresAt: string, rememberMe: boolean): void {
  if (typeof window === 'undefined') return;
  clearLegacyCredentials();
  const storage = rememberMe ? localStorage : sessionStorage;
  const other = rememberMe ? sessionStorage : localStorage;
  storage.setItem(STORAGE_KEY_TOKEN, token);
  storage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
  storage.setItem(STORAGE_KEY_EXPIRES, expiresAt);
  storage.setItem(STORAGE_KEY_REMEMBER, String(rememberMe));
  for (const key of [STORAGE_KEY_TOKEN, STORAGE_KEY_USER, STORAGE_KEY_EXPIRES, STORAGE_KEY_REMEMBER]) other.removeItem(key);
}
function parseUser(value: any): AdminUser | null {
  if (!value || typeof value.username !== 'string' || !value.username || value.role !== 'admin') return null;
  return { id: value.id, username: value.username, displayName: value.display_name || value.username, role: value.role };
}
async function rpc(name: string, args: Record<string, unknown>) {
  // The server, not the browser, validates credentials and session tokens.
  return await supabase.rpc(name, args).abortSignal(AbortSignal.timeout(12000));
}

export const studioAuth = {
  async login(usernameInput: string, passwordInput: string, rememberMe = true): Promise<{ success: boolean; user?: AdminUser; error?: string }> {
    const username = usernameInput.trim();
    if (!username || !passwordInput) return { success: false, error: 'Enter both your username and password.' };
    clearLegacyCredentials();
    const limit = rateLimiter.check('login');
    if (!limit.allowed) return { success: false, error: `Too many failed attempts. Try again in ${limit.retryAfterSeconds} seconds.` };
    try {
      const { data, error } = await rpc('studio_admin_login', { p_username: username, p_password: passwordInput, p_remember_me: rememberMe });
      if (error || !data) return { success: false, error: UNAVAILABLE };
      if (data.success !== true) {
        rateLimiter.recordAttempt('login');
        return { success: false, error: 'Incorrect username or password. Please try again.' };
      }
      const user = parseUser(data.user);
      if (!user || typeof data.session_token !== 'string' || !data.session_token || !Number.isFinite(Date.parse(data.expires_at)) || Date.parse(data.expires_at) <= Date.now()) {
        return { success: false, error: 'Studio returned an invalid session. Please try again.' };
      }
      saveSession(data.session_token, user, data.expires_at, rememberMe);
      rateLimiter.reset('login');
      return { success: true, user };
    } catch { return { success: false, error: UNAVAILABLE }; }
  },

  async verifySession(): Promise<{ valid: boolean; user?: AdminUser; unavailable?: boolean }> {
    clearLegacyCredentials();
    const token = getStoredSessionToken();
    if (!token) { clearStoredSession(); return { valid: false }; }
    try {
      // The server decides whether the persisted session remains valid; a stale
      // local expiration must not discard a session that was renewed elsewhere.
      const { data, error } = await rpc('studio_admin_verify_session', { p_session_token: token });
      if (getStoredSessionToken() !== token || error || !data) return { valid: false, unavailable: true };
      const user = parseUser(data.user);
      if (data.valid === true && user) {
        const expiresAt = data.expires_at || storageValue(STORAGE_KEY_EXPIRES) || '';
        if (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now()) return { valid: false, unavailable: true };
        const rememberMe = typeof data.remember_me === 'boolean' ? data.remember_me : storageValue(STORAGE_KEY_REMEMBER) === 'true';
        saveSession(token, user, expiresAt, rememberMe);
        return { valid: true, user };
      }
      if (data.valid === false) { clearStoredSession(); return { valid: false }; }
      return { valid: false, unavailable: true };
    } catch { return { valid: false, unavailable: true }; } // do not discard credentials on outage
  },

  async logout(): Promise<void> {
    const token = getStoredSessionToken();
    clearStoredSession();
    try { if (token) await rpc('studio_admin_logout', { p_session_token: token }); } catch {}
  },

  async logoutAll(): Promise<{ success: boolean }> {
    const token = getStoredSessionToken();
    try {
      if (!token) return { success: false };
      const { data, error } = await rpc('studio_admin_logout_all', { p_session_token: token });
      return { success: !error && data?.success === true };
    } catch { return { success: false }; }
    finally { clearStoredSession(); }
  },

  async updateUsername(newUsername: string, displayName?: string): Promise<{ success: boolean; error?: string; message?: string; user?: AdminUser }> {
    const username = newUsername.trim();
    const token = getStoredSessionToken();
    if (username.length < 3) return { success: false, error: 'Username must be at least 3 characters.' };
    if (!token) return { success: false, error: 'Sign in again before changing your username.' };
    try {
      const { data, error } = await rpc('studio_admin_update_profile', { p_session_token: token, p_new_username: username, p_new_display_name: displayName?.trim() || username });
      const user = parseUser(data?.user);
      if (error) return { success: false, error: UNAVAILABLE };
      if (data?.success !== true || !user) return { success: false, error: data?.error || 'Unable to update username.' };
      if (typeof window !== 'undefined') (localStorage.getItem(STORAGE_KEY_TOKEN) ? localStorage : sessionStorage).setItem(STORAGE_KEY_USER, JSON.stringify(user));
      return { success: true, message: 'Username updated.', user };
    } catch { return { success: false, error: UNAVAILABLE }; }
  },

  async changePassword(newPassword: string, currentPassword?: string): Promise<{ success: boolean; error?: string; message?: string }> {
    const token = getStoredSessionToken();
    if (!token || !currentPassword) return { success: false, error: 'Your current password is required.' };
    if (newPassword.length < 12) return { success: false, error: 'Use a new password of at least 12 characters.' };
    try {
      const { data, error } = await rpc('studio_admin_change_password', { p_session_token: token, p_new_password: newPassword, p_current_password: currentPassword });
      if (error) return { success: false, error: UNAVAILABLE };
      if (data?.success !== true) return { success: false, error: data?.error || 'Unable to change password.' };
      return { success: true, message: 'Password updated on the server.' };
    } catch { return { success: false, error: UNAVAILABLE }; }
  },

  // Recovery is deliberately disabled until a server-verified email channel exists.
  async requestPasswordResetOtp(_email: string) { return { success: false, error: RECOVERY_DISABLED }; },
  async verifyPasswordResetOtpAndSetPassword(_email: string, _otp: string, _password: string) { return { success: false, error: RECOVERY_DISABLED }; },

  async deleteAccountAndData(_password: string): Promise<{ success: boolean; error?: string }> {
    return { success: false, error: 'Account erasure requires the authorized database owner. No account or data has been deleted.' };
  },
};
export const studioAuthService = studioAuth;
