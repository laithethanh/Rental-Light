"use client";

import {
  authStore,
  clearAuth,
  getAccessToken,
  setAccessToken,
} from "@repo/api-client";
import type { MeResponse, PublicUser, RoleSummary } from "@repo/types";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import { notificationApi } from "@/lib/api-domains";
import {
  getOrCreateDeviceToken,
  getStoredDeviceToken,
} from "@/lib/device-token";

export type SessionStatus = "loading" | "guest" | "authenticated";

interface SessionContextValue {
  status: SessionStatus;
  user: PublicUser | null;
  roles: RoleSummary[];
  refetch: () => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUser] = useState<PublicUser | null>(null);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const statusRef = useRef<SessionStatus>("loading");

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const loadMe = useCallback(async () => {
    const response = await api.get<MeResponse>("/me");

    setUser(response.user);
    setRoles(response.roles);
    setStatus("authenticated");
  }, []);

  const reset = useCallback(() => {
    setUser(null);
    setRoles([]);
    setStatus("guest");
  }, []);

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        if (getAccessToken() === null) {
          await api.refresh();
        }

        if (!cancelled) {
          await loadMe();
        }
      } catch {
        clearAuth();

        if (!cancelled) {
          reset();
        }
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [loadMe, reset]);

  useEffect(() => {
    const unsubscribe = authStore.subscribe((state) => {
      if (state.accessToken !== null && statusRef.current === "guest") {
        void loadMe().catch(() => {
          clearAuth();
          reset();
        });
      }
    });

    return unsubscribe;
  }, [loadMe, reset]);

  const refetch = useCallback(async () => {
    try {
      if (getAccessToken() === null) {
        await api.refresh();
      }

      await loadMe();
    } catch {
      clearAuth();
      reset();
    }
  }, [loadMe, reset]);

  useEffect(() => {
    if (status !== "authenticated") return;

    const token = getOrCreateDeviceToken();
    if (token === null) return;

    void notificationApi.registerDevice(token, "web").catch(() => {
      // Best effort: device push registration is optional.
    });
  }, [status]);

  const logout = useCallback(async () => {
    const deviceToken = getStoredDeviceToken();

    if (deviceToken !== null) {
      try {
        await notificationApi.unregisterDevice(deviceToken);
      } catch {
        // Best effort: continue logging out even if unregister fails.
      }
    }

    try {
      await api.post("/auth/logout");
    } catch {
      // Best effort: clear local session even if the server call fails.
    }

    clearAuth();
    setAccessToken(null);
    reset();
    router.push("/");
    router.refresh();
  }, [reset, router]);

  const value = useMemo(
    () => ({ status, user, roles, refetch, logout }),
    [status, user, roles, refetch, logout],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);

  if (context === null) {
    throw new Error("useSession must be used within SessionProvider");
  }

  return context;
}
