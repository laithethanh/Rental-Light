import { createAuthApi } from "@repo/api-client";
import { api } from "./api";

export const { login, registerLandlord, requestRegistrationOtp } = createAuthApi(api);
