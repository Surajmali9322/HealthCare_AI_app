import React, { createContext, useContext, useState } from 'react';
import { AuthUser, TokenResponse, apiRequest } from './api';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string, role?: 'patient' | 'doctor') => Promise<TokenResponse>;
  register: (payload: {
    name: string;
    email: string;
    mobile?: string;
    password: string;
    role: 'patient' | 'doctor';
    qualification?: string;
  }) => Promise<TokenResponse>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const login = async (
    email: string,
    password: string,
    role?: 'patient' | 'doctor'
  ): Promise<TokenResponse> => {
    const res = await apiRequest<TokenResponse>('/auth/login', {
      method: 'POST',
      body: { email, password, role },
    });
    setToken(res.access_token);
    setUser(res.user);
    return res;
  };

  const register = async (payload: {
    name: string;
    email: string;
    mobile?: string;
    password: string;
    role: 'patient' | 'doctor';
    qualification?: string;
  }): Promise<TokenResponse> => {
    const res = await apiRequest<TokenResponse>('/auth/register', {
      method: 'POST',
      body: payload,
    });
    setToken(res.access_token);
    setUser(res.user);
    return res;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
