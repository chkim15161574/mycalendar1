import { create } from 'zustand';

export type AuthUser = { id: number; name: string };

type AuthState = {
  accessToken: string | null;
  user: AuthUser | null;
  isSessionChecked: boolean;
  setAccessToken: (token: string) => void;
  setUser: (user: AuthUser) => void;
  setSessionChecked: () => void;
  clear: () => void;
};

export const useAuthStore = create<AuthState>()((set) => ({
  accessToken: null,
  user: null,
  isSessionChecked: false,
  setAccessToken: (token) => set({ accessToken: token }),
  setUser: (user) => set({ user }),
  setSessionChecked: () => set({ isSessionChecked: true }),
  clear: () => set({ accessToken: null, user: null }),
}));
