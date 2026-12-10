"use client";

import { useRouter } from "next/navigation";
import { RegisterVerifyForm } from "./register-verify-form";

export function RegisterVerifyFormGate() {
  const { bfcacheId } = useRouter();

  return <RegisterVerifyForm key={bfcacheId} />;
}
