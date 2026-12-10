"use client";

import type { ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { ResetPasswordForm } from "./reset-password-form";

type ResetPasswordFormGateProps = ComponentProps<typeof ResetPasswordForm>;

export function ResetPasswordFormGate(props: ResetPasswordFormGateProps) {
  const { bfcacheId } = useRouter();

  return <ResetPasswordForm key={bfcacheId} {...props} />;
}
