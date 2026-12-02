import { clearStoredActiveClient } from '@/context/activeClient/activeClientStorage';
import { clearAllPersistentState } from '@/hooks/usePersistentState';
import { clearLocalSession, ensureFreshUser, getUserManager } from '@/services/keycloak';

/**
 * Ending a session the server no longer honours, as nr-cbr does (its context/auth/refreshSession.ts).
 *
 * <p>Two triggers: a token that can no longer be renewed (the Keycloak session timed out while idle),
 * found before a request is sent; and a 401 from the API. Either way the app must not carry on as if
 * signed in — before this, requests went out unsigned, every one 401'd, and the screens kept showing
 * cached data with "Could not load …" errors.
 */

/** Set when a session ends on its own (expiry, idle timeout), so the landing page can say why. */
export const SESSION_EXPIRED_FLAG = 'scs.sessionExpired';

let endingSession = false;

/** Clears the stored session and the app's saved state, then returns to the sign-in page. */
export async function endSession(): Promise<void> {
  if (endingSession) {
    return;
  }
  // Offline, the server cannot be reached to say anything; keep the screen rather than strand the user.
  if (!navigator.onLine) {
    return;
  }
  endingSession = true;
  try {
    sessionStorage.setItem(SESSION_EXPIRED_FLAG, '1');
  } catch {
    /* storage disabled — the sign-out still proceeds */
  }
  clearAllPersistentState();
  clearStoredActiveClient();
  await clearLocalSession();
  window.location.href = `${window.location.origin}/`;
}

/**
 * A 401 means the session is over as far as the server is concerned. End it when there is one: a
 * Keycloak session stored here, or — with none stored — a request that was signed anyway, which is
 * the in-memory mock session (dev / E2E), ended by the reload. A signed-out visitor's unsigned 401
 * is not a session to end, and ending nothing would loop. Returns whether a session was ended.
 */
export async function handleUnauthorized(requestWasSigned = false): Promise<boolean> {
  if (endingSession) {
    return true;
  }
  let stored = false;
  try {
    stored = Boolean((await getUserManager().getUser())?.access_token);
  } catch {
    stored = false;
  }
  if (!stored && !requestWasSigned) {
    return false;
  }
  await endSession();
  return true;
}

/**
 * A current access token for a request: renewed first if it is about to expire. If it cannot be
 * renewed, the session is ended rather than the request sent unsigned. With no stored session at all
 * (signed out), simply undefined.
 */
export async function freshAccessToken(): Promise<string | undefined> {
  let stored;
  try {
    stored = await getUserManager().getUser();
  } catch {
    return undefined;
  }
  if (!stored?.access_token) {
    return undefined;
  }
  const fresh = await ensureFreshUser();
  if (!fresh?.access_token) {
    await endSession();
    return undefined;
  }
  return fresh.access_token;
}
