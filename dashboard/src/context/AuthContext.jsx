import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { session } from '../lib/session';
import { useApi } from './ServicesContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const current = useSyncExternalStore(session.subscribe, session.get);

  const login = useCallback(async (email, password) => {
    const res = await api.auth.login(email, password);
    session.set({ token: res.token, user: res.user });
    return res.user;
  }, [api]);

  const logout = useCallback(() => {
    session.clear();
    queryClient.clear(); // never show one officer's cached data to the next
  }, [queryClient]);

  const value = useMemo(() => ({
    user: current?.user ?? null,
    token: current?.token ?? null,
    isAuthenticated: Boolean(current?.token),
    hasRole: (...roles) => Boolean(current?.user && roles.includes(current.user.role)),
    login,
    logout,
  }), [current, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
