import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getCurrentUser, loginUser, registerUser } from "../services/api/auth";
import { normalizeApiError } from "../services/api/client";
import { logout as apiLogout } from "../services/auth/auth";
import { tokenStorage, purgeLegacyAsyncTokenStorage } from "../services/auth/tokenStorage";
import { User } from "../types";

export type AuthContextValue = {
  user: User | null;
  token: string | null;
  loading: boolean;
  authChecked: boolean;
  isGuest: boolean;
  login: (email: string, password: string) => Promise<{ ok: true } | { ok: false; message: string; status: number }>;
  register: (name: string, email: string, password: string, phone?: string) => Promise<void>;
  logout: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  loadFromStorage: () => Promise<void>;
  refreshUser: () => Promise<User | null>;
  setAuthenticatedSession: (accessToken: string, refreshToken?: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [isGuest, setIsGuest] = useState(false);

  const loadFromStorage = useCallback(async () => {
    setLoading(true);
    setAuthChecked(false);
    // Purge any legacy unencrypted tokens from AsyncStorage
    await purgeLegacyAsyncTokenStorage().catch(() => {});
    const storedToken = await tokenStorage.getAccessToken();

    if (!storedToken) {
      setUser(null);
      setToken(null);
      setIsGuest(false);
      setLoading(false);
      setAuthChecked(true);
      return;
    }

    try {
      const me = await getCurrentUser(storedToken);
      setToken(storedToken);
      setUser(me);
      setIsGuest(false);
    } catch (error) {
      const apiErr = normalizeApiError(error);
      if (apiErr.status === 401 || apiErr.status === 403) {
        console.warn("[Auth] Token invalid or expired, clearing session", apiErr.message);
        await tokenStorage.clear();
        setUser(null);
        setToken(null);
      } else {
        // Network failure / temporary error: preserve token so user remains logged in offline
        console.warn("[Auth] Network error while restoring session, preserving token:", apiErr.message);
        setToken(storedToken);
      }
    } finally {
      setLoading(false);
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    loadFromStorage();
  }, [loadFromStorage]);

  const login = useCallback(async (email: string, password: string) => {
    setLoading(true);
    try {
      const response = await loginUser({ email, password });
      const me = await getCurrentUser(response.accessToken);
      setToken(response.accessToken);
      setUser(me);
      setIsGuest(false);
      return { ok: true } as const;
    } catch (error) {
      const normalizedError = normalizeApiError(error);
      return {
        ok: false,
        message: normalizedError.message,
        status: normalizedError.status,
      } as const;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (name: string, email: string, password: string, phone?: string) => {
    setLoading(true);
    try {
      const response = await registerUser({ name, email, password, phone });
      if (!response.accessToken) {
        throw new Error("Kayıt başarılı ancak oturum anahtarı alınamadı.");
      }
      await tokenStorage.setTokens(response.accessToken, response.refreshToken);
      const me = await getCurrentUser(response.accessToken);
      setToken(response.accessToken);
      setUser(me);
      setIsGuest(false);
    } catch (error) {
      const normalized = normalizeApiError(error);
      console.warn("[Auth] register failed", { status: normalized.status });
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } catch (err) {
      console.warn("[Auth] Backend logout failed, proceeding with local cleanup:", err);
    } finally {
      await tokenStorage.clear();
      setUser(null);
      setToken(null);
      setIsGuest(false);
    }
  }, []);

  const continueAsGuest = useCallback(async () => {
    await tokenStorage.clear();
    setUser(null);
    setToken(null);
    setIsGuest(true);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) {
      setUser(null);
      return null;
    }

    const me = await getCurrentUser(token);
    setUser(me);
    setIsGuest(false);
    return me;
  }, [token]);

  const setAuthenticatedSession = useCallback(async (accessToken: string, refreshToken?: string) => {
    await tokenStorage.setTokens(accessToken, refreshToken);
    const me = await getCurrentUser(accessToken);
    setToken(accessToken);
    setUser(me);
    setIsGuest(false);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      authChecked,
      isGuest,
      login,
      register,
      logout,
      continueAsGuest,
      loadFromStorage,
      refreshUser,
      setAuthenticatedSession,
    }),
    [
      user,
      token,
      loading,
      authChecked,
      isGuest,
      login,
      register,
      logout,
      continueAsGuest,
      loadFromStorage,
      refreshUser,
      setAuthenticatedSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
