"use client";

import { useRouter } from "next/navigation";
import { LoginForm } from "./login-form";

interface LoginFormGateProps {
  next?: string;
  registered?: boolean;
}

export function LoginFormGate({ next, registered }: LoginFormGateProps) {
  const { bfcacheId } = useRouter();

  return <LoginForm key={bfcacheId} next={next} registered={registered} />;
}
