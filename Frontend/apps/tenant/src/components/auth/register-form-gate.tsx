"use client";

import { useRouter } from "next/navigation";
import { RegisterForm } from "./register-form";

interface RegisterFormGateProps {
  next?: string;
}

export function RegisterFormGate({ next }: RegisterFormGateProps) {
  const { bfcacheId } = useRouter();

  return <RegisterForm key={bfcacheId} next={next} />;
}
