"use client";

import { useRouter } from "next/navigation";
import { LoginForm } from "./login-form";

export function LoginFormGate() {
  const { bfcacheId } = useRouter();

  return <LoginForm key={bfcacheId} />;
}
