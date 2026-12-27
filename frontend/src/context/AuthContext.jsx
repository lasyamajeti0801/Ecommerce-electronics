import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { tokenStorage } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('electronova_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => Boolean(tokenStorage.getAccess()));

  const syncUser = useCallback(async () => {
    if (!tokenStorage.getAccess()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const res = await api.get('/auth/profile/');
      setUser(res.data);
      localStorage.setItem('electronova_user', JSON.stringify(res.data));
      return res.data;
    } catch {
      tokenStorage.clear();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    syncUser();
    const handleExpired = () => {
      setUser(null);
    };
    window.addEventListener('electronova:auth-expired', handleExpired);
    return () => window.removeEventListener('electronova:auth-expired', handleExpired);
  }, [syncUser]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login/', { email, password });
    const { access, refresh, user: userData } = res.data;
    tokenStorage.setTokens(access, refresh);
    localStorage.setItem('electronova_user', JSON.stringify(userData));
    setUser(userData);
    return userData;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register/', payload);
    const { access, refresh, user: userData } = res.data;
    tokenStorage.setTokens(access, refresh);
    localStorage.setItem('electronova_user', JSON.stringify(userData));
    setUser(userData);
    return userData;
  };

  const logout = async () => {
    const refresh = tokenStorage.getRefresh();
    try {
      if (refresh) {
        await api.post('/auth/logout/', { refresh });
      }
    } catch {
      // Clear local session regardless
    } finally {
      tokenStorage.clear();
      setUser(null);
    }
  };

  const updateProfile = async (payload) => {
    const res = await api.patch('/auth/profile/', payload);
    setUser(res.data);
    localStorage.setItem('electronova_user', JSON.stringify(res.data));
    return res.data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isOwner: Boolean(user?.is_store_owner),
        login,
        register,
        logout,
        updateProfile,
        refreshUser: syncUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
