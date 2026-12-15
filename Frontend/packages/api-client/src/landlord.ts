import type {
  BankAccount,
  Gender,
  IdentityInfo,
  LandlordProfile,
  SendOtpResult,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface LandlordApplicationInput {
  displayName?: string;
  taxCode?: string | null;
}

export interface UpdateLandlordProfileInput {
  displayName?: string;
  taxCode?: string | null;
}

export interface UpsertIdentityInput {
  idCardNumber: string;
  idCardIssuedDate?: string | null;
  idCardIssuedPlace?: string | null;
  dateOfBirth?: string | null;
  gender?: Gender | null;
  hometown?: string | null;
  permanentAddress?: string | null;
  idCardFrontMediaId: number;
  idCardBackMediaId: number;
}

export interface CreateBankAccountInput {
  otpCode: string;
  bankName: string;
  bankBin?: string | null;
  accountNumber: string;
  accountHolder: string;
  qrCodeMediaId?: number | null;
  isDefault?: boolean;
}

export interface UpdateBankAccountInput {
  otpCode: string;
  bankName?: string;
  bankBin?: string | null;
  accountNumber?: string;
  accountHolder?: string;
  qrCodeMediaId?: number | null;
}

export const createLandlordApi = (api: ApiClient) => ({
  getProfile: () =>
    api.get<{ profile: LandlordProfile | null }>("/landlord/profile"),
  submitApplication: (input: LandlordApplicationInput) =>
    api.post<{ profile: LandlordProfile }>("/landlord/applications", input),
  updateProfile: (input: UpdateLandlordProfileInput) =>
    api.patch<{ profile: LandlordProfile }>("/landlord/profile", input),

  getIdentity: () => api.get<{ identity: IdentityInfo }>("/me/identity"),
  updateIdentity: (input: UpsertIdentityInput) =>
    api.put<{ identity: IdentityInfo }>("/me/identity", input),

  listBankAccounts: () =>
    api.get<{ accounts: BankAccount[] }>("/me/bank-accounts"),
  requestBankAccountChangeOtp: () =>
    api.post<SendOtpResult>("/me/bank-accounts/change-otp"),
  createBankAccount: (input: CreateBankAccountInput) =>
    api.post<{ account: BankAccount }>("/me/bank-accounts", input),
  updateBankAccount: (accountId: number, input: UpdateBankAccountInput) =>
    api.patch<{ account: BankAccount }>(
      `/me/bank-accounts/${accountId}`,
      input,
    ),
  setDefaultBankAccount: (accountId: number, otpCode: string) =>
    api.put<{ account: BankAccount }>(
      `/me/bank-accounts/${accountId}/default`,
      { otpCode },
    ),
  deactivateBankAccount: (accountId: number, otpCode: string) =>
    api.delete<null>(`/me/bank-accounts/${accountId}`, {
      data: { otpCode },
    }),
});

export type LandlordApi = ReturnType<typeof createLandlordApi>;
