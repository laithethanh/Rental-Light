"use client";

import { useRouter } from "next/navigation";
import { RegisterVerifyForm } from "./register-verify-form";

interface RegisterVerifyFormGateProps {
  next?: string;
}

export function RegisterVerifyFormGate({ next }: RegisterVerifyFormGateProps) {
  const { bfcacheId } = useRouter();

  return <RegisterVerifyForm key={bfcacheId} next={next} />;
}
