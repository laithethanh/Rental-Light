import { createSubscriptionApi } from "@repo/api-client";
import { api } from "./api";

export const subscriptionApi = createSubscriptionApi(api);
