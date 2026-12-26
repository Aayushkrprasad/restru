import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../lib/api';
import { getSocket } from '../lib/socket';
import type { RestaurantInfo, StaffUser } from '../types';

interface AuthContextValue {
  user: StaffUser | null;
  restaurant: RestaurantInfo | null;
  token: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<StaffUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [loading, setLoading] = useState<boolean>(true);

  const refreshMe = useCallback(async () => {
    const existingToken = getStoredToken();
    if (!existingToken) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<{ user: StaffUser; restaurant: RestaurantInfo }>(
        '/api/auth/me',
      );
      setUser(res.user);
      setRestaurant(res.restaurant);
      setToken(existingToken);
      getSocket().emit('join:staff', existingToken);
    } catch {
      setStoredToken(null);
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (username: string, password: string) => {
    const res = await apiFetch<{
      token: string;
      user: StaffUser;
      restaurant: RestaurantInfo;
    }>('/api/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ username: username.trim(), password }),
    });
    setStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setRestaurant(res.restaurant);
    getSocket().emit('join:staff', res.token);
    return res.user;
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error during logout
    }
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setRestaurant(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, restaurant, token, loading, login, logout, refreshMe }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
