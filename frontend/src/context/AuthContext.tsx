import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Me } from '../api/types';
import {
  loadMe, signInWithEmail, signInWithGoogle as fbSignInWithGoogle, signOutUser, signUpWithEmail,
  subscribeToAuthChanges,
} from '../firebase/auth';

interface AuthContextValue {
  user: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges(async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const me = await loadMe(fbUser);
        setUser(me);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  async function login(email: string, password: string) {
    await signInWithEmail(email, password);
  }

  async function signUp(email: string, password: string, displayName: string) {
    await signUpWithEmail(email, password, displayName);
  }

  async function loginWithGoogle() {
    await fbSignInWithGoogle();
  }

  function logout() {
    signOutUser();
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signUp, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
