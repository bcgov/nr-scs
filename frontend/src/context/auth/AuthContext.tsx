import { createContext, type ReactNode } from 'react';

import type { FamLoginUser, IdpProviderType } from './types';

export type AuthContextType = {
  user: FamLoginUser | undefined;
  isLoggedIn: boolean;
  isLoading: boolean;
  login: (provider: IdpProviderType) => void;
  logout: () => void;
  /** Completes the OAuth authorization-code exchange on `/authCallback`. No-op in mock mode. */
  completeSignIn: () => Promise<void>;
  /**
   * A current access token for an API call, renewed first if it is about to expire. If it cannot be
   * renewed the session is ended (sign-in page) instead of the call going out unsigned.
   */
  userToken: () => Promise<string | undefined>;
  /** Renew the session now ("Stay logged in"); rejects if it cannot be renewed. */
  forceRefreshSession: () => Promise<void>;
};

export type AuthProviderProps = {
  children: ReactNode;
};

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
