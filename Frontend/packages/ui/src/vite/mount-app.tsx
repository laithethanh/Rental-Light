import type { ApiClient } from "@repo/api-client";
import { StrictMode, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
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
            <App />
          </BrowserRouter>
        </SessionProvider>
      </QueryProvider>
    </StrictMode>,
  );
}
