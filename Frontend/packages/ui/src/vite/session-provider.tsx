import {
  clearAuth,
  getAccessToken,
  setAccessToken,
  type ApiClient,
} from "@repo/api-client";
import type { MeResponse, PublicUser, RoleSummary } from "@repo/types";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type SessionStatus = "loading" | "guest" | "authenticated";

export interface SessionContextValue {
  status: SessionStatus;
  user: PublicUser | null;
  roles: RoleSummary[];
  hasPlatformAccess: boolean;
  api: ApiClient;
  refetch: () => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

interface SessionProviderProps {
  api: ApiClient;
  children: ReactNode;
}

export function SessionProvider({ api, children }: SessionProviderProps) {
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [user, setUser] = useState<PublicUser | null>(null);
  const [roles, setRoles] = useState<RoleSummary[]>([]);

  const loadMe = useCallback(async () => {
    const response = await api.get<MeResponse>("/me");

    setUser(response.user);
    setRoles(response.roles);
    setStatus("authenticated");
  }, [api]);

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
  }, [api, loadMe, reset]);

  const refetch = useCallback(async () => {
    try {
      if (getAccessToken() === null) {
        await api.refresh();
      }

      await loadMe();
    } catch {
      clearAuth();
      reset();
      throw new Error("unauthenticated");
    }
  }, [api, loadMe, reset]);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Best effort: clear the local session even if the server call fails.
    } finally {
      // Always end the local session so the UI never stays signed in,
      // even when the request fails or the refresh token already expired.
      clearAuth();
      setAccessToken(null);
      reset();
    }
  }, [api, reset]);

  const value = useMemo(
    () => ({
      status,
      user,
      roles,
      hasPlatformAccess: roles.some((role) => role.scopeType === "platform"),
      api,
      refetch,
      logout,
    }),
    [status, user, roles, api, refetch, logout],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext);

  if (context === null) {
    throw new Error("useSession must be used within SessionProvider");
  }

  return context;
}
