"use client";

import type { ReactNode } from "react";
import { RegisterFlowProvider } from "@/components/auth/register-flow-context";

export default function RegisterLayout({ children }: { children: ReactNode }) {
  return <RegisterFlowProvider>{children}</RegisterFlowProvider>;
}
