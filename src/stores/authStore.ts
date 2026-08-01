import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import * as authService from '../services/auth.service';
import type { UserRole } from '../types';

interface AuthState {
  user: User | null;
  session: Session | null;
  role: UserRole | null;
  name: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkSession: () => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  session: null,
  role: null,
  name: null,
  isLoading: true,
  isAuthenticated: false,

  checkSession: async () => {
    set({ isLoading: true });
    try {
      const current = await authService.getCurrentUser();
      set({
        user: current?.user ?? null,
        session: current?.session ?? null,
        role: current?.role ?? null,
        name: current?.name ?? null,
        isAuthenticated: current !== null,
        isLoading: false,
      });
    } catch {
      set({
        user: null,
        session: null,
        role: null,
        name: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },

  login: async (email, password) => {
    const session = await authService.signIn(email, password);
    const profile = await authService.getUserProfile(session.user.id);
    set({
      user: session.user,
      session,
      role: profile.role,
      name: profile.name,
      isAuthenticated: true,
      isLoading: false,
    });
  },

  logout: async () => {
    await authService.signOut();
    set({ user: null, session: null, role: null, name: null, isAuthenticated: false });
  },

  changePassword: async (newPassword) => {
    await authService.changePassword(newPassword);
  },
}));
