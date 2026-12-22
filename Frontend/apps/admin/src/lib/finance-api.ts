import { createFinanceApi } from "@repo/api-client";
import { api } from "./api";

export const financeApi = createFinanceApi(api);
