import { useEffect, useState } from 'react';
import { AuthContext } from '@/context/AuthContextValue';
import {
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
  deleteProfileImage,
  fetchMe,
  loginUser,
  registerUser,
  updateUserProfile,
  uploadProfileImage,
} from '@/lib/api';

function readStoredUser() {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    const rawUser = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!token || !rawUser) return null;
    return JSON.parse(rawUser);
  } catch {
    return null;
  }
}

function persistAuth(user, token) {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
  if (user) {
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }
}

function clearAuthStorage() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(USER_STORAGE_KEY);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.localStorage.getItem(TOKEN_STORAGE_KEY));
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      return;
    }

    let active = true;
    fetchMe()
      .then((res) => {
        if (!active) return;
        if (res?.user) {
          setUser(res.user);
          persistAuth(res.user);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.response?.status === 401) {
          clearAuthStorage();
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = async (credentials) => {
    const data = await loginUser(credentials);
    persistAuth(data.user, data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await registerUser(payload);
    persistAuth(data.user, data.token);
    setUser(data.user);
    return data.user;
  };

  const updateProfile = async (payload) => {
    const data = await updateUserProfile(payload);
    persistAuth(data.user);
    setUser(data.user);
    return data.user;
  };

  const uploadAvatar = async (file) => {
    const data = await uploadProfileImage(file);
    persistAuth(data.user);
    setUser(data.user);
    return data.user;
  };

  const removeAvatar = async () => {
    const data = await deleteProfileImage();
    persistAuth(data.user);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    clearAuthStorage();
    setUser(null);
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
