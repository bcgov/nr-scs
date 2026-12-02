import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
const ensureFreshUser = vi.fn();
const clearLocalSession = vi.fn().mockResolvedValue(undefined);
vi.mock('@/services/keycloak', () => ({
  getUserManager: () => ({ getUser }),
  ensureFreshUser: () => ensureFreshUser(),
  clearLocalSession: () => clearLocalSession(),
}));
const clearAllPersistentState = vi.fn();
vi.mock('@/hooks/usePersistentState', () => ({ clearAllPersistentState: () => clearAllPersistentState() }));
const clearStoredActiveClient = vi.fn();
vi.mock('@/context/activeClient/activeClientStorage', () => ({
  clearStoredActiveClient: () => clearStoredActiveClient(),
}));

/**
 * The session is ended — never carried on unsigned — when the token can no longer be renewed or the
 * API answers 401; and nothing happens for a visitor who was never signed in (no redirect loop).
 * Each test re-imports the module: it remembers that a session is already being ended.
 */
describe('refreshSession', () => {
  const location = { origin: 'https://scs.example', href: 'https://scs.example/scalers' };

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal('location', location);
    location.href = 'https://scs.example/scalers';
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const load = () => import('./refreshSession');

  it('returns a renewed token while the session can be renewed', async () => {
    getUser.mockResolvedValue({ access_token: 'old' });
    ensureFreshUser.mockResolvedValue({ access_token: 'new' });
    const { freshAccessToken } = await load();

    expect(await freshAccessToken()).toBe('new');
    expect(clearLocalSession).not.toHaveBeenCalled();
    expect(location.href).toBe('https://scs.example/scalers');
  });

  it('ends the session — not an unsigned request — when the token cannot be renewed', async () => {
    getUser.mockResolvedValue({ access_token: 'expired' });
    ensureFreshUser.mockResolvedValue(null);
    const { freshAccessToken, SESSION_EXPIRED_FLAG } = await load();

    expect(await freshAccessToken()).toBeUndefined();
    expect(clearLocalSession).toHaveBeenCalled();
    expect(clearAllPersistentState).toHaveBeenCalled();
    expect(clearStoredActiveClient).toHaveBeenCalled();
    expect(sessionStorage.getItem(SESSION_EXPIRED_FLAG)).toBe('1');
    expect(location.href).toBe('https://scs.example/');
  });

  it('does nothing for a visitor who is not signed in', async () => {
    getUser.mockResolvedValue(null);
    const { freshAccessToken, handleUnauthorized } = await load();

    expect(await freshAccessToken()).toBeUndefined();
    expect(await handleUnauthorized()).toBe(false);
    expect(clearLocalSession).not.toHaveBeenCalled();
    expect(location.href).toBe('https://scs.example/scalers');
  });

  it('ends a stored session on a 401, once, however many requests fail', async () => {
    getUser.mockResolvedValue({ access_token: 'revoked' });
    const { handleUnauthorized } = await load();

    expect(await handleUnauthorized()).toBe(true);
    expect(await handleUnauthorized()).toBe(true);
    expect(clearLocalSession).toHaveBeenCalledTimes(1);
    expect(location.href).toBe('https://scs.example/');
  });

  it('keeps the screen when offline: the server cannot be reached to end anything', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    getUser.mockResolvedValue({ access_token: 'expired' });
    ensureFreshUser.mockResolvedValue(null);
    const { freshAccessToken } = await load();

    expect(await freshAccessToken()).toBeUndefined();
    expect(clearLocalSession).not.toHaveBeenCalled();
  });

  it('ends the in-memory mock session on a signed 401, with no Keycloak session stored', async () => {
    getUser.mockResolvedValue(null);
    const { handleUnauthorized } = await load();

    expect(await handleUnauthorized(true)).toBe(true);
    expect(location.href).toBe('https://scs.example/');
  });
});
