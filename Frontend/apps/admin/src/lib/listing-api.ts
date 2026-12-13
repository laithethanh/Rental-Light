import { createListingApi } from "@repo/api-client";
import { api } from "./api";

export const listingApi = createListingApi(api);
