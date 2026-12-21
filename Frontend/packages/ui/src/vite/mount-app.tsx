import type { ApiClient } from "@repo/api-client";
import { StrictMode, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ErrorBoundary } from "../components/error-boundary";
import { QueryProvider } from "./query-provider";
import { SessionProvider } from "./session-provider";

export interface MountAppOptions {
  api: ApiClient;
  app: ComponentType;
}

export function mountConsoleApp({ api, app: App }: MountAppOptions) {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryProvider>
        <SessionProvider api={api}>
          <BrowserRouter>
            <ErrorBoundary className="m-6">
              <App />
            </ErrorBoundary>
          </BrowserRouter>
        </SessionProvider>
      </QueryProvider>
    </StrictMode>,
  );
}
