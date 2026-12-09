import { createStore } from "zustand/vanilla";

export interface AuthState {
  accessToken: string | null;
  setAccessToken: (accessToken: string | null) => void;
  clearAuth: () => void;
}

export const authStore = createStore<AuthState>()((set) => ({
  accessToken: null,
  setAccessToken: (accessToken) => set({ accessToken }),
  clearAuth: () => set({ accessToken: null }),
}));

export const getAccessToken = (): string | null => authStore.getState().accessToken;

export const setAccessToken = (accessToken: string | null): void => {
  authStore.getState().setAccessToken(accessToken);
};

export const clearAuth = (): void => {
  authStore.getState().clearAuth();
};
