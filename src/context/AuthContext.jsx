import { useCallback, useEffect, useState } from 'react';
import { AuthContext } from '@/context/AuthContextValue';
import {
  deleteProfileImage,
  fetchMe,
  loginUser,
  logoutUser,
  registerUser,
  updateUserProfile,
  uploadProfileImage,
} from '@/lib/api';

const AUTH_SYNC_KEY = 'pulseworks_auth_sync';

function clearLegacyTokenStorage() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('pulseworks_token');
  window.localStorage.removeItem('pulseworks_user');
}

function broadcastAuthChange() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTH_SYNC_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => typeof window !== 'undefined');

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetchMe();
      setUser(res?.user || null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    clearLegacyTokenStorage();

    let active = true;
    fetchMe()
      .then((res) => {
        if (!active) return;
        setUser(res?.user || null);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshSession();
      }
    };

    const handleStorage = (event) => {
      if (event.key === AUTH_SYNC_KEY) {
        void refreshSession();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('storage', handleStorage);

    return () => {
      active = false;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorage);
    };
  }, [refreshSession]);

  const login = async (credentials) => {
    clearLegacyTokenStorage();
    const data = await loginUser(credentials);
    setUser(data.user);
    broadcastAuthChange();
    return data.user;
  };

  const register = async (payload) => {
    clearLegacyTokenStorage();
    const data = await registerUser(payload);
    setUser(data.user);
    broadcastAuthChange();
    return data.user;
  };

  const updateProfile = async (payload) => {
    const data = await updateUserProfile(payload);
    setUser(data.user);
    broadcastAuthChange();
    return data.user;
  };

  const uploadAvatar = async (file) => {
    const data = await uploadProfileImage(file);
    setUser(data.user);
    broadcastAuthChange();
    return data.user;
  };

  const removeAvatar = async () => {
    const data = await deleteProfileImage();
    setUser(data.user);
    broadcastAuthChange();
    return data.user;
  };

  const logout = async () => {
    try {
      await logoutUser();
    } finally {
      clearLegacyTokenStorage();
      setUser(null);
      broadcastAuthChange();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        updateProfile,
        uploadAvatar,
        removeAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
