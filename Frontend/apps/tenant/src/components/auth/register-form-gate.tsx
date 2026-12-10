"use client";

import { useRouter } from "next/navigation";
import { RegisterForm } from "./register-form";

export function RegisterFormGate() {
  const { bfcacheId } = useRouter();

  return <RegisterForm key={bfcacheId} />;
}
