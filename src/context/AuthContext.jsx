import { useEffect, useState } from 'react';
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

function clearLegacyTokenStorage() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('pulseworks_token');
  window.localStorage.removeItem('pulseworks_user');
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => typeof window !== 'undefined');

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

    return () => {
      active = false;
    };
  }, []);

  const login = async (credentials) => {
    clearLegacyTokenStorage();
    const data = await loginUser(credentials);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    clearLegacyTokenStorage();
    const data = await registerUser(payload);
    setUser(data.user);
    return data.user;
  };

  const updateProfile = async (payload) => {
    const data = await updateUserProfile(payload);
    setUser(data.user);
    return data.user;
  };

  const uploadAvatar = async (file) => {
    const data = await uploadProfileImage(file);
    setUser(data.user);
    return data.user;
  };

  const removeAvatar = async () => {
    const data = await deleteProfileImage();
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await logoutUser();
    } finally {
      clearLegacyTokenStorage();
      setUser(null);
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
